"""SERP search via Bright Data."""

import re
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlencode, urlparse, parse_qs

from pipeline.brightdata.client import _request_text
from pipeline.config import settings


@dataclass
class SerpResult:
    title: str
    url: str
    snippet: str | None = None
    published_at: int | None = None
    query_keyword: str | None = None
    query_keywords: list[str] = field(default_factory=list)


def _normalize_serp_url(url: str) -> str:
    """Strip tracking params and unwrap Google redirect URLs."""
    try:
        parsed = urlparse(url)

        # Unwrap Google redirect
        if "google." in parsed.hostname and parsed.path == "/url":
            qs = parse_qs(parsed.query)
            target = (qs.get("url") or qs.get("q") or [""])[0]
            if target.startswith("http"):
                return _normalize_serp_url(target)

        # Strip tracking params
        qs = parse_qs(parsed.query, keep_blank_values=True)
        for key in ("utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"):
            qs.pop(key, None)

        clean_query = urlencode({k: v[0] for k, v in qs.items()}, doseq=False) if qs else ""
        return parsed._replace(fragment="", query=clean_query).geturl()
    except Exception:
        return url


def _parse_serp_markdown(md: str) -> list[SerpResult]:
    """Extract [Title](URL) links from markdown."""
    results: list[SerpResult] = []
    seen: set[str] = set()
    for m in re.finditer(r'\[([^\]]{1,220})\]\((https?://[^)]+)\)', md):
        title = (m.group(1) or "").strip()
        url = _normalize_serp_url((m.group(2) or "").strip())
        if not url or url in seen:
            continue
        seen.add(url)

        tail = md[m.end():m.end() + 240]
        snippet = re.sub(r'^[\s\-–—:]+', '', tail).split('\n')[0].strip() or None

        results.append(SerpResult(title=title, url=url, snippet=snippet))
    return results


def _as_results(items: list[dict]) -> list[SerpResult]:
    """Convert raw JSON result dicts to SerpResult objects."""
    results: list[SerpResult] = []
    seen: set[str] = set()
    for it in items:
        url = _normalize_serp_url(str(it.get("url") or it.get("link") or "").strip())
        if not url or not url.startswith("http") or url in seen:
            continue
        seen.add(url)
        title = str(it.get("title") or "").strip() or url
        snippet = str(it.get("snippet") or it.get("description") or "").strip() or None
        results.append(SerpResult(title=title, url=url, snippet=snippet))
    return results


def _parse_serp_json(raw: Any) -> list[SerpResult]:
    """Parse structured SERP JSON — handles multiple Bright Data formats."""
    if not raw or not isinstance(raw, dict):
        if isinstance(raw, list):
            return _as_results(raw)
        return []

    # Try common keys
    for key in ("organic_results", "organic", "news_results", "top_stories", "stories", "results"):
        val = raw.get(key)
        if isinstance(val, list):
            return _as_results(val)

    # Nested results object
    nested = raw.get("results")
    if isinstance(nested, dict):
        for key in ("organic", "organic_results", "news_results", "top_stories"):
            val = nested.get(key)
            if isinstance(val, list):
                return _as_results(val)

    # Deep walk fallback
    results: list[SerpResult] = []
    seen: set[str] = set()
    stack: list[Any] = [raw]
    steps = 0
    while stack and steps < 1800:
        steps += 1
        cur = stack.pop()
        if isinstance(cur, list):
            stack.extend(cur)
            continue
        if not isinstance(cur, dict):
            continue
        url = cur.get("url") or cur.get("link") or cur.get("href")
        if isinstance(url, str) and url.startswith("http"):
            norm = _normalize_serp_url(url)
            if norm not in seen:
                seen.add(norm)
                title = str(cur.get("title") or cur.get("name") or "").strip()
                snippet = str(cur.get("snippet") or cur.get("description") or "").strip() or None
                results.append(SerpResult(title=title or norm, url=norm, snippet=snippet))
        try:
            stack.extend(cur.values())
        except Exception:
            pass
    return results


async def serp_google(
    query: str,
    *,
    fmt: str = "fast",
    vertical: str = "web",
    recency: str = "",
    num: int = 10,
    start: int = 0,
) -> list[SerpResult]:
    """Run a Google SERP query via Bright Data."""
    q = query.strip()
    if not q:
        return []

    tbm = "&tbm=nws" if vertical == "news" else ""
    tbs = f"&tbs=qdr:{recency}" if recency else ""
    safe_num = max(10, min(100, num))
    start_param = f"&start={start}" if start > 0 else ""
    url = f"https://www.google.com/search?q={urlencode({'': q})[1:]}&hl=en&gl=us&num={safe_num}{start_param}{tbm}{tbs}"

    fmt_map = {
        "fast": "parsed_fast",
        "light_json_google": "parsed_light",
        "full_json_google": "parsed",
    }
    data_format = fmt_map.get(fmt, "markdown")

    # Fast SERP requires brd_json=1 URL param
    if data_format == "parsed_fast":
        url += "&brd_json=1"

    text = await _request_text(url, data_format=data_format, zone_override=settings.brightdata_serp_zone)

    if data_format != "markdown":
        try:
            import json
            parsed = json.loads(text)
            results = _parse_serp_json(parsed)
            if results:
                return results
        except (json.JSONDecodeError, ValueError):
            pass

    return _parse_serp_markdown(text)
