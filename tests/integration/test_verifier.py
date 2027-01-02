"""Sprint 4 acceptance with planted citations, a real local connector and no model traffic."""

import json
import unicodedata
from pathlib import Path

import httpx
import pytest
from pydantic import ValidationError

from agentforge.connectors.base import SourceCache, SourceDoc, SourceRef
from agentforge.connectors.local_files import LocalFilesConnector
from agentforge.pipeline.engine import MockProvider
from agentforge.verify.quote_match import normalize, quote_match
from agentforge.verify.report import Claim, verify, verify_and_write
from agentforge.verify.support_check import OllamaProvider, support_check

CONFIG = Path(__file__).resolve().parents[2] / "config"
TEXT = "Bên A phải nộp hồ sơ trong 15 ngày kể từ ngày nhận thông báo."
NEGATED = TEXT.replace("phải", "không phải")
ELSEWHERE = "Bên B chịu chi phí giao nhận."
LOCATION = "Điều 5 khoản 1"
DISCLAIMER = "Hỗ trợ nghiên cứu, không phải tư vấn pháp lý."


class MockSupport(MockProvider):
    def __init__(self, answer: str = "SUPPORTED") -> None:
        self.answer = answer
        self.calls = 0

    def generate(self, prompt: str) -> str:
        self.calls += 1
        assert ELSEWHERE not in prompt and TEXT in prompt
        return self.answer


@pytest.fixture
def local(tmp_path: Path) -> LocalFilesConnector:
    root = tmp_path / "inputs"
    root.mkdir()
    (root / "rules.md").write_text(
        f"Điều 5. Hồ sơ\n1. {TEXT}\n2. {NEGATED}\n\nĐiều 6. Phí\n1. {ELSEWHERE}",
        encoding="utf-8",
    )
    return LocalFilesConnector(root, SourceCache(tmp_path / "vault"))


@pytest.fixture
def sources(local: LocalFilesConnector) -> dict[str, SourceRef]:
    ref, = local.search("rules.md", {"language": "vi"})
    return {"real": ref, "missing": ref.model_copy(update={"external_id": "absent.md"})}


def quote(text: str, source_id: str = "real", locator: str = LOCATION) -> Claim:
    return Claim(kind="QUOTE", text=text, source_id=source_id, locator=locator)


def test_normalization_and_fuzzy_note() -> None:
    assert normalize("“Hồ”\n  — ‘SƠ’") == '"hồ" - \'sơ\''
    assert normalize("ma") != normalize("má")
    assert quote_match("“đợt một” — ngày 5", '"đợt một" - ngày 5').passed
    assert quote_match(TEXT.upper().replace(" ", "  "), TEXT).passed
    assert quote_match(unicodedata.normalize("NFD", TEXT.upper()), TEXT).passed
    assert quote_match("phải nộp hồ sơ", TEXT).score == 100
    near = quote_match(TEXT.replace("hồ", "hô"), TEXT)
    assert near.passed and 95 <= near.score < 100 and near.note == "khớp gần đúng"
    cutoff = quote_match("abcdefghijklmnopqrst", "abcdefgXijklmnopqrst")
    assert cutoff.score == 95 and cutoff.passed
    assert not quote_match(TEXT.replace("phải nộp hồ sơ", "được phép rút đơn"), TEXT).passed
    assert not quote_match("  ", TEXT).passed
    assert not quote_match(TEXT, "").passed


@pytest.mark.parametrize(("candidate", "source"), [
    (TEXT.replace("15", "16"), TEXT),
    (NEGATED, TEXT),
    (TEXT, NEGATED),
    ("phải nộp hồ sơ", NEGATED),
    ("5 ngày", TEXT),
    ("15", "150"),
    ("15", "15,5"),
    (TEXT + " Cả hai được miễn trách nhiệm.", TEXT),
    (TEXT + "x", "1. " + TEXT + " Một ghi chú."),
    (TEXT + " Sai.", "1. " + TEXT + " Hai ngày sau."),
    (TEXT + " A", "1. " + TEXT + " Không phải ai cũng biết."),
])
def test_high_score_is_not_enough(candidate: str, source: str) -> None:
    match = quote_match(candidate, source)
    assert match.score >= 95 and not match.passed


def test_safe_later_occurrence_is_usable() -> None:
    assert quote_match("phải nộp hồ sơ", NEGATED + " " + TEXT).passed


@pytest.mark.parametrize("effort", ["low", "medium", "high"])
def test_planted_fabrications_never_reach_final(
    local: LocalFilesConnector, sources: dict[str, SourceRef], tmp_path: Path,
    caplog: pytest.LogCaptureFixture, effort: str,
) -> None:
    planted = [
        quote("Nguồn chưa từng được đăng ký.", "unknown"),
        quote("Tệp này không tồn tại.", "missing"),
        quote("Được phép hủy hồ sơ."),
        quote("Điều này không có thật.", locator="Điều 99"),
        quote(ELSEWHERE),  # Real sentence under a different article.
        quote(TEXT.replace("15", "16")),
        quote(NEGATED),
        quote("phải nộp hồ sơ", locator="Điều 5 khoản 2"),
        quote(TEXT + " Không cần bản chính."),
        Claim(kind="PARAPHRASE", text="Gán nhầm điều.", source_id="real", locator="Điều 100"),
    ]
    folder = tmp_path / "run"
    folder.mkdir()
    (folder / "draft.md").write_text("Nội dung chưa duyệt", encoding="utf-8")
    provider = MockSupport()
    results = verify_and_write(
        folder, planted, sources, {local.name: local}, effort=effort, provider=provider, config=CONFIG,
    )
    assert len(results) == len(planted)
    assert all(v.label == "FABRICATED" for v in results) and provider.calls == 0
    report = (folder / "verification.md").read_text(encoding="utf-8")
    final = (folder / "final.md").read_text(encoding="utf-8")
    assert all(c.text in report and c.text not in final for c in planted)
    assert all(c.text not in caplog.text for c in planted)
    assert caplog.text.count("FABRICATED") == len(planted)
    assert "L-01" in report and "G-01" in report and "FABRICATED · 10" in report
    assert "Nội dung chưa duyệt" not in final and "FABRICATED" not in final
    assert DISCLAIMER in report and DISCLAIMER in final


def test_mixed_batch_and_warnings(
    local: LocalFilesConnector, sources: dict[str, SourceRef], tmp_path: Path,
) -> None:
    paraphrase = Claim(kind="PARAPHRASE", text="Thời hạn khác.", source_id="real", locator=LOCATION)
    claims = [
        quote(TEXT), quote(TEXT.replace("hồ", "hô")), quote("Trích bịa."),
        quote("Bịa tiếp.", "missing"), paraphrase,
        Claim(kind="ANALYSIS", text="Nhận xét | riêng\n- <script>"),
    ]
    results = verify_and_write(
        tmp_path, claims, sources, {local.name: local}, effort="high",
        provider=MockSupport("UNSUPPORTED"), config=CONFIG,
    )
    assert [v.label for v in results] == [
        "VERIFIED_QUOTE", "VERIFIED_QUOTE", "FABRICATED", "FABRICATED", "UNSUPPORTED", "UNVERIFIED",
    ]
    report = (tmp_path / "verification.md").read_text(encoding="utf-8")
    final = (tmp_path / "final.md").read_text(encoding="utf-8")
    assert "Số nguồn bị loại · 1" in report and "VERIFIED_QUOTE · 2" in report
    assert "khớp gần đúng" in final and "rules.md" in final and LOCATION in final
    assert final.count("Cảnh báo") == 2 and "FABRICATED" not in final
    assert "Trích bịa" not in final and "Bịa tiếp" not in final
    assert "&#124;" in report and "<script>" not in final
    assert len([line for line in final.splitlines() if line.startswith("- **")]) == 4


@pytest.mark.parametrize(("effort", "calls"), [("low", 0), ("medium", 3), ("high", 10)])
def test_support_sampling_does_not_disable_source_checks(
    local: LocalFilesConnector, sources: dict[str, SourceRef], effort: str,
    calls: int, monkeypatch: pytest.MonkeyPatch,
) -> None:
    fetch = local.fetch
    reads = []

    def count(ref: SourceRef) -> SourceDoc:
        reads.append(ref)
        return fetch(ref)

    monkeypatch.setattr(local, "fetch", count)
    provider = MockSupport()
    claims = [Claim(kind="PARAPHRASE", text=f"Diễn giải {i}", source_id="real", locator=LOCATION)
              for i in range(10)]
    results = verify(claims, sources, {local.name: local}, effort=effort, provider=provider, config=CONFIG)
    assert reads == [sources["real"]] and provider.calls == calls
    assert sum(v.label == "VERIFIED_SOURCE" for v in results) == calls
    assert sum(v.label == "UNVERIFIED" for v in results) == 10 - calls


@pytest.mark.parametrize(("status", "label"), [(404, "FABRICATED"), (429, "UNVERIFIED")])
def test_missing_vs_unavailable(
    local: LocalFilesConnector, sources: dict[str, SourceRef], status: int, label: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(ref: SourceRef) -> None:
        httpx.Response(status, request=httpx.Request("GET", "https://example.invalid")).raise_for_status()

    monkeypatch.setattr(local, "fetch", fail)
    result, = verify([quote(TEXT)], sources, {local.name: local}, effort="high", config=CONFIG)
    assert result.label == label


@pytest.mark.parametrize(("error", "label"), [
    (FileNotFoundError(), "FABRICATED"), (httpx.ReadTimeout("timeout"), "UNVERIFIED"),
    (ValueError("cache failed integrity check"), "UNVERIFIED"),
])
def test_source_failure_after_search(
    local: LocalFilesConnector, sources: dict[str, SourceRef], monkeypatch: pytest.MonkeyPatch,
    error: Exception, label: str,
) -> None:
    def fail(ref: SourceRef) -> None:
        raise error

    monkeypatch.setattr(local, "fetch", fail)
    result, = verify([quote(TEXT)], sources, {local.name: local}, effort="high", config=CONFIG)
    assert result.label == label


def test_missing_provider_connector_and_model_timeout(
    local: LocalFilesConnector, sources: dict[str, SourceRef], tmp_path: Path,
) -> None:
    class Offline(MockProvider):
        def generate(self, prompt: str) -> str:
            raise TimeoutError()

    claims = [Claim(kind="PARAPHRASE", text="Nhận định", source_id="real", locator=LOCATION)]
    for connectors, provider in [({}, MockSupport()), ({local.name: local}, None),
                                 ({local.name: local}, Offline())]:
        verdict, = verify_and_write(
            tmp_path, claims, sources, connectors, effort="high", provider=provider, config=CONFIG
        )
        assert verdict.label == "UNVERIFIED"
        assert "Cảnh báo" in (tmp_path / "final.md").read_text(encoding="utf-8")


def test_no_final_if_report_cannot_be_published(
    local: LocalFilesConnector, sources: dict[str, SourceRef], tmp_path: Path,
) -> None:
    workspace = tmp_path / "run"
    (workspace / "verification.md").mkdir(parents=True)
    with pytest.raises(OSError):
        verify_and_write(workspace, [quote(TEXT)], sources, {local.name: local},
                         effort="low", config=CONFIG)
    assert not (workspace / "final.md").exists()
    assert not any(p.is_file() for p in workspace.iterdir())


def test_writer_cannot_assign_labels_or_spoof_metadata(
    local: LocalFilesConnector, sources: dict[str, SourceRef],
) -> None:
    with pytest.raises(ValidationError):
        Claim.model_validate({**quote(TEXT).model_dump(), "label": "VERIFIED_QUOTE"})
    sources["real"] = sources["real"].model_copy(update={"title": "Attributed to someone else"})
    result, = verify([quote(TEXT)], sources, {local.name: local}, effort="low", config=CONFIG)
    assert result.label == "FABRICATED"


def test_ollama_protocol_and_uncertain_responses(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError):
        OllamaProvider(endpoint="https://example.invalid/generate", model="mock")
    provider = OllamaProvider(endpoint="http://127.0.0.1:9000/api/generate", model="mock")
    answers = iter([
        {"done": True, "response": "SUPPORTED"},
        {"done": True, "response": "UNSUPPORTED"},
        {"done": True, "response": "SUPPORTED and some text"},
        {"done": False, "response": "SUPPORTED"},
        {"error": "no model"},
    ])

    def post(url: str, **kwargs) -> httpx.Response:
        assert not kwargs["trust_env"] and not kwargs["follow_redirects"]
        body = kwargs["json"]
        assert not body["stream"] and not body["think"] and body["model"] == provider.model
        assert json.loads(body["prompt"].splitlines()[-1]) == {"claim": "A", "passage": "B"}
        return httpx.Response(200, json=next(answers), request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", post)
    for expected in ("SUPPORTED", "UNSUPPORTED", "UNKNOWN", "UNKNOWN", "UNKNOWN"):
        assert support_check(provider, "A", "B") == expected
