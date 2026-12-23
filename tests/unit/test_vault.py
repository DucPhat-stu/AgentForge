from pathlib import Path

from agentforge.vault.store import initialize_vault


def test_initialize_creates_research_layout(tmp_path: Path) -> None:
    root = tmp_path / "vault"
    initialize_vault(root)

    for directory in (
        "project/decisions", "profile/topics", "profile/schedules",
        "notes", "sources", "runs", ".index",
    ):
        assert (root / directory).is_dir(), directory
    for note in (
        "INDEX.md", "project/goals.md", "project/rules.md",
        "project/glossary.md", "profile/style.md",
    ):
        assert (root / note).read_text(encoding="utf-8").startswith("# "), note
    assert not list((root / "runs").iterdir())
    assert not list((root / ".index").iterdir())


def test_reinitialize_preserves_notes_and_repairs_missing_paths(tmp_path: Path) -> None:
    initialize_vault(tmp_path)
    style = tmp_path / "profile/style.md"
    style.write_text("Giữ nguyên dấu tiếng Việt.", encoding="utf-8")
    (tmp_path / "project/goals.md").unlink()
    (tmp_path / "notes").rmdir()

    initialize_vault(tmp_path)

    assert style.read_text(encoding="utf-8") == "Giữ nguyên dấu tiếng Việt."
    assert (tmp_path / "project/goals.md").is_file()
    assert (tmp_path / "notes").is_dir()
