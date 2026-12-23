from pathlib import Path

import pytest

from agentforge.cli import main


def test_init_vault_uses_current_directory(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    assert main(["init-vault"]) == 0
    assert (tmp_path / "vault/profile/style.md").is_file()
    assert list(tmp_path.iterdir()) == [tmp_path / "vault"]


def test_conflicting_file_is_preserved(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    conflict = tmp_path / "vault"
    conflict.write_bytes(b"existing")
    assert main(["init-vault"]) != 0
    assert conflict.read_bytes() == b"existing"
