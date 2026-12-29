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

from ..storage import (
    CreateRun, Health, RunInfo, RunSummary, SQLiteStorage, Storage, StorageError,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.storage = SQLiteStorage(Path("vault"))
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
def create_run(request: CreateRun, store: Store) -> RunSummary:
    return store.create_run(request)


@app.get("/runs/{id}", dependencies=[Depends(require_token)])
def get_run(id: UUID, store: Store) -> RunInfo:
    run = store.get_run(id)
    if run is None:
        raise HTTPException(404, "Run not found")
    return run
