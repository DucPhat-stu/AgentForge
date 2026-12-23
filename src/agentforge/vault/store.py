"""Create the on-disk vault layout defined in core-docs §8.1 and §10."""

from pathlib import Path


def initialize_vault(root: Path) -> None:
    """Create missing directories and starter notes without rewriting user data."""
    for directory in (
        "project/decisions",
        "profile/topics",
        "profile/schedules",
        "notes",
        "sources",
        "runs",
        ".index",
    ):
        (root / directory).mkdir(parents=True, exist_ok=True)

    for name, title in {
        "INDEX.md": "Mục lục nghiên cứu",
        "project/goals.md": "Mục tiêu nghiên cứu",
        "project/rules.md": "Quy tắc dự án",
        "project/glossary.md": "Thuật ngữ",
        "profile/style.md": "Văn phong và cách trích dẫn",
    }.items():
        path = root / name
        try:
            with path.open("x", encoding="utf-8") as note:
                note.write(f"# {title}\n")
        except FileExistsError:
            if not path.is_file():
                raise
