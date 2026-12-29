"""Local storage for the run artifacts (§4) and SQLite records (§7)."""

import hashlib
import os
import re
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import date, datetime, timezone
from importlib.metadata import version
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import ClassVar, Iterator, Literal, Protocol, TypeVar
from uuid import UUID, uuid4

import yaml
from pydantic import BaseModel, Field, field_validator

from ..vault.store import initialize_vault

Effort = Literal["low", "medium", "high"]
Domain = Literal["law_vn", "law_eu", "law_compare", "generic"]
Profile = Literal["free", "hybrid", "paid"]
Language = Literal["vi", "en"]
Tier = Literal["fast", "smart"]
BUSY_TIMEOUT_SECONDS = 5


class Model(BaseModel, extra="forbid", allow_inf_nan=False):
    """Reject unknown fields instead of silently dropping artifact data."""


class Markdown(Model):
    filename: ClassVar[str]
    body: str


class Brief(Markdown):
    filename = "brief.md"
    run_id: str
    created: datetime
    effort: Effort
    domain: Domain
    language: Language

    @staticmethod
    def sections(body: str) -> dict[str, str]:
        parts = re.split(r"^##[ \t]+(.+?)[ \t]*$", body, flags=re.MULTILINE)
        sections = dict(zip(parts[1::2], (s.strip() for s in parts[2::2])))
        if len(sections) != len(parts[1::2]):
            raise ValueError("Duplicate brief heading")
        return sections

    @field_validator("body")
    @classmethod
    def validate_sections(cls, body: str) -> str:
        sections = cls.sections(body)
        if list(sections) != [
            "Ý định", "Thực thể/khái niệm chính", "Dàn ý đề xuất",
            "Câu hỏi làm rõ", "Giả định",
        ]:
            raise ValueError("Expected the five brief headings in §4.1")
        questions = sections["Câu hỏi làm rõ"]
        items = re.findall(r"^\s*(?:[-*+]|\d+[.)])\s+", questions, re.MULTILINE)
        if max(questions.count("?"), len(items)) > 3:
            raise ValueError("A brief may contain at most three clarification questions")
        return body


class Length(Model):
    unit: Literal["words", "pages", "items"]
    target: int = Field(gt=0)


class Scope(Markdown):
    filename = "scope.md"
    output_type: Literal["summary", "outline", "idea_development", "source_list", "daily_digest"]
    length: Length
    language: Language
    citation_style: str
    allowed_sources: list[Literal["eurlex", "vbpl", "scholar", "local_files"]]
    jurisdictions: list[Literal["VN", "EU"]]
    date_cutoff: date | datetime | None
    forbidden: list[str]
    must_include: list[str]


class Step(Model):
    id: str
    tier: Tier
    effort: Effort


class PlanStep(Step):
    agent: str
    inputs: list[str]
    outputs: list[str]
    done_criteria: list[str] | str


class Plan(Markdown):
    filename = "plan.md"
    steps: list[PlanStep]
    body: str = ""


class RunStep(Step):
    max_calls: int = Field(ge=0)


class Limits(Model):
    max_cost_usd: float = Field(ge=0)
    max_calls: int = Field(ge=0)


class RunConfig(Model):
    filename: ClassVar[str] = "run.yaml"
    profile: Profile
    steps: list[RunStep]
    limits: Limits


Artifact = TypeVar("Artifact", Brief, Scope, Plan, RunConfig)


def write_artifact(workspace: Path, artifact: Artifact) -> Path:
    """Write only the model's canonical filename, replacing it atomically."""
    path = workspace / artifact.filename
    # Preserve YAML date vs. timestamp types, including midnight in a given zone.
    data = artifact.model_dump(exclude={"body"})
    text = yaml.safe_dump(data, sort_keys=False, allow_unicode=True)
    if isinstance(artifact, Markdown):
        text = f"---\n{text}---\n{artifact.body}"

    temp = NamedTemporaryFile(dir=workspace, suffix=".tmp", delete=False)
    try:
        with temp:
            temp.write(text.encode("utf-8"))
            temp.flush()
            os.fsync(temp.fileno())
        Path(temp.name).replace(path)
    finally:
        Path(temp.name).unlink(missing_ok=True)
    return path


def read_artifact(workspace: Path, model: type[Artifact]) -> Artifact:
    text = (workspace / model.filename).read_text(encoding="utf-8")
    if model is RunConfig:
        return model.model_validate(yaml.safe_load(text))

    match = re.fullmatch(r"---\n(.*?)\n---(?:\n(.*))?", text, flags=re.DOTALL)
    if not match:
        raise ValueError("Missing YAML front matter")
    data = yaml.safe_load(match[1])
    if not isinstance(data, dict) or "body" in data:
        raise ValueError("Expected metadata fields only in front matter")
    return model.model_validate({**data, "body": match[2] or ""})


class CreateRun(Model):
    prompt: str = Field(pattern=r"\S", repr=False)
    effort: Effort = "medium"
    domain: Domain = "generic"


class RunSummary(Model):
    run_id: UUID
    status: str


class StepInfo(Model):
    id: str
    name: str
    status: str
    model: str | None
    tier: str | None
    cost_usd: float


class RunInfo(RunSummary):
    created: datetime
    domain: Domain
    effort: Effort
    profile: Profile
    steps: list[StepInfo]
    cost_usd: float


class WaitingPlan(RunInfo):
    pending_gate: Literal["plan"] = "plan"
    payload_hash: str


class PlanDecision(Model):
    gate: Literal["plan"]
    decision: Literal["approved", "rejected"]
    payload_hash: str = Field(pattern="^[0-9a-f]{64}$")


class ApprovalConflict(Exception):
    """The run is not waiting for this version of the plan."""


PlanningStatus = Literal["queued", "waiting_approval", "failed", "budget_exceeded"]


class Health(Model):
    status: Literal["ok"] = "ok"
    version: str
    database: Literal["ok"] = "ok"
    models: list[str] = Field(default_factory=list)


class Storage(Protocol):
    vault: Path

    def health(self) -> Health: ...
    def create_run(self, request: CreateRun) -> RunSummary: ...
    def get_run(self, run_id: UUID) -> RunInfo | None: ...
    def finish_planning(
        self, run_id: UUID, status: PlanningStatus, steps: list[StepInfo],
    ) -> RunSummary: ...
    def decide_plan(self, run_id: UUID, decision: PlanDecision) -> RunSummary | None: ...


class StorageError(Exception):
    """The local database or workspace is unavailable."""


def _initialize_schema(db: sqlite3.Connection) -> None:
    """Serialize first startup, including simultaneous CLI and server launches."""
    # Concurrent first opens can race to switch to WAL before busy_timeout applies.
    deadline = time.monotonic() + BUSY_TIMEOUT_SECONDS
    while True:
        try:
            mode = db.execute("PRAGMA journal_mode = WAL").fetchone()[0]
            if mode != "wal":
                raise sqlite3.DatabaseError("WAL mode unavailable")
            break
        except sqlite3.OperationalError as error:
            if str(error) != "database is locked" or time.monotonic() >= deadline:
                raise
            time.sleep(0.025)

    migration = Path(__file__).parent / "migrations" / "001_initial.sql"
    sql = migration.read_text(encoding="utf-8")
    checksum = hashlib.sha256(sql.encode("utf-8")).hexdigest()
    db.execute("BEGIN IMMEDIATE")
    if db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table'").fetchone():
        row = db.execute(
            "SELECT version, checksum FROM schema_migrations ORDER BY version DESC LIMIT 1"
        ).fetchone()
        if not row or tuple(row) != (1, checksum):
            raise sqlite3.DatabaseError("Unknown schema version or migration checksum")
        return

    # executescript would implicitly commit the transaction holding the lock.
    statement = ""
    for line in sql.splitlines(keepends=True):
        statement += line
        if sqlite3.complete_statement(statement):
            db.execute(statement)
            statement = ""
    if statement.strip():
        raise sqlite3.DatabaseError("Incomplete migration statement")
    db.execute(
        "INSERT INTO schema_migrations VALUES (1, ?, ?)",
        (datetime.now(timezone.utc).isoformat(), checksum),
    )


class SQLiteStorage:
    def __init__(self, vault: Path) -> None:
        initialize_vault(vault)
        self.vault = vault.resolve()
        self.database = self.vault / ".index" / "agentforge.db"
        with self._connect() as db:
            _initialize_schema(db)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        try:
            with closing(sqlite3.connect(self.database, timeout=BUSY_TIMEOUT_SECONDS)) as db, db:
                db.row_factory = sqlite3.Row
                db.execute("PRAGMA foreign_keys = ON")
                db.execute("PRAGMA synchronous = NORMAL")
                db.execute("PRAGMA temp_store = MEMORY")
                db.execute("PRAGMA cache_size = -16000")
                yield db
        except (sqlite3.Error, OSError) as error:
            raise StorageError("Cannot access run storage") from error

    def health(self) -> Health:
        with self._connect() as db:
            db.execute("SELECT 1 FROM runs LIMIT 1").fetchone()
        # No model has been verified as available until the local spike.
        return Health(version=version("agentforge-research"))

    def create_run(self, request: CreateRun) -> RunSummary:
        run = RunSummary(run_id=uuid4(), status="queued")
        folder = self.vault / "runs" / str(run.run_id)
        created = False
        try:
            with self._connect() as db:
                db.execute(
                    """INSERT INTO runs (id, created, domain, effort, profile, status, user_prompt)
                       VALUES (?, ?, ?, ?, 'free', ?, ?)""",
                    (str(run.run_id), datetime.now(timezone.utc).isoformat(),
                     request.domain, request.effort, run.status, request.prompt),
                )
                folder.mkdir()
                created = True
        except StorageError:
            if created:  # Commit failed. Only remove the empty folder we just made.
                folder.rmdir()
            raise
        return run

    def get_run(self, run_id: UUID) -> RunInfo | None:
        with self._connect() as db:
            db.execute("BEGIN")
            params = (str(run_id),)
            row = db.execute(
                """SELECT id AS run_id, created, domain, effort, profile, status
                   FROM runs WHERE id = ?""", params,
            ).fetchone()
            if row is None:
                return None
            rows = db.execute(
                """SELECT id, name, status, model, tier, cost_usd FROM steps
                   WHERE run_id = ? ORDER BY rowid""", params,
            )
            steps = [StepInfo(**item) for item in rows]
            cost = sum(s.cost_usd for s in steps)
            if row["status"] == "waiting_approval":
                return WaitingPlan(**row, steps=steps, cost_usd=cost,
                                   payload_hash=self._plan_hash(run_id))
            return RunInfo(**row, steps=steps, cost_usd=cost)

    def finish_planning(
        self, run_id: UUID, status: PlanningStatus, steps: list[StepInfo],
    ) -> RunSummary:
        """Publish the planning steps and their resulting state together."""
        with self._connect() as db:
            updated = db.execute(
                """UPDATE runs SET status=? WHERE id=? AND status='queued'
                   AND NOT EXISTS (SELECT 1 FROM steps WHERE run_id=runs.id)""",
                (status, str(run_id)),
            )
            if updated.rowcount != 1:
                raise StorageError("Run already planned or missing")
            db.executemany(
                """INSERT INTO steps (id, run_id, name, model, tier, status, cost_usd, ended)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                [(s.id, str(run_id), s.name, s.model, s.tier, s.status, s.cost_usd,
                  datetime.now(timezone.utc).isoformat()) for s in steps],
            )
        return RunSummary(run_id=run_id, status=status)

    def _plan_hash(self, run_id: UUID) -> str:
        path = self.vault / "runs" / str(run_id) / Plan.filename
        return hashlib.sha256(path.read_bytes()).hexdigest()

    def decide_plan(self, run_id: UUID, decision: PlanDecision) -> RunSummary | None:
        with self._connect() as db:
            # Serialize decisions across API workers, including after restart.
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT status FROM runs WHERE id=?", (str(run_id),)).fetchone()
            if row is None:
                return None
            if row["status"] != "waiting_approval":
                raise ApprovalConflict
            try:
                if self._plan_hash(run_id) != decision.payload_hash:
                    raise ApprovalConflict
            except FileNotFoundError as exc:
                raise ApprovalConflict from exc
            status = "queued" if decision.decision == "approved" else "cancelled"
            db.execute("UPDATE runs SET status=? WHERE id=?", (status, str(run_id)))
        return RunSummary(run_id=run_id, status=status)
