"""Source snapshots and character offsets for the connectors in §11."""

from datetime import date, datetime, timezone
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Callable, Protocol

from pydantic import AwareDatetime, BaseModel, Field, model_validator

Span = tuple[int, int]
Extraction = tuple[str, dict[str, Span]]


class SourceRef(BaseModel, frozen=True, extra="forbid"):
    connector: str
    external_id: str = Field(min_length=1)
    title: str
    url: str | None = None
    language: str | None = None


class Snapshot(BaseModel, frozen=True, extra="forbid"):
    ref: SourceRef
    retrieved: AwareDatetime
    content_hash: str = Field(pattern=r"^[0-9a-f]{64}$")


class SourceDoc(Snapshot):
    """Each locator identifies text[start:end], with an exclusive end."""

    text: str = Field(pattern=r"\S", repr=False)
    locators: dict[str, Span]
    language: str | None
    effective_from: date | None = None
    status: str = "UNVERIFIED"

    @model_validator(mode="after")
    def validate_offsets(self) -> "SourceDoc":
        for key, (start, end) in self.locators.items():
            if not key.strip() or not 0 <= start < end <= len(self.text):
                raise ValueError("Invalid source locator")
        return self


class Connector(Protocol):
    name: str

    def search(self, query: str, filters: dict) -> list[SourceRef]: ...

    def fetch(self, ref: SourceRef) -> SourceDoc: ...

    def locator_exists(self, doc: SourceDoc, locator: str) -> bool:
        return doc.ref.connector == self.name and locator in doc.locators


class LocatorMap:
    """Never resolve a repeated label to an arbitrary occurrence."""

    def __init__(self) -> None:
        self._spans: dict[str, Span | None] = {}

    def add(self, key: str, start: int, end: int) -> None:
        self._spans[key] = None if key in self._spans else (start, end)

    def resolve(self, text: str) -> dict[str, Span]:
        result = {}
        for key, span in self._spans.items():
            if span is None:
                continue
            start, end = span
            while start < end and text[start].isspace():
                start += 1
            while start < end and text[end - 1].isspace():
                end -= 1
            if start < end:
                result[key] = (start, end)
        return result


def _write(path: Path, data: bytes) -> None:
    temp = NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with temp:
            temp.write(data)
        Path(temp.name).replace(path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


class SourceCache:
    """Keep original bytes by SHA-256 and a separate pointer for each reference."""

    def __init__(self, vault: Path) -> None:
        self.root = vault / "sources"
        (self.root / "refs").mkdir(parents=True, exist_ok=True)

    def fetch(
        self,
        ref: SourceRef,
        load: Callable[[], bytes],
        extract: Callable[[bytes], Extraction],
        *,
        refresh: bool = False,
    ) -> SourceDoc:
        key = sha256(ref.model_dump_json().encode()).hexdigest()
        pointer = self.root / "refs" / f"{key}.json"
        cached = not refresh and pointer.is_file()
        if cached:
            snapshot = Snapshot.model_validate_json(pointer.read_bytes())
            data = (self.root / snapshot.content_hash).read_bytes()
            if snapshot.ref != ref or sha256(data).hexdigest() != snapshot.content_hash:
                raise ValueError("Invalid cached source")
        else:
            data = load()
            snapshot = Snapshot(
                ref=ref, retrieved=datetime.now(timezone.utc), content_hash=sha256(data).hexdigest()
            )

        # Rebuild offsets from the verified original, never from editable metadata.
        text, locators = extract(data)
        doc = SourceDoc(
            **snapshot.model_dump(), text=text, locators=locators, language=ref.language
        )
        if not cached:
            blob = self.root / snapshot.content_hash
            if not blob.exists() or blob.read_bytes() != data:
                _write(blob, data)
            _write(pointer, snapshot.model_dump_json().encode())
        return doc
