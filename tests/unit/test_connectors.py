"""Offline Sprint 3 fixtures. The Cellar structure follows docs/spikes/eurlex.md."""

from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

import httpx
import pytest
from defusedxml.common import EntitiesForbidden
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from agentforge.connectors.base import SourceCache, SourceDoc, SourceRef
from agentforge.connectors.eurlex import EurLexConnector
from agentforge.connectors.local_files import LocalFilesConnector

CONFIG = Path(__file__).resolve().parents[2] / "config"
WORK = "http://publications.europa.eu/resource/cellar/3e485e15-11bd-11e6-ba9a-01aa75ed71a1"
LOOKUP = {"results": {"bindings": [{"work": {"type": "uri", "value": WORK}}]}}
XHTML = """<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
  <head><title>Outside the body</title></head>
  <body><p>Recital</p><div id="art_5"><p>Article 5</p>
    <div id="005.001"><p>1. Intro</p>
      <table><tbody><tr><td>(b)</td><td>Second</td></tr></tbody></table>
      <table><tbody><tr><td>(a)</td><td><p>First <em>point</em></p></td></tr></tbody></table>
    </div><div id="005.002"><p>2. Other</p></div>
  </div><div id="art_6"><p>Article 6</p></div></body></html>"""


def excerpt(doc: SourceDoc, locator: str) -> str:
    start, end = doc.locators[locator]
    return doc.text[start:end].strip()


@pytest.fixture
def cache(tmp_path: Path) -> SourceCache:
    return SourceCache(tmp_path / "vault")


@pytest.fixture
def local(tmp_path: Path, cache: SourceCache) -> LocalFilesConnector:
    root = tmp_path / "imports"
    root.mkdir()
    return LocalFilesConnector(root, cache)


def test_markdown_offsets_and_source_versions(local: LocalFilesConnector) -> None:
    raw = (
        "# Điều 5. Tiêu đề\n\n1. Khoản đầu\n\na) Điểm một\n\nb) Điểm hai\n\n"
        "2. Khoản sau\n\nĐiều 6. Kết thúc"
    ).encode("utf-8-sig")
    path = local.root / "Luật.MD"
    path.write_bytes(raw)
    (local.root / "Luật.txt").write_bytes(raw)
    ref, = local.search("LUẬT", {"language": "vi"})
    doc = local.fetch(ref)
    assert doc.content_hash == sha256(raw).hexdigest()
    assert doc.language == "vi" and doc.effective_from is None and doc.status == "UNVERIFIED"
    assert doc.retrieved.utcoffset().total_seconds() == 0
    assert local.locator_exists(doc, "Điều 5 khoản 1 điểm a")
    assert excerpt(doc, "Điều 5 khoản 1 điểm a") == excerpt(doc, "paragraph:3") == "a) Điểm một"
    assert excerpt(doc, "Điều 5 khoản 1").endswith("b) Điểm hai")
    assert excerpt(doc, "Điều 5").endswith("2. Khoản sau")
    for key in ("Điều 50", "Điều 5 khoản 2 điểm a", "Điều 6 khoản 1", "", "paragraph:7"):
        assert not local.locator_exists(doc, key)

    (local.root / "copy.md").write_bytes(raw)
    copy = local.fetch(local.search("copy", {})[0])
    assert copy.content_hash == doc.content_hash and copy.ref != doc.ref
    assert len([p for p in local.cache.root.iterdir() if p.is_file()]) == 1
    path.write_text("Điều 1. Bản mới", encoding="utf-8")
    updated = local.fetch(ref)
    assert doc.content_hash != updated.content_hash
    assert (local.cache.root / doc.content_hash).read_bytes() == raw
    assert not local.locator_exists(updated, "Điều 5")


def test_docx_runs_tables_and_repeated_heading(local: LocalFilesConnector) -> None:
    xml = """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>Đi</w:t><w:t>ều 1. Test</w:t></w:r></w:p>
        <w:p/>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Ô</w:t><w:tab/><w:t>2</w:t></w:r></w:p>
        </w:tc></w:tr></w:tbl>
        <w:p><w:r><w:t>Điều 1. Lặp</w:t></w:r></w:p>
      </w:body></w:document>"""
    with ZipFile(local.root / "example.docx", "w") as z:
        z.writestr("word/document.xml", xml)
    doc = local.fetch(local.search("example", {})[0])
    assert excerpt(doc, "paragraph:1") == "Điều 1. Test"
    assert excerpt(doc, "paragraph:3") == "Ô\t2"
    assert not local.locator_exists(doc, "paragraph:2")
    assert not local.locator_exists(doc, "Điều 1")


def test_only_unambiguous_legal_headings_are_citable(local: LocalFilesConnector) -> None:
    (local.root / "annex.md").write_text(
        "1. Mục lục\nĐiều 7 của văn bản khác được viện dẫn.\n"
        "Điều 1. Phạm vi\n1. Khoản đầu\na) Nội dung\nĐiều 1. Phụ lục\n"
        "Điều 2. Khác\n1. A\nđ) Ví dụ\n1. B\n2. C",
        encoding="utf-8",
    )
    doc = local.fetch(local.search("", {})[0])
    for key in ("Điều 7", "Điều 1", "Điều 1 khoản 1", "Điều 1 khoản 1 điểm a",
                "Điều 2 khoản 1", "Điều 2 khoản 1 điểm đ"):
        assert not local.locator_exists(doc, key)
    assert excerpt(doc, "Điều 2 khoản 2") == "2. C"


def test_pdf_preserves_original_page_numbers(local: LocalFilesConnector) -> None:
    pdf = PdfWriter()
    pdf.add_blank_page(200, 300)
    page = pdf.add_blank_page(200, 300)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})
    })
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 12 Tf 10 80 Td (Page two) Tj ET")
    page.replace_contents(stream)
    pdf.write(local.root / "sample.pdf")
    doc = local.fetch(local.search(".pdf", {})[0])
    assert excerpt(doc, "page:2") == "Page two"
    assert not local.locator_exists(doc, "page:1")
    assert not local.locator_exists(doc, "page:3")


def test_local_rejects_outside_or_invalid_files(local: LocalFilesConnector) -> None:
    (local.root.parent / "private.md").write_bytes(b"private")
    (local.root / "empty.md").write_bytes(b"  \n")
    for path in ("../private.md", str(local.root.parent / "private.md"), "empty.md", "bad.exe"):
        with pytest.raises(ValueError):
            local.fetch(SourceRef(connector=local.name, external_id=path, title="test"))
    assert not list(local.cache.root.rglob("*.json"))


@pytest.mark.parametrize("language", ["eng", "fra"])
def test_celex_to_point_and_cache(cache: SourceCache, language: str) -> None:
    body = XHTML if language == "eng" else XHTML.replace('"en"', '"fr"').replace("(a)", "a)")
    calls = []

    def serve(request: httpx.Request) -> httpx.Response:
        assert request.url.scheme == "https"
        calls.append(request.url)
        if len(calls) == 1:
            assert '"32016R0679"^^xsd:string' in request.url.params["query"]
            assert request.url.params["format"] == request.headers["Accept"]
            return httpx.Response(200, json=LOOKUP)
        assert request.headers["Accept-Language"] == language
        assert request.headers["Accept"] == "application/xhtml+xml"
        if len(calls) == 2:
            return httpx.Response(303, headers={"Location": WORK + ".opaque/DOC_1"})
        assert request.url.path.endswith(".opaque/DOC_1")
        return httpx.Response(200, text=body, headers={"Content-Type": "application/xhtml+xml;charset=UTF-8"})

    with httpx.Client(transport=httpx.MockTransport(serve), follow_redirects=True) as client:
        connector = EurLexConnector(cache, CONFIG, client=client)
        ref, = connector.search("32016R0679", {"language": language})
        doc = connector.fetch(ref)
        assert doc.language == language and doc.status == "UNVERIFIED"
        assert "Recital" in doc.text and "Outside the body" not in doc.text
        assert connector.locator_exists(doc, "art_5") and connector.locator_exists(doc, "005.001")
        assert excerpt(doc, "Article 5(1)(a)") == "First point"
        assert "Other" not in excerpt(doc, "Article 5(1)")
        assert "Article 6" not in excerpt(doc, "Article 5")
        for key in ("Article 5(2)(a)", "Article 5(1)(c)", "005.003", "art_100"):
            assert not connector.locator_exists(doc, key)
        assert connector.fetch(ref) == doc and len(calls) == 3
        blob = cache.root / doc.content_hash
        assert blob.read_bytes() == body.encode()
        blob.write_bytes(b"changed")
        with pytest.raises(ValueError, match="cached source"):
            connector.fetch(ref)


def test_cellar_backoff_and_empty_results(cache: SourceCache, monkeypatch: pytest.MonkeyPatch) -> None:
    delays = []
    monkeypatch.setattr("agentforge.connectors.eurlex.time.sleep", delays.append)
    responses = iter([
        httpx.Response(429, headers={"Retry-After": "3"}), httpx.Response(503),
        httpx.Response(200, json={"results": {"bindings": []}}),
        httpx.Response(429, headers={"Retry-After": "60"}),
    ])
    with httpx.Client(transport=httpx.MockTransport(lambda _: next(responses))) as client:
        connector = EurLexConnector(cache, CONFIG, client=client)
        with pytest.raises(ValueError):
            connector.search('32016R0679" }', {})
        with pytest.raises(ValueError):
            connector.search("32016R0679", {"language": "vie"})
        assert connector.search("32016R0679", {}) == []
        assert delays == [3, 2]
        with pytest.raises(httpx.HTTPStatusError):
            connector.search("32016R0679", {})


def xhtml_response(body: str) -> httpx.Response:
    return httpx.Response(200, text=body, headers={"Content-Type": "application/xhtml+xml"})


@pytest.mark.parametrize("response", [
    httpx.Response(303, headers={"Location": "https://example.org/resource/cellar/x"}),
    httpx.Response(303, headers={"Location": "file:///sample.xhtml"}),
    httpx.Response(202, headers={"Content-Type": "application/xhtml+xml"}),
    httpx.Response(200, text=XHTML, headers={"Content-Type": "text/html"}),
    xhtml_response(XHTML.replace('"en"', '"fr"')),
    xhtml_response(XHTML.replace("art_6", "art_5")),
    xhtml_response(XHTML.replace("art_", "other_")),
    xhtml_response("<html/>"),
    xhtml_response('<!DOCTYPE x [<!ENTITY y "z">]><x/>'),
])
def test_invalid_cellar_response_is_never_cached(cache: SourceCache, response: httpx.Response) -> None:
    responses = iter([httpx.Response(200, json=LOOKUP), response])
    with httpx.Client(transport=httpx.MockTransport(lambda _: next(responses))) as client:
        connector = EurLexConnector(cache, CONFIG, client=client)
        ref, = connector.search("32016R0679", {})
        with pytest.raises((ValueError, EntitiesForbidden)):
            connector.fetch(ref)
        assert not list(cache.root.rglob("*.json"))
