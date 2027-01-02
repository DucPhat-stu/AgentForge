"""Verify individual claims before rendering any research output (§6)."""

import logging
from collections import Counter
from html import escape
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal, Mapping, Sequence, get_args
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile

import httpx
from pydantic import BaseModel, Field
from pypdf.errors import PyPdfError

from ..connectors.base import Connector, SourceDoc, SourceRef
from ..storage import Effort
from .quote_match import quote_match
from .support_check import SupportProvider, sample_indices, support_check

logger = logging.getLogger(__name__)
DISCLAIMER = "Hỗ trợ nghiên cứu, không phải tư vấn pháp lý."
Label = Literal["VERIFIED_QUOTE", "VERIFIED_SOURCE", "UNVERIFIED", "UNSUPPORTED", "FABRICATED"]
Lookup = SourceDoc | Literal["missing", "unavailable"]


class Claim(BaseModel, frozen=True, extra="forbid"):
    """The writer names a source in the retriever's registry and cannot supply a verdict."""

    kind: Literal["QUOTE", "PARAPHRASE", "ANALYSIS"]
    text: str = Field(pattern=r"\S", repr=False)
    source_id: str | None = Field(default=None, min_length=1)
    locator: str | None = None


class Verdict(BaseModel, frozen=True):
    claim: Claim
    label: Label
    note: str
    violations: tuple[str, ...] = ()


def _retrieve(connector: Connector, ref: SourceRef) -> Lookup:
    """Distinguish a negative lookup from a failed one. Never follow a writer-supplied URL."""
    try:
        filters = {"language": ref.language} if ref.language else {}
        if connector.name != ref.connector or ref not in connector.search(ref.external_id, filters):
            return "missing"
        doc = connector.fetch(ref)
    except FileNotFoundError:
        return "missing"
    except httpx.HTTPStatusError as error:
        return "missing" if error.response.status_code in (404, 410) else "unavailable"
    except (httpx.RequestError, OSError, ValueError, ParseError, BadZipFile, PyPdfError):
        return "unavailable"
    return doc if doc.ref == ref else "missing"


def _fabricated(claim: Claim, note: str, *rules: str) -> Verdict:
    return Verdict(claim=claim, label="FABRICATED", note=note, violations=("G-01", *rules))


def _check_evidence(
    claim: Claim,
    sources: Mapping[str, SourceRef],
    connectors: Mapping[str, Connector],
    cache: dict[SourceRef, Lookup],
) -> Verdict | str:
    """Only a checked passage can proceed to the optional semantic check."""
    if claim.kind == "ANALYSIS" and not claim.source_id and not claim.locator:
        return Verdict(claim=claim, label="UNVERIFIED", note="Phân tích của agent, chưa có nguồn.")
    ref = sources.get(claim.source_id) if claim.source_id else None
    if ref is None:
        return _fabricated(claim, "Không tìm thấy nguồn trong danh sách truy xuất.", "G-02")
    connector = connectors.get(ref.connector)
    if connector is None:
        return Verdict(claim=claim, label="UNVERIFIED", note="Connector chưa khả dụng.")
    if ref not in cache:
        cache[ref] = _retrieve(connector, ref)
    doc = cache[ref]
    if doc == "missing":
        return _fabricated(claim, "Không tìm thấy đúng nguồn qua connector.", "G-02")
    if not isinstance(doc, SourceDoc):
        return Verdict(claim=claim, label="UNVERIFIED", note="Không truy xuất được nguồn.")

    locator = claim.locator
    if not locator or not connector.locator_exists(doc, locator) or locator not in doc.locators:
        return _fabricated(claim, "Không tìm thấy vị trí trích dẫn.", "L-01")
    start, end = doc.locators[locator]
    passage = doc.text[start:end]
    if claim.kind == "QUOTE":
        match = quote_match(claim.text, passage)
        if not match.passed:
            return _fabricated(claim, match.note)
        return Verdict(claim=claim, label="VERIFIED_QUOTE", note=match.note)
    return passage


def _semantic_verdict(claim: Claim, passage: str, provider: SupportProvider | None) -> Verdict:
    if provider is None:
        return Verdict(claim=claim, label="UNVERIFIED", note="Chưa kiểm tra hỗ trợ tầng 3.")
    result = support_check(provider, claim.text, passage)
    if result == "UNSUPPORTED":
        return Verdict(claim=claim, label="UNSUPPORTED", note="Model đánh giá nguồn không ủng hộ.")
    if result == "SUPPORTED" and claim.kind == "PARAPHRASE":
        return Verdict(claim=claim, label="VERIFIED_SOURCE", note="Model đánh giá có hỗ trợ.")
    note = ("Phân tích của agent, model đánh giá có hỗ trợ." if result == "SUPPORTED"
            else "Tầng 3 chưa đủ căn cứ kết luận.")
    return Verdict(claim=claim, label="UNVERIFIED", note=note)


def verify(
    claims: Sequence[Claim],
    sources: Mapping[str, SourceRef],
    connectors: Mapping[str, Connector],
    *,
    effort: Effort,
    provider: SupportProvider | None = None,
    config: Path = Path("config"),
) -> list[Verdict]:
    """Use a single retrieved version per reference for the entire batch."""
    cache: dict[SourceRef, Lookup] = {}
    checks = [_check_evidence(claim, sources, connectors, cache) for claim in claims]
    eligible = [i for i, result in enumerate(checks) if isinstance(result, str)]
    selected = sample_indices(eligible, effort, config)
    verdicts = []
    for i, check in enumerate(checks):
        if isinstance(check, Verdict):
            verdict = check
        else:
            verdict = _semantic_verdict(claims[i], check, provider if i in selected else None)
        if verdict.label == "FABRICATED":
            logger.warning("FABRICATED claim #%d excluded (%s)", i + 1, ", ".join(verdict.violations))
        verdicts.append(verdict)
    return verdicts


def _inline(value: str) -> str:
    """Keep untrusted text in a single Markdown table cell or list item."""
    text = escape(" ".join(value.split()), quote=False)
    return text.translate({ord(ch): f"&#{ord(ch)};" for ch in "\\|[]*~\x60"})


def _render(verdicts: Sequence[Verdict], sources: Mapping[str, SourceRef]) -> tuple[str, str]:
    report = [
        "# Kiểm duyệt trích dẫn", "", DISCLAIMER, "",
        "| Nhận định | Nhãn | Nguồn | Locator | Ghi chú | Rule vi phạm (ID) |",
        "|---|---|---|---|---|---|",
    ]
    final = ["# Kết quả nghiên cứu", "", DISCLAIMER, ""]
    excluded: set[str] = set()
    retained: set[str] = set()
    counts = Counter(v.label for v in verdicts)
    for verdict in verdicts:
        claim = verdict.claim
        ref = sources.get(claim.source_id) if claim.source_id else None
        source = claim.source_id or "—"
        if ref:
            source = f"{ref.title} ({ref.external_id})"
            if ref.language:
                source += f" · {ref.language}"
        source = _inline(source)
        locator = _inline(claim.locator or "—")
        content = f"{claim.kind} · {_inline(claim.text)}"
        rules = ", ".join(verdict.violations) or "—"
        report.append(
            f"| {content} | {verdict.label} | {source} | {locator} | {verdict.note} | {rules} |"
        )
        if verdict.label == "FABRICATED":
            if claim.source_id:
                excluded.add(claim.source_id)
            continue
        if claim.source_id:
            retained.add(claim.source_id)
        warning = "Cảnh báo · " if verdict.label in ("UNVERIFIED", "UNSUPPORTED") else ""
        final.append(f"- **{warning}{verdict.label}** · {content} · {source} · {locator} · {verdict.note}")

    report.extend(["", "## Tổng hợp", ""])
    report.extend(f"- {label} · {counts[label]}" for label in get_args(Label))
    report.append(f"- Số nguồn bị loại · {len(excluded - retained)}")
    return "\n".join(report) + "\n", "\n".join(final) + "\n"


def _publish(path: Path, text: str) -> None:
    temp = NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with temp:
            temp.write(text.encode("utf-8"))
        Path(temp.name).replace(path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def verify_and_write(
    workspace: Path,
    claims: Sequence[Claim],
    sources: Mapping[str, SourceRef],
    connectors: Mapping[str, Connector],
    *,
    effort: Effort,
    provider: SupportProvider | None = None,
    config: Path = Path("config"),
) -> list[Verdict]:
    """Always verify the structured claims. Never copy the writer's draft into final.md."""
    verdicts = verify(claims, sources, connectors, effort=effort, provider=provider, config=config)
    report, final = _render(verdicts, sources)
    workspace.mkdir(parents=True, exist_ok=True)
    _publish(workspace / "verification.md", report)
    _publish(workspace / "final.md", final)
    return verdicts
