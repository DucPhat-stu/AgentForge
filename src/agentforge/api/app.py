"""Local API. Run with uvicorn agentforge.api.app:app --host 127.0.0.1."""

import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, AsyncIterator
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..pipeline.engine import MockProvider, PlanningEngine
from ..storage import (
    ApprovalConflict, CreateRun, Health, PlanDecision, RunInfo, RunSummary, SQLiteStorage,
    Storage, StorageError, WaitingPlan,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.storage = SQLiteStorage(Path("vault"))
    app.state.planner = None
    if os.environ.get("AGENTFORGE_PROVIDER") == "mock":
        config = Path(os.environ.get("AGENTFORGE_CONFIG", "config"))
        app.state.planner = PlanningEngine(app.state.storage, config, MockProvider())
    yield


app = FastAPI(title="AgentForge Research", lifespan=lifespan, openapi_url=None)
bearer = HTTPBearer(auto_error=False)


def require_token(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> None:
    token = os.environ.get("AGENTFORGE_TOKEN")
    if not token:
        raise HTTPException(503, "Set AGENTFORGE_TOKEN before using /runs")
    if credentials is None or not secrets.compare_digest(
        credentials.credentials.encode(), token.encode()
    ):
        raise HTTPException(401, "Invalid local token", headers={"WWW-Authenticate": "Bearer"})


def storage(request: Request) -> Storage:
    return request.app.state.storage


Store = Annotated[Storage, Depends(storage)]


@app.exception_handler(StorageError)
async def storage_unavailable(request: Request, error: StorageError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": "Run storage unavailable"})


@app.get("/health")
def health(store: Store) -> Health:
    return store.health()


@app.post("/runs", status_code=202, dependencies=[Depends(require_token)])
def create_run(request: Request, body: CreateRun, store: Store) -> RunSummary:
    engine: PlanningEngine | None = request.app.state.planner
    return engine.create(body) if engine else store.create_run(body)


@app.get("/runs/{id}", dependencies=[Depends(require_token)])
def get_run(id: UUID, store: Store) -> WaitingPlan | RunInfo:
    run = store.get_run(id)
    if run is None:
        raise HTTPException(404, "Run not found")
    return run


@app.post("/runs/{id}/approve", dependencies=[Depends(require_token)])
def approve_plan(id: UUID, decision: PlanDecision, store: Store) -> RunSummary:
    try:
        result = store.decide_plan(id, decision)
    except ApprovalConflict as error:
        raise HTTPException(409, "Run is not waiting for this plan version") from error
    if result is None:
        raise HTTPException(404, "Run not found")
    return result
