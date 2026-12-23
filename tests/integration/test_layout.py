from importlib import import_module
from pathlib import Path
from pkgutil import walk_packages

import pytest

import agentforge


def test_package_tree_imports_without_initializing_data(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    names = {
        item.name
        for item in walk_packages(agentforge.__path__, prefix="agentforge.")
    }
    for package in (
        "core", "pipeline", "agents", "connectors", "verify", "vault",
        "scheduler", "storage", "api.routes", "cli",
    ):
        assert f"agentforge.{package}" in names
    for name in sorted(names):
        import_module(name)
    assert not list(tmp_path.iterdir())
