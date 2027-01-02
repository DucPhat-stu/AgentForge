"""Match a quotation against the cited passage, retaining Vietnamese diacritics."""

import re
import unicodedata

from pydantic import BaseModel
from rapidfuzz import fuzz

_THRESHOLD = 95
_PUNCTUATION = str.maketrans({
    **dict.fromkeys("‘’‚‛′", "'"),
    **dict.fromkeys("“”„‟″«»", '"'),
    **dict.fromkeys("‐‑‒–—―−", "-"),
})
_NEGATION = r"không|chưa|chẳng|chả|cấm|not|never|no|pas|sans"
_PROTECTED = re.compile(rf"\d+(?:[.,/]\d+)*|\b(?:{_NEGATION})\b")
_PRECEDING = re.compile(rf"""\b(?:{_NEGATION}|không được(?: phép)?)\s+["']?$""")


class QuoteMatch(BaseModel, frozen=True):
    passed: bool
    score: float
    note: str


def normalize(text: str) -> str:
    folded = unicodedata.normalize("NFC", text).casefold().translate(_PUNCTUATION)
    return " ".join(folded.split())


def _safe_span(quote: str, source: str, start: int, end: int) -> bool:
    # A substring may begin just after a negation, or cut a number in half.
    while start < end and source[start].isspace():
        start += 1
    while end > start and source[end - 1].isspace():
        end -= 1
    before = source[max(0, start - 32):start]
    if _PRECEDING.search(before):
        return False
    if quote[0].isdigit() and re.search(r"\d[.,/]?$", before):
        return False
    if quote[-1].isdigit() and re.match(r"[.,/]?\d", source[end:end + 2]):
        return False
    passage = source[start:end]
    if quote == passage:
        return True
    if quote.startswith(passage) or quote.endswith(passage):
        return False
    if _PROTECTED.findall(quote) != _PROTECTED.findall(passage):
        return False
    # A long matching prefix must not mask an invented sentence at its end.
    quoted = re.split(r"(?<=[.!?])\s+", quote)
    cited = re.split(r"(?<=[.!?])\s+", passage)
    return len(quoted) <= len(cited) and all(
        len(part.split()) <= len(original.split()) and fuzz.ratio(part, original) >= _THRESHOLD
        for part, original in zip(quoted, cited)
    )


def quote_match(quote: str, source: str) -> QuoteMatch:
    """Apply §6.3. A high partial score alone cannot certify the whole quotation."""
    quote, source = normalize(quote), normalize(source)
    if not quote or not source:
        return QuoteMatch(passed=False, score=0, note="Thiếu nội dung trích dẫn.")

    start = source.find(quote)
    if start >= 0:
        while start >= 0:
            if _safe_span(quote, source, start, start + len(quote)):
                return QuoteMatch(passed=True, score=100, note="Khớp nguyên văn.")
            start = source.find(quote, start + 1)
        return QuoteMatch(passed=False, score=100, note="Trích thiếu phủ định hoặc cắt số.")

    # Same score as partial_ratio, plus the two spans needed to catch clipped text.
    hit = fuzz.partial_ratio_alignment(quote, source)
    if hit.score < _THRESHOLD:
        return QuoteMatch(passed=False, score=hit.score, note="Trích dẫn không khớp.")
    if (hit.src_start != 0 or hit.src_end != len(quote)
            or not _safe_span(quote, source, hit.dest_start, hit.dest_end)):
        return QuoteMatch(passed=False, score=hit.score, note="Sai số, phủ định hoặc thừa nội dung.")
    return QuoteMatch(passed=True, score=hit.score, note="khớp gần đúng")
