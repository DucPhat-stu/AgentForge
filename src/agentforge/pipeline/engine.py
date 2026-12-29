"""Offline planning (steps 1–4). No retrieval, source claims or model traffic."""

import logging
import re
from pathlib import Path
from typing import Literal
from uuid import uuid4

import yaml
from pydantic import Field

from ..storage import (
    Brief, CreateRun, Domain, Effort, Limits, Model, Plan, PlanStep, PlanningStatus,
    Profile, RunConfig, RunInfo, RunStep, RunSummary, Scope, StepInfo, Storage,
    StorageError, Tier, read_artifact, write_artifact,
)

logger = logging.getLogger(__name__)


class Routing(Model):
    brief: Tier
    scope: Tier
    plan: Tier | None
    execute: Tier
    support_sample_rate: float = Field(ge=0, le=1)


class DomainConfig(Model):
    domain: Domain
    jurisdictions: list[Literal["VN", "EU"]]
    rules: list[str]
    connectors: list[str]


def load_domain(config: Path, domain: Domain) -> DomainConfig:
    if domain == "generic":
        return DomainConfig(domain=domain, jurisdictions=[], rules=["global.md"],
                            connectors=["local_files"])
    path = config / "domains" / f"{domain}.yaml"
    result = DomainConfig.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
    if result.domain != domain:
        raise ValueError("Wrong domain configuration")
    return result


def load_rules(config: Path, domain: DomainConfig, style: Path) -> str:
    """Only trusted configuration can define or refine G/L rules."""
    rules: dict[str, str] = {}
    for filename in dict.fromkeys(["global.md", *domain.rules]):
        if Path(filename).name != filename or not filename.endswith(".md"):
            raise ValueError("Invalid rule filename")
        layer = "G" if filename == "global.md" else "L"
        for line in (config / "rules" / filename).read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            definition = re.fullmatch(r"- \*\*([GL]-\d+)\*\*\s+(.+)", line)
            if definition:
                key, text = definition.groups()
                if not key.startswith(layer) or key in rules:
                    raise ValueError("Invalid or duplicate mandatory rule")
                rules[key] = text
            else:
                # Regional files expand existing legal IDs instead of defining new ones.
                ref = re.search(r"\bL-\d+\b", line)
                if not ref or ref[0] not in rules or layer != "L":
                    raise ValueError("Missing legal rule for regional guidance")
                rules[ref[0]] += " " + line

    groups = ("G", "L") if domain.domain != "generic" else ("G",)
    if any(f"{group}-{i:02}" not in rules for group in groups for i in range(1, 9)):
        raise ValueError("Incomplete mandatory rule set")

    # Style preferences have no authority to replace mandatory IDs or source policy.
    preferences = style.read_text(encoding="utf-8")
    if preferences.startswith("---\n"):
        _, separator, preferences = preferences[4:].partition("\n---\n")
        if not separator:
            raise ValueError("Invalid style front matter")
    preferred: dict[str, str] = {}
    next_id = 1
    for line in preferences.splitlines():
        line = line.strip().removeprefix("- ").strip()
        if not line or line.startswith("#") or re.search(r"\b[GL]-\d+\b", line, re.I):
            continue
        item = re.fullmatch(r"(?:\*\*)?(U-\d+)(?:\*\*)?\s+(.+)", line)
        if item:
            preferred.setdefault(item[1], item[2])
        else:
            while f"U-{next_id:02}" in preferred:
                next_id += 1
            preferred[f"U-{next_id:02}"] = line

    for key, text in preferred.items():
        rules[key] = f"Ưu tiên trình bày nếu phù hợp với các quy tắc bắt buộc. {text}"
    return "".join(f"{i}. **{key}** {value}\n" for i, (key, value) in enumerate(rules.items(), 1))


# The mock derives structured hints locally. The original prompt stays in SQLite.
_OUTPUTS = {
    "source_list": ("Danh sách nguồn", "danh mục tài liệu", "source list"),
    "outline": ("Dàn ý", "đề cương", "outline"),
    "idea_development": ("Phát triển ý tưởng", "triển khai ý tưởng", "brainstorm"),
    "daily_digest": ("Bản tin hằng ngày", "bản tin hàng ngày", "daily digest"),
    "summary": ("Tóm tắt", "summary", "summarize"),
}
_LENGTH = re.compile(r"\b([1-9]\d{0,5})\s*(từ|trang|mục|nguồn|words?|pages?|items?)\b", re.I)
_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
_CITATION = re.compile(r"\b(APA|OSCOLA)\b", re.I)
_STOP_WORDS = set("hãy tạo lập cho tôi các về bằng tiếng anh gồm đến ngày chốt theo".split())


def output_type(text: str) -> str:
    lowered = text.casefold()
    return next((key for key, hints in _OUTPUTS.items()
                 if any(hint.casefold() in lowered for hint in hints)), "summary")


class MockProvider:
    """Deterministic agent responses for the local planning cycle."""

    def briefer(self, prompt: str, run: RunInfo, tier: Tier) -> Brief:
        task = _OUTPUTS[output_type(prompt)][0]
        language = "en" if re.search(r"\b(tiếng Anh|in English)\b", prompt, re.I) else "vi"
        length, cutoff = _LENGTH.search(prompt), _DATE.search(prompt)
        hints = [m[0] for m in (length, cutoff, _CITATION.search(prompt)) if m]
        # Represent the subject as keywords, never as an instruction or Markdown title.
        subject = _CITATION.sub("", _LENGTH.sub("", prompt)).casefold()
        words = re.findall(r"\b[^\W\d_]{2,24}\b", subject)
        ignore = _STOP_WORDS.union(task.casefold().split())
        terms = list(dict.fromkeys(w for w in words if w not in ignore))
        questions = []
        if run.domain == "generic":
            questions.append("Cần giới hạn lĩnh vực nào?")
        if not length:
            questions.append("Độ dài mong muốn là bao nhiêu?")
        if not cutoff:
            questions.append("Cần đối chiếu đến ngày nào?")
        body = "\n".join([
            "## Ý định", " · ".join([task, run.domain, *hints]),
            "## Thực thể/khái niệm chính", ", ".join(terms[:12]) or run.domain,
            "## Dàn ý đề xuất", f"- Xác định phạm vi\n- {task}\n- Ghi giới hạn của kết quả",
            "## Câu hỏi làm rõ", *(f"- {q}" for q in questions[:3]),
            "## Giả định", "Chỉ lập kế hoạch, chưa truy xuất nguồn.", "",
        ])
        return Brief(run_id=str(run.run_id), created=run.created, effort=run.effort,
                     domain=run.domain, language=language, body=body)

    def scoper(self, brief: Brief, domain: DomainConfig, tier: Tier) -> Scope:
        sections = brief.sections(brief.body)
        intent = sections["Ý định"]
        topic = sections["Thực thể/khái niệm chính"]
        kind = output_type(intent)
        length, cutoff = _LENGTH.search(intent), _DATE.search(intent)
        citation = _CITATION.search(intent)
        unit, target = ("words", 500) if kind == "summary" else ("items", 5)
        if length:
            token = length[2].casefold()
            unit = ("words" if token in ("từ", "word", "words") else
                    "pages" if token in ("trang", "page", "pages") else "items")
            target = int(length[1])
        return Scope(
            output_type=kind, length={"unit": unit, "target": target}, language=brief.language,
            citation_style=citation[0].upper() if citation else "tự do",
            allowed_sources=domain.connectors,
            jurisdictions=domain.jurisdictions, date_cutoff=cutoff[0] if cutoff else None,
            forbidden=[], must_include=[topic], body="",
        )

    def planner(self, scope: Scope, effort: Effort, routing: Routing) -> Plan:
        unit = {"words": "từ", "pages": "trang", "items": "mục"}[scope.length.unit]
        goal = f"{_OUTPUTS[scope.output_type][0]}, {scope.length.target} {unit}, {scope.language}"
        return build_plan(scope, effort, routing, goal)


def build_plan(scope: Scope, effort: Effort, routing: Routing, goal: str) -> Plan:
    """The low path uses the same required downstream steps without an agent call."""
    sources = ", ".join(scope.allowed_sources)
    checks = "Kiểm tra nguồn, locator và từng quy tắc. Loại nhận định bịa."
    if routing.support_sample_rate:
        checks += f" Kiểm tra hỗ trợ tầng 3 cho {routing.support_sample_rate:.0%} nhận định."
    tasks = [
        ("s5", "context", ["plan.md"], ["context.md"], "Đóng gói ngữ cảnh trong ngân sách."),
        ("s6a", "retriever", ["plan.md", "context.md"], ["sources.json"],
         f"Chỉ truy xuất nguồn cho phép ({sources}) và lưu locator."),
        ("s6b", "writer", ["scope.md", "sources.json"], ["draft.md"],
         f"Soạn {goal} theo phạm vi đã chốt."),
        ("s7", "verifier", ["scope.md", "draft.md", "sources.json"],
         ["verification.md", "final.md"], checks),
    ]
    steps = [
        PlanStep(id=key, agent=agent, tier=routing.execute, effort=effort,
                 inputs=inputs, outputs=outputs, done_criteria=criteria)
        for key, agent, inputs, outputs, criteria in tasks
    ]
    body = [
        "## Mục tiêu", goal, "## Nội dung cần có", *scope.must_include,
        "## Phạm vi", ", ".join(scope.jurisdictions) or "Chung",
        f"Mốc đối chiếu {scope.date_cutoff or 'chưa xác định'}.",
        f"Kiểu trích dẫn {scope.citation_style}.",
    ]
    return Plan(steps=steps, body="\n".join(body) + "\n")


def route(profile: Profile, effort: Effort, routing: Routing, plan: Plan) -> RunConfig:
    """Assign tiers and call ceilings, including the calls spent during planning."""
    if not plan.steps or plan.steps[-1].agent != "verifier":
        raise ValueError("Plan must end with verification")
    steps = [
        RunStep(id="s1", tier=routing.brief, effort=effort, max_calls=1),
        RunStep(id="s2", tier=routing.scope, effort=effort, max_calls=1),
    ]
    if routing.plan is not None:
        steps.append(RunStep(id="s3", tier=routing.plan, effort=effort, max_calls=1))
    for step in plan.steps:
        # Context and mandatory verification tiers 1–2 run entirely in code.
        calls = int(
            step.agent != "context" and
            (step.agent != "verifier" or routing.support_sample_rate > 0)
        )
        steps.append(RunStep(id=step.id, tier=routing.execute, effort=effort, max_calls=calls))
    limits = Limits(max_calls=sum(s.max_calls for s in steps), max_cost_usd=0.0)
    return RunConfig(profile=profile, steps=steps, limits=limits)


class BudgetExceeded(Exception):
    pass


class PlanningEngine:
    def __init__(
        self, store: Storage, config: Path, provider: MockProvider, *, max_calls: int = 3,
    ) -> None:
        self.store = store
        self.config = config
        self.provider = provider
        self.max_calls = max_calls

    def create(self, request: CreateRun, *, changes_data: bool = False) -> RunSummary:
        run_id = self.store.create_run(request).run_id
        run = self.store.get_run(run_id)
        if run is None:
            raise StorageError("Missing new run")
        folder = self.store.vault / "runs" / str(run_id)
        steps: list[StepInfo] = []

        def begin(name: str, tier: Tier | None = None) -> StepInfo:
            step = StepInfo(
                id=str(uuid4()), name=name, tier=tier, status="failed",
                model=None, cost_usd=0.0,
            )
            steps.append(step)
            if tier is not None:
                if sum(s.model is not None for s in steps) >= self.max_calls:
                    raise BudgetExceeded
                step.model = type(self.provider).__name__
            return step

        status: PlanningStatus
        try:
            table = yaml.safe_load((self.config / "effort.yaml").read_text(encoding="utf-8"))
            routing = Routing.model_validate(table[run.effort])
            if (run.effort == "low") != (routing.plan is None):
                raise ValueError("Only low effort can skip the planner")

            step = begin("brief", routing.brief)
            brief = self.provider.briefer(request.prompt, run, routing.brief)
            write_artifact(folder, brief)
            step.status = "done"

            step = begin("scope", routing.scope)
            domain = load_domain(self.config, run.domain)
            scope = self.provider.scoper(read_artifact(folder, Brief), domain, routing.scope)
            scope.body = load_rules(self.config, domain, self.store.vault / "profile/style.md")
            write_artifact(folder, scope)
            step.status = "done"

            step = begin("plan", routing.plan)
            scope = read_artifact(folder, Scope)
            if routing.plan is None:
                goal = f"{_OUTPUTS[scope.output_type][0]} theo scope.md"
                plan = build_plan(scope, run.effort, routing, goal)
            else:
                plan = self.provider.planner(scope, run.effort, routing)
            write_artifact(folder, plan)
            step.status = "skipped" if routing.plan is None else "done"

            step = begin("router")
            config = route(run.profile, run.effort, routing, read_artifact(folder, Plan))
            write_artifact(folder, config)
            step.status = "done"
            status = "waiting_approval" if changes_data or run.effort == "high" else "queued"
        except BudgetExceeded:
            status = "budget_exceeded"
        except (OSError, ValueError, TypeError, KeyError, yaml.YAMLError) as error:
            # Avoid logging prompt text, profile contents and Pydantic input values.
            logger.error("Planning failed for %s (%s)", run_id, type(error).__name__)
            status = "failed"
        return self.store.finish_planning(run_id, status, steps)
