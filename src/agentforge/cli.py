"""Command-line entry point for AgentForge Research."""

import argparse
import logging
from pathlib import Path

from .vault.store import initialize_vault

logger = logging.getLogger(__name__)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="agentforge")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init-vault", help="Create missing files in ./vault/")
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    if args.command == "init-vault":
        try:
            initialize_vault(Path("vault"))
        except OSError as error:
            logger.error("Cannot initialize ./vault/: %s", error)
            return 1
        logger.info("Ready: ./vault/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
