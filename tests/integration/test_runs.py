"""Sprint 1 acceptance and failure cases, isolated from the user's vault."""

import asyncio
import json
import logging
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date, datetime, timezone
from pathlib import Path
from typing import AsyncIterator
from uuid import UUID, uuid4

import httpx
import pytest
import yaml
from pydantic import ValidationError

from agentforge.api.app import app, lifespan
from agentforge.cli import main
from agentforge.storage import (
    Brief, CreateRun, Plan, RunConfig, Scope, SQLiteStorage, StorageError,
    read_artifact, write_artifact,
)

BODY = """## Ý định
Đối chiếu quy định
## Thực thể/khái niệm chính
Dữ liệu
## Dàn ý đề xuất
- Tổng quan
## Câu hỏi làm rõ
1. Đến ngày nào?
## Giả định
Chỉ dùng tài liệu cục bộ.
"""


def make_brief(body: str = BODY) -> Brief:
    return Brief(
        run_id="r1", created=datetime.now(timezone.utc), effort="medium",
        domain="law_compare", language="vi", body=body,
    )


@pytest.mark.parametrize("cutoff", [
    None, date(2026, 12, 23), datetime(2026, 12, 23, tzinfo=timezone.utc),
])
def test_artifacts_round_trip(tmp_path: Path, cutoff: date | datetime | None) -> None:
    step = {"id": "s1", "effort": "high", "tier": "smart"}
    scope = Scope(
        output_type="outline", length={"unit": "items", "target": 5}, language="vi",
        citation_style="tự do", allowed_sources=["local_files"], jurisdictions=["VN"],
        date_cutoff=cutoff, forbidden=[], must_include=["Tóm tắt"],
        body="1. Không bịa nguồn.\n\n---\n\n2. Ghi rõ phạm vi.\n",
    )
    plan = Plan(steps=[{
        **step, "agent": "briefer", "inputs": ["prompt"], "outputs": ["brief.md"],
        "done_criteria": ["Đủ năm mục"],
    }])
    config = RunConfig(
        profile="free", steps=[{**step, "max_calls": 1}],
        limits={"max_cost_usd": 0.0, "max_calls": 2},
    )
    for artifact in (make_brief(), scope, plan, config):
        path = write_artifact(tmp_path, artifact)
        assert read_artifact(tmp_path, type(artifact)) == artifact
        text = path.read_text(encoding="utf-8")
        if artifact is config:
            assert yaml.safe_load(text) == config.model_dump()
        else:
            assert text.startswith("---\n")
            assert text.endswith("---\n" + artifact.body)
            assert "body" not in yaml.safe_load(text.split("---\n", 2)[1])
    assert {p.name for p in tmp_path.iterdir()} == {"brief.md", "scope.md", "plan.md", "run.yaml"}


def test_invalid_artifacts(tmp_path: Path) -> None:
    with pytest.raises(ValidationError):
        make_brief(BODY.replace("## Giả định", "2. B?\n3. C?\n4. D?\n## Giả định"))
    with pytest.raises(ValidationError):
        make_brief("## Ý định\n")
    with pytest.raises(ValidationError):
        RunConfig(profile="free-local", steps=[], limits={"max_cost_usd": 0, "max_calls": 1})
    (tmp_path / "scope.md").write_text("---\nlanguage: en\n", encoding="utf-8")
    with pytest.raises(ValueError, match="front matter"):
        read_artifact(tmp_path, Scope)
    (tmp_path / "plan.md").write_text("---\nsteps: [invalid]\n---\n", encoding="utf-8")
    with pytest.raises(ValidationError):
        read_artifact(tmp_path, Plan)
    (tmp_path / "plan.md").write_text("---\nbody: duplicate\nsteps: []\n---\n", encoding="utf-8")
    with pytest.raises(ValueError, match="metadata"):
        read_artifact(tmp_path, Plan)


def test_concurrent_first_open(tmp_path: Path) -> None:
    def create(prompt: str) -> UUID:
        return SQLiteStorage(tmp_path).create_run(CreateRun(prompt=prompt)).run_id

    with ThreadPoolExecutor(max_workers=4) as pool:
        ids = list(pool.map(create, ("a", "b", "c", "d")))
    with closing(sqlite3.connect(tmp_path / ".index/agentforge.db")) as db:
        assert db.execute("SELECT count(*) FROM schema_migrations").fetchone()[0] == 1
        assert {row[0] for row in db.execute("SELECT id FROM runs")} == set(map(str, ids))


def test_schema_reopen_constraints_and_cost(tmp_path: Path) -> None:
    store = SQLiteStorage(tmp_path)
    run = store.create_run(CreateRun(prompt="Nghiên cứu"))
    with store._connect() as db:
        tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert {
            "runs", "steps", "sources", "claims", "schedules", "schedule_runs",
            "sent_items", "usage", "eval_results", "vault_notes_fts", "schema_migrations",
        } <= tables
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY"):
            db.execute("INSERT INTO steps(id,run_id,name,status) VALUES('s','bad','brief','done')")
        db.execute("INSERT INTO vault_notes_fts(body) VALUES ('luật')")
        assert db.execute("SELECT count(*) FROM vault_notes_fts WHERE body MATCH 'luật'").fetchone()[0] == 1
        assert db.execute("SELECT count(*) FROM vault_notes_fts WHERE body MATCH 'luat'").fetchone()[0] == 0
        db.executemany(
            "INSERT INTO steps(id,run_id,name,status,cost_usd) VALUES(?,?,?,'done',?)",
            [("s1", str(run.run_id), "brief", 0.1), ("s2", str(run.run_id), "scope", 0.2)],
        )

    reopened = SQLiteStorage(tmp_path)
    info = reopened.get_run(run.run_id)
    assert info and info.cost_usd == pytest.approx(0.3)
    assert [s.name for s in info.steps] == ["brief", "scope"]
    with reopened._connect() as db:
        assert db.execute("SELECT count(*) FROM schema_migrations").fetchone()[0] == 1
        db.execute("UPDATE schema_migrations SET checksum='unexpected'")
    with pytest.raises(StorageError):
        SQLiteStorage(tmp_path)


def test_workspace_conflict_rolls_back_insert(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    store = SQLiteStorage(tmp_path)
    run_id = uuid4()
    monkeypatch.setattr("agentforge.storage.uuid4", lambda: run_id)
    existing = tmp_path / "runs" / str(run_id)
    existing.mkdir()
    with pytest.raises(StorageError):
        store.create_run(CreateRun(prompt="test"))
    assert store.get_run(run_id) is None
    assert existing.is_dir()


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def client(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> AsyncIterator[httpx.AsyncClient]:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("AGENTFORGE_TOKEN", "test-local-token")
    async with lifespan(app), httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test",
        headers={"Authorization": "Bearer test-local-token"},
    ) as session:
        yield session


@pytest.mark.anyio
async def test_api_cli_share_vault(
    client: httpx.AsyncClient, tmp_path: Path, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.INFO)
    assert main(["health"]) == 0
    health = json.loads(caplog.messages[-1])
    assert health["status"] == "ok" and health["version"] and health["models"] == []
    assert (await client.get("/health")).json() == health

    prompt = "  Đối chiếu 'VN' và EU  "
    response = await client.post("/runs", json={"prompt": prompt})
    assert response.status_code == 202
    api_id = response.json()["run_id"]
    assert response.json()["status"] == "queued"
    assert main(["runs", "get", api_id]) == 0
    info = json.loads(caplog.messages[-1])
    assert (info["effort"], info["domain"], info["profile"]) == ("medium", "generic", "free")
    assert info == (await client.get(f"/runs/{api_id}")).json()
    assert "prompt" not in info and "user_prompt" not in info

    assert main(["runs", "create", "--prompt", prompt, "--effort", "high", "--domain", "law_vn"]) == 0
    cli_id = json.loads(caplog.messages[-1])["run_id"]
    assert UUID(cli_id) != UUID(api_id)
    detail = (await client.get(f"/runs/{cli_id}")).json()
    assert (detail["effort"], detail["domain"]) == ("high", "law_vn")
    assert detail["status"] == "queued" and detail["steps"] == [] and detail["cost_usd"] == 0

    vault = tmp_path / "vault"
    with closing(sqlite3.connect(vault / ".index/agentforge.db")) as db:
        assert dict(db.execute("SELECT id, user_prompt FROM runs")) == {api_id: prompt, cli_id: prompt}
    for run_id in (api_id, cli_id):
        assert list((vault / "runs" / run_id).iterdir()) == []
    assert prompt not in caplog.text and "test-local-token" not in caplog.text
    assert all(prompt not in note.read_text(encoding="utf-8") for note in vault.rglob("*.md"))


@pytest.mark.anyio
async def test_invalid_requests_do_not_create_runs(
    client: httpx.AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    missing = uuid4()
    assert (await client.get(f"/runs/{missing}")).status_code == 404
    assert (await client.get("/runs/bad-id")).status_code == 422
    assert main(["runs", "get", str(missing)]) == 1
    assert main(["runs", "create", "--prompt", "   "]) == 2
    for data in ({}, {"prompt": " \n"}, {"prompt": "x", "domain": "other"},
                 {"prompt": "x", "profile": "paid"}, {"prompt": "x", "effort": "max"}):
        assert (await client.post("/runs", json=data)).status_code == 422
    client.headers.clear()
    assert (await client.get("/health")).status_code == 200
    assert (await client.get(f"/runs/{missing}")).status_code == 401
    assert (await client.post("/runs", json={"prompt": "x"})).status_code == 401
    client.headers["Authorization"] = "Bearer wrong"
    assert (await client.post("/runs", json={"prompt": "x"})).status_code == 401
    monkeypatch.delenv("AGENTFORGE_TOKEN")
    assert (await client.post("/runs", json={"prompt": "x"})).status_code == 503
    assert not list((tmp_path / "vault/runs").iterdir())
    with closing(sqlite3.connect(tmp_path / "vault/.index/agentforge.db")) as db:
        assert db.execute("SELECT count(*) FROM runs").fetchone()[0] == 0


@pytest.mark.anyio
async def test_api_workspace_error(client: httpx.AsyncClient, tmp_path: Path) -> None:
    (tmp_path / "vault/runs").rmdir()
    response = await client.post("/runs", json={"prompt": "private"})
    assert response.status_code == 503
    assert "private" not in response.text and str(tmp_path) not in response.text
    with closing(sqlite3.connect(tmp_path / "vault/.index/agentforge.db")) as db:
        assert db.execute("SELECT count(*) FROM runs").fetchone()[0] == 0


@pytest.mark.anyio
async def test_concurrent_runs(client: httpx.AsyncClient, tmp_path: Path) -> None:
    responses = await asyncio.gather(*(
        client.post("/runs", json={"prompt": f"input {i}"}) for i in range(5)
    ))
    assert all(response.status_code == 202 for response in responses)
    ids = {response.json()["run_id"] for response in responses}
    assert len(ids) == 5
    assert ids == {p.name for p in (tmp_path / "vault/runs").iterdir()}
