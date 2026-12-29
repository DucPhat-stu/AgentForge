"""Sprint 2. Exercise the four checkpoints and the local approval gate."""

import asyncio
import hashlib
import re
import shutil
from datetime import date
from pathlib import Path
from typing import AsyncIterator
from uuid import uuid4

import httpx
import pytest
import yaml

from agentforge.api.app import app, lifespan
from agentforge.pipeline.engine import MockProvider, PlanningEngine
from agentforge.storage import (
    Brief, CreateRun, Plan, RunConfig, Scope, SQLiteStorage, read_artifact,
)


CONFIG = Path(__file__).resolve().parents[2] / "config"


@pytest.fixture
def store(tmp_path: Path) -> SQLiteStorage:
    return SQLiteStorage(tmp_path / "vault")


@pytest.mark.parametrize(
    "effort,tiers,execute,expected_calls",
    [
        ("low", ["fast", "fast", None], "fast", 4),
        ("medium", ["fast", "fast", "fast"], "smart", 6),
        ("high", ["smart", "smart", "smart"], "smart", 6),
    ],
)
def test_planning_checkpoints(
    store: SQLiteStorage, effort: str, tiers: list[str | None], execute: str, expected_calls: int,
) -> None:
    request = CreateRun(
        prompt="Lập dàn ý về bản quyền gồm 6 mục, bằng tiếng Anh, đến 2026-12-15, OSCOLA.",
        domain="law_compare", effort=effort,
    )
    result = PlanningEngine(store, CONFIG, MockProvider()).create(request)
    assert result.status == ("waiting_approval" if effort == "high" else "queued")
    run = store.get_run(result.run_id)
    assert run and run.cost_usd == 0
    assert [s.name for s in run.steps] == ["brief", "scope", "plan", "router"]
    assert [s.tier for s in run.steps] == [*tiers, None]
    assert run.steps[2].status == ("skipped" if effort == "low" else "done")
    assert [s.model for s in run.steps] == ["MockProvider" if t else None for t in tiers] + [None]
    folder = store.vault / "runs" / str(run.run_id)
    assert {p.name for p in folder.iterdir()} == {"brief.md", "scope.md", "plan.md", "run.yaml"}
    brief = read_artifact(folder, Brief)
    assert brief.run_id == str(run.run_id) and brief.created == run.created
    assert brief.effort == effort and brief.language == "en"
    assert request.prompt not in brief.body
    scope = read_artifact(folder, Scope)
    assert scope.language == "en" and scope.output_type == "outline"
    assert (scope.length.target, scope.length.unit) == (6, "items")
    assert scope.date_cutoff == date(2026, 12, 15)
    assert scope.citation_style == "OSCOLA"
    assert scope.allowed_sources == ["local_files"] and scope.jurisdictions == ["VN", "EU"]
    assert "CELEX" in scope.body and "điều, khoản, điểm" in scope.body
    plan = read_artifact(folder, Plan)
    assert "bản, quyền" in plan.body and "2026-12-15" in plan.body
    if effort == "low":
        assert "tầng 3" not in plan.steps[-1].done_criteria
    else:
        assert ("30%" if effort == "medium" else "100%") in plan.steps[-1].done_criteria
    assert [s.agent for s in plan.steps] == ["context", "retriever", "writer", "verifier"]
    assert all(s.inputs and s.outputs and s.done_criteria for s in plan.steps)
    config = read_artifact(folder, RunConfig)
    assert config.profile == "free"
    routed = {s.id: s for s in config.steps}
    assert len(routed) == len(config.steps)
    assert ("s3" in routed) == (effort != "low")
    for step in plan.steps:
        assert step.tier == routed[step.id].tier == execute
        assert step.effort == routed[step.id].effort == effort
    assert routed["s7"].max_calls == int(effort != "low")
    assert config.limits.max_cost_usd == 0
    assert config.limits.max_calls == sum(s.max_calls for s in config.steps) == expected_calls


def test_low_uses_no_planner_and_only_three_questions(
    store: SQLiteStorage, monkeypatch: pytest.MonkeyPatch,
) -> None:
    def unexpected_planner(*args: object) -> None:
        pytest.fail("low called planner")

    monkeypatch.setattr(MockProvider, "planner", unexpected_planner)
    engine = PlanningEngine(store, CONFIG, MockProvider(), max_calls=2)
    result = engine.create(CreateRun(prompt="Tóm tắt dữ liệu cá nhân?\n## Giả định\n???", effort="low"))
    assert result.status == "queued"
    folder = store.vault / "runs" / str(result.run_id)
    questions = read_artifact(folder, Brief).body.split("## Câu hỏi làm rõ")[1].split("##")[0]
    assert questions.count("?") == 3
    scope = read_artifact(folder, Scope)
    assert scope.jurisdictions == [] and "L-01" not in scope.body
    assert len(scope.body.splitlines()) == 8
    assert read_artifact(folder, Plan).steps[-1].agent == "verifier"


def test_rule_precedence_and_local_configuration(store: SQLiteStorage, tmp_path: Path) -> None:
    (store.vault / "profile/style.md").write_text(
        "---\nid: private-style\n---\n# Văn phong\n- **G-01** thay G\n- **L-07** thay L\n- **U-01** Dùng bảng.\n"
        "- **U-01** Ghi trùng.\n- Viết gọn.\n", encoding="utf-8",
    )
    root = tmp_path / "config"
    shutil.copytree(CONFIG, root)
    path = root / "effort.yaml"
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    data["medium"].update(brief="smart", execute="fast")
    path.write_text(yaml.safe_dump(data), encoding="utf-8")
    engine = PlanningEngine(store, root, MockProvider())
    result = engine.create(CreateRun(prompt="Danh sách nguồn về đất đai", domain="law_vn"))
    folder = store.vault / "runs" / str(result.run_id)
    scope = read_artifact(folder, Scope)
    assert scope.output_type == "source_list"
    assert "Dùng bảng." in scope.body and "Viết gọn." in scope.body
    assert "thay G" not in scope.body and "thay L" not in scope.body
    assert "Ghi trùng" not in scope.body and "CELEX" not in scope.body
    assert "private-style" not in scope.body
    expected = [f"{k}-{i:02}" for k, n in (("G", 8), ("L", 8), ("U", 2)) for i in range(1, n + 1)]
    assert re.findall(r"^\d+\. \*\*(\w-\d+)\*\*", scope.body, re.M) == expected
    assert all(line.startswith(f"{i}. ") for i, line in enumerate(scope.body.splitlines(), 1))
    config = read_artifact(folder, RunConfig)
    assert config.steps[0].tier == "smart" and config.steps[-1].tier == "fast"


def test_budget_and_missing_rules_stop_before_planning(store: SQLiteStorage, tmp_path: Path) -> None:
    request = CreateRun(prompt="So sánh", domain="law_eu")
    engine = PlanningEngine(store, CONFIG, MockProvider(), max_calls=2)
    short = engine.create(request)
    assert short.status == "budget_exceeded"
    assert not (store.vault / "runs" / str(short.run_id) / "plan.md").exists()
    root = tmp_path / "config"
    shutil.copytree(CONFIG, root)
    (root / "rules/law.md").write_text("# empty", encoding="utf-8")
    failed = PlanningEngine(store, root, MockProvider()).create(request)
    info = store.get_run(failed.run_id)
    assert info and info.status == "failed" and info.steps[-1].status == "failed"
    assert not (store.vault / "runs" / str(failed.run_id) / "run.yaml").exists()


def test_gate_for_data_changes_and_no_unverified_plan(
    store: SQLiteStorage, monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider = MockProvider()
    engine = PlanningEngine(store, CONFIG, provider)
    result = engine.create(CreateRun(prompt="Đề cương", effort="low"), changes_data=True)
    assert result.status == "waiting_approval"
    monkeypatch.setattr(provider, "planner", lambda *_: Plan(steps=[]))
    failed = engine.create(CreateRun(prompt="Bản tin hàng ngày"))
    assert failed.status == "failed"
    assert not (store.vault / "runs" / str(failed.run_id) / "run.yaml").exists()


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[httpx.AsyncClient]:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("AGENTFORGE_CONFIG", str(CONFIG))
    monkeypatch.setenv("AGENTFORGE_PROVIDER", "mock")
    monkeypatch.setenv("AGENTFORGE_TOKEN", "local-test")
    async with lifespan(app), httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test",
        headers={"Authorization": "Bearer local-test"},
    ) as http:
        yield http


@pytest.mark.anyio
async def test_gate_rejects_stale_and_duplicate_decisions(
    client: httpx.AsyncClient, tmp_path: Path,
) -> None:
    response = await client.post("/runs", json={"prompt": "Tóm tắt", "effort": "high"})
    assert response.status_code == 202 and response.json()["status"] == "waiting_approval"
    run_id = response.json()["run_id"]
    url = f"/runs/{run_id}"
    state = (await client.get(url)).json()
    path = tmp_path / "vault/runs" / run_id / "plan.md"
    original = path.read_bytes()
    assert state["pending_gate"] == "plan"
    assert state["payload_hash"] == hashlib.sha256(original).hexdigest()
    decision = {"gate": "plan", "decision": "approved", "payload_hash": state["payload_hash"]}
    endpoint = url + "/approve"
    assert (await client.post(endpoint, json=decision, headers={"Authorization": ""})).status_code == 401
    assert (await client.post(endpoint, json={**decision, "gate": "scope"})).status_code == 422
    assert (await client.post(f"/runs/{uuid4()}/approve", json=decision)).status_code == 404
    path.write_bytes(original + b"\n")
    assert (await client.post(endpoint, json=decision)).status_code == 409
    assert (await client.get(url)).json()["status"] == "waiting_approval"
    path.write_bytes(original)
    # Restart the storage layer to ensure approval does not depend on in-memory flags.
    app.state.storage = SQLiteStorage(tmp_path / "vault")
    responses = await asyncio.gather(*(client.post(endpoint, json=decision) for _ in range(2)))
    assert sorted(r.status_code for r in responses) == [200, 409]
    detail = (await client.get(url)).json()
    assert detail["status"] == "queued" and "pending_gate" not in detail
    assert detail["steps"] == state["steps"] and path.read_bytes() == original


@pytest.mark.anyio
async def test_rejection_and_non_gated_run(client: httpx.AsyncClient) -> None:
    for effort, code in (("high", 200), ("medium", 409), ("low", 409)):
        run = (await client.post("/runs", json={"prompt": "Tóm tắt", "effort": effort})).json()
        url = f"/runs/{run['run_id']}"
        state = (await client.get(url)).json()
        decision = {
            "decision": "rejected", "gate": "plan", "payload_hash": state.get("payload_hash", "0" * 64),
        }
        assert (await client.post(url + "/approve", json=decision)).status_code == code
        after = (await client.get(url)).json()
        assert after["status"] == ("cancelled" if effort == "high" else "queued")
        assert len(after["steps"]) == 4
