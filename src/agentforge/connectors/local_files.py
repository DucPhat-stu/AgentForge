"""Read user-supplied documents within one explicitly selected directory."""

import re
from io import BytesIO
from pathlib import Path
from typing import Iterable, Iterator
from zipfile import ZipFile

from defusedxml import ElementTree
from pypdf import PdfReader

from .base import Connector, Extraction, LocatorMap, SourceCache, SourceDoc, SourceRef


def _docx_paragraphs(data: bytes) -> Iterator[str]:
    with ZipFile(BytesIO(data)) as archive:
        part = archive.getinfo("word/document.xml")
        if part.file_size > 32 * 1024**2:
            raise ValueError("DOCX document XML exceeds 32 MiB")
        root = ElementTree.fromstring(archive.read(part))
    namespace = root.tag.removesuffix("document")
    for paragraph in root.iter(namespace + "p"):
        chunks = []
        for node in paragraph.iter():
            if node.tag == namespace + "t":
                chunks.append(node.text or "")
            elif node.tag == namespace + "tab":
                chunks.append("\t")
            elif node.tag in (namespace + "br", namespace + "cr"):
                chunks.append("\n")
        yield "".join(chunks)


_HEADING = re.compile(
    r"^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*)?"
    r"(?:Điều[ \t]+(?P<article>[0-9]+[a-zđ]?)(?=[.:]|\*\*|[ \t]*$)"
    r"|(?P<clause>[0-9]+)\.(?=[ \t])|(?P<point>[a-zđ])\)(?=[ \t]))",
    re.MULTILINE | re.IGNORECASE,
)


def _legal_locators(text: str, locators: LocatorMap) -> None:
    """Close each Điều/khoản/điểm at the next heading of equal or higher rank."""
    active: list[tuple[str, int]] = []

    def close(depth: int, end: int) -> None:
        while len(active) > depth:
            key, start = active.pop()
            locators.add(key, start, end)

    for match in _HEADING.finditer(text):
        if match["article"]:
            close(0, match.start())
            key = f"Điều {match['article']}"
        elif match["clause"] and active:
            close(1, match.start())
            key = f"{active[0][0]} khoản {match['clause']}"
        elif match["point"] and len(active) >= 2:
            close(2, match.start())
            key = f"{active[1][0]} điểm {match['point'].lower()}"
        else:
            continue
        active.append((key, match.start()))
    close(0, len(text))


def _extract(data: bytes, suffix: str) -> Extraction:
    units: Iterable[str]
    if suffix == ".pdf":
        units = (page.extract_text() for page in PdfReader(BytesIO(data)).pages)
    elif suffix == ".docx":
        units = _docx_paragraphs(data)
    else:
        units = re.split(r"\n[ \t]*\n+", data.decode("utf-8-sig").replace("\r\n", "\n"))

    kind = "page" if suffix == ".pdf" else "paragraph"
    locators = LocatorMap()
    chunks = []
    offset = 0
    for index, unit in enumerate(units, 1):
        chunk = unit.strip()
        if not chunk:
            continue  # Preserve the original page or paragraph number across gaps.
        chunks.append(chunk)
        locators.add(f"{kind}:{index}", offset, offset + len(chunk))
        offset += len(chunk) + 2
    text = "\n\n".join(chunks)
    if not text:
        raise ValueError("Source contains no extractable text")
    _legal_locators(text, locators)
    spans = locators.resolve(text)
    # The main document and its annex may both have an "Điều 1".
    # A child of an ambiguous heading cannot identify its parent.
    return text, {
        key: span for key, span in spans.items()
        if key.partition(" khoản ")[0] in spans and key.partition(" điểm ")[0] in spans
    }


class LocalFilesConnector(Connector):
    name = "local_files"
    extensions = {".pdf", ".docx", ".md"}

    def __init__(self, root: Path, cache: SourceCache) -> None:
        self.root = root.resolve(strict=True)
        self.cache = cache

    def search(self, query: str, filters: dict) -> list[SourceRef]:
        """Match relative filenames. Language is supplied by the importer."""
        results = []
        for path in sorted(self.root.rglob("*")):
            name = path.relative_to(self.root).as_posix()
            if path.suffix.lower() not in self.extensions or query.casefold() not in name.casefold():
                continue
            if path.resolve().is_relative_to(self.root) and path.is_file():
                results.append(SourceRef(
                    connector=self.name, external_id=name, title=path.stem,
                    language=filters.get("language"),
                ))
        return results

    def fetch(self, ref: SourceRef) -> SourceDoc:
        relative = Path(ref.external_id)
        if ref.connector != self.name or relative.anchor or ".." in relative.parts:
            raise ValueError("Invalid local reference")
        path = (self.root / relative).resolve()
        suffix = path.suffix.lower()
        if not path.is_relative_to(self.root) or suffix not in self.extensions:
            raise ValueError("Invalid local source")
        # A user may have replaced the file without changing its name.
        return self.cache.fetch(
            ref, path.read_bytes, lambda data: _extract(data, suffix), refresh=True
        )
