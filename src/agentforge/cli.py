"""Command-line entry point for AgentForge Research."""

import argparse
import logging
import sys
from pathlib import Path
from typing import get_args
from uuid import UUID

from pydantic import ValidationError

from .storage import CreateRun, Domain, Effort, SQLiteStorage, Storage, StorageError
from .vault.store import initialize_vault

logger = logging.getLogger(__name__)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="agentforge")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init-vault", help="Create missing files in ./vault/")
    commands.add_parser("health", help="Check local storage and application version")
    runs = commands.add_parser("runs", help="Manage local research runs")
    actions = runs.add_subparsers(dest="action", required=True)
    create = actions.add_parser("create", help="Create an empty run")
    create.add_argument("--prompt", required=True)
    create.add_argument("--effort", choices=get_args(Effort), default=argparse.SUPPRESS)
    create.add_argument("--domain", choices=get_args(Domain), default=argparse.SUPPRESS)
    get = actions.add_parser("get", help="Show run status, steps and cost")
    get.add_argument("run_id", type=UUID)
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stdout)
    vault = Path("vault")
    try:
        if args.command == "init-vault":
            initialize_vault(vault)
            logger.info("Ready: ./vault/")
            return 0

        store: Storage = SQLiteStorage(vault)
        if args.command == "health":
            result = store.health()
        elif args.action == "create":
            fields = {k: v for k, v in vars(args).items() if k in CreateRun.model_fields}
            request = CreateRun.model_validate(fields)
            result = store.create_run(request)
        else:
            result = store.get_run(args.run_id)
            if result is None:
                logger.error("Run not found")
                return 1
        logger.info("%s", result.model_dump_json())
    except ValidationError:
        logger.error("Invalid run data")
        return 2
    except (OSError, StorageError):
        logger.error("Cannot access ./vault/")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
