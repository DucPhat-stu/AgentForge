"""EUR-Lex via the CELEX lookup and Cellar XHTML flow tested in S0.1."""

import re
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from io import StringIO
from pathlib import Path
from xml.etree.ElementTree import Element

import httpx
import yaml
from defusedxml import ElementTree
from pydantic import AliasPath, BaseModel, Field, HttpUrl

from .base import Connector, Extraction, LocatorMap, SourceCache, SourceDoc, SourceRef

SPARQL_JSON = "application/sparql-results+json"
XHTML = "application/xhtml+xml"
LANGUAGES = {"eng": "en", "fra": "fr"}


class _Settings(BaseModel, extra="forbid"):
    sparql: HttpUrl
    cellar: HttpUrl
    query: str


class _Binding(BaseModel):
    work: str = Field(validation_alias=AliasPath("work", "value"))


class _Results(BaseModel):
    bindings: list[_Binding] = Field(validation_alias=AliasPath("results", "bindings"))


def _labels(body: Element) -> dict[Element, list[str]]:
    """Attach point labels only to the matching row's content cell in its own paragraph."""
    labels: dict[Element, list[str]] = {}
    ids: set[str] = set()

    def identify(node: Element, key: str) -> None:
        identifier = node.attrib["id"]
        if identifier in ids:
            raise ValueError("Ambiguous Cellar article or paragraph ID")
        ids.add(identifier)
        labels[node] = [identifier, key]

    for article in body.iter():
        article_id = article.get("id", "")
        match = re.fullmatch(r"art_([1-9][0-9]*)", article_id)
        if not match:
            continue
        number = int(match[1])
        title = f"Article {number}"
        identify(article, title)
        for para in article:
            para_id = para.get("id", "")
            match = re.fullmatch(rf"{number:03d}\.([0-9]{{3}})", para_id)
            if not match:
                continue
            key = f"{title}({int(match[1])})"
            identify(para, key)
            for row in para.findall("./{*}table/{*}tbody/{*}tr"):
                cells = row.findall("./{*}td")
                if len(cells) != 2:
                    continue
                label = "".join(cells[0].itertext()).strip()
                point = re.fullmatch(r"\(?([a-z])\)", label)
                if point:
                    labels[cells[1]] = [f"{key}({point[1]})"]
    return labels


def _extract(data: bytes, language: str) -> Extraction:
    root = ElementTree.fromstring(data)
    body = root.find("./{*}body")
    if root.tag != "{http://www.w3.org/1999/xhtml}html" or body is None:
        raise ValueError("Expected Cellar XHTML")
    declared = root.get("{http://www.w3.org/XML/1998/namespace}lang") or root.get("lang")
    if declared and declared.split("-")[0].lower() not in (language, LANGUAGES[language]):
        raise ValueError("Cellar returned a different language")
    labels = _labels(body)
    if not labels:
        raise ValueError("No supported article structure in XHTML")

    # Render the entire body once, retaining inline text and block boundaries.
    output = StringIO()
    locators = LocatorMap()

    def render(node: Element) -> None:
        block = node.tag.split("}")[-1] in {"div", "p", "li", "br", "td", "tr", "table"}
        if block:
            output.write("\n")
        start = output.tell()
        output.write(node.text or "")
        for child in node:
            render(child)
            output.write(child.tail or "")
        for key in labels.get(node, []):
            locators.add(key, start, output.tell())
        if block:
            output.write("\n")

    render(body)
    text = output.getvalue()
    return text, locators.resolve(text)


def _retry_delay(header: str | None, attempt: int) -> float:
    if header:
        if header.isdecimal():
            return float(header)
        try:
            resume = parsedate_to_datetime(header)
            return max(0, (resume - datetime.now(timezone.utc)).total_seconds())
        except (ValueError, TypeError):
            pass
    return 2 ** attempt


class EurLexConnector(Connector):
    name = "eurlex"

    def __init__(
        self, cache: SourceCache, config: Path = Path("config"), *, client: httpx.Client | None = None
    ) -> None:
        settings = yaml.safe_load((config / "connectors.yaml").read_text(encoding="utf-8"))
        self.settings = _Settings.model_validate(settings[self.name])
        if self.settings.sparql.scheme != "https" or self.settings.cellar.scheme != "https":
            raise ValueError("EUR-Lex requires HTTPS")
        self.cache = cache
        self.client = client

    def _cellar_url(self, value: str) -> str:
        # S0.1 observed both HTTP work URIs and HTTP Location headers.
        url = httpx.URL(value)
        if url.scheme not in ("http", "https") or url.userinfo or url.port is not None:
            raise ValueError("Invalid Cellar URI")
        url = url.copy_with(scheme="https")
        if not str(url).startswith(str(self.settings.cellar)):
            raise ValueError("Unexpected Cellar host or path")
        return str(url)

    def _get(
        self, url: str, headers: dict[str, str], params: dict[str, str] | None = None
    ) -> httpx.Response:
        get = self.client.get if self.client else httpx.get
        for attempt in range(3):
            response = get(url, headers=headers, params=params, timeout=20, follow_redirects=False)
            if response.status_code not in (429, 503) or attempt == 2:
                break
            delay = _retry_delay(response.headers.get("Retry-After"), attempt)
            if delay > 30:
                break  # Fail instead of retrying before the advertised time.
            time.sleep(delay)
        if response.status_code != 303:
            response.raise_for_status()
        return response

    def search(self, query: str, filters: dict) -> list[SourceRef]:
        celex = query.strip().upper()
        language = filters.get("language", "eng")
        if language not in LANGUAGES or not re.fullmatch(r"[0-9]{5}[A-Z]{1,2}[0-9]{4}", celex):
            raise ValueError("Expected a CELEX identifier and language eng or fra")
        response = self._get(
            str(self.settings.sparql), {"Accept": SPARQL_JSON},
            {"query": self.settings.query.replace("$celex", celex), "format": SPARQL_JSON},
        )
        if response.status_code != 200:
            raise ValueError("Unexpected SPARQL response")
        results = _Results.model_validate_json(response.content)
        return [
            SourceRef(
                connector=self.name, external_id=celex, title=f"CELEX {celex}",
                url=self._cellar_url(binding.work), language=language,
            )
            for binding in results.bindings
        ]

    def _download(self, url: str, language: str) -> bytes:
        headers = {"Accept": XHTML, "Accept-Language": language}
        response = self._get(url, headers)
        if response.status_code == 303:
            target = self._cellar_url(response.headers.get("Location", ""))
            response = self._get(target, headers)
        mime = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
        if response.status_code != 200 or mime != XHTML:
            raise ValueError("Expected HTTP 200 and Cellar XHTML")
        return response.content

    def fetch(self, ref: SourceRef) -> SourceDoc:
        language = ref.language
        if ref.connector != self.name or language not in LANGUAGES or not ref.url:
            raise ValueError("Invalid EUR-Lex reference")
        url = self._cellar_url(ref.url)
        return self.cache.fetch(
            ref, lambda: self._download(url, language), lambda data: _extract(data, language)
        )
