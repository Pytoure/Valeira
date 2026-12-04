"""Search node — parallel SERP queries across reddit, x, linkedin + discovery."""

import asyncio
from urllib.parse import urlparse

from pipeline.brightdata.serp import SerpResult, serp_google
from pipeline.graph.state import PipelineState
from pipeline.utils import platform_from_url as _platform_from_url, clean_keyword as _clean_keyword

PLATFORMS = ("reddit", "x", "linkedin")
PER_PLATFORM_TARGET = 30
DISCOVERY_LIMIT = 15


def _domain(url: str) -> str:
    try:
        return urlparse(url).hostname.lower().replace("www.", "")
    except Exception:
        return ""


def _normalize_x_url(url: str) -> str:
    try:
        p = urlparse(url)
        if not any(h in p.hostname.lower() for h in ("x.com", "twitter.com")):
            return url
        segs = [s for s in p.path.split("/") if s]
        if len(segs) >= 3 and segs[1].lower() in ("status", "statuses") and segs[2].isdigit():
            return f"https://x.com/{segs[0]}/status/{segs[2]}"
        if len(segs) >= 3 and segs[0] == "i" and segs[1] == "status" and segs[2].isdigit():
            return f"https://x.com/i/status/{segs[2]}"
    except Exception:
        pass
    return url


def _normalize_linkedin_url(url: str) -> str:
    try:
        p = urlparse(url)
        if "linkedin.com" not in p.hostname.lower():
            return url
        segs = [s for s in p.path.split("/") if s]
        if segs and segs[0].lower() == "posts" and len(segs) >= 2:
            return f"https://www.linkedin.com/posts/{segs[1]}"
        if len(segs) >= 3 and segs[0].lower() == "feed" and segs[1].lower() == "update":
            return f"https://www.linkedin.com/feed/update/{'/'.join(segs[2:])}"
    except Exception:
        pass
    return url


def _normalize_url(url: str, platform: str) -> str:
    if platform == "x":
        return _normalize_x_url(url)
    if platform == "linkedin":
        return _normalize_linkedin_url(url)
    return url



def _anchor(text: str) -> str:
    tokens = text.lower().split()[:2]
    if not tokens:
        return ""
    phrase = " ".join(tokens)
    if " " in phrase:
        return f'("{phrase}" OR "{"".join(tokens)}")'
    return f'"{phrase}"'


def _build_platform_query(keyword: str, platform: str, topic: str) -> str:
    clean = _clean_keyword(keyword)
    anchor = _anchor(topic or clean)
    facet = clean if clean.lower() != topic.lower() else ""
    intent = f" {facet}" if facet else ""

    if platform == "reddit":
        return f"site:reddit.com inurl:/comments/ {anchor}{intent}".strip()
    if platform == "x":
        return f"(site:x.com OR site:twitter.com) {anchor}{intent} inurl:/status/".strip()
    return f"(site:linkedin.com/posts OR site:linkedin.com/feed/update) {anchor}{intent}".strip()


def _build_discovery_query(keyword: str, topic: str) -> str:
    clean = _clean_keyword(keyword)
    anchor = _anchor(topic or clean)
    facet = clean if clean.lower() != topic.lower() else ""
    quality = '("review" OR "feedback" OR "complaint" OR "blog" OR "forum")'
    exclude = "-site:reddit.com -site:x.com -site:twitter.com -site:linkedin.com"
    return f"{anchor} {facet} {quality} {exclude}".strip()



def _dedup(results: list[SerpResult]) -> list[SerpResult]:
    seen: set[str] = set()
    out: list[SerpResult] = []
    for r in results:
        if r.url in seen:
            continue
        seen.add(r.url)
        out.append(r)
    return out


def _score(r: SerpResult) -> float:
    platform = _platform_from_url(r.url)
    text = f"{r.title or ''} {r.snippet or ''}".strip()
    s = 0.0
    if platform != "other":
        s += 4
    if platform == "reddit" and "/comments/" in r.url:
        s += 1.2
    if platform == "x" and "/status/" in r.url:
        s += 1.2
    if platform == "linkedin" and ("/posts/" in r.url or "/feed/update/" in r.url):
        s += 1.2
    if len(text) >= 20:
        s += 0.8
    if len(text) >= 80:
        s += 0.6
    if len(text) <= 8:
        s -= 1.0
    return s


def _pick_diverse(results: list[SerpResult], limit: int) -> list[SerpResult]:
    deduped = _dedup(results)
    ranked = sorted(deduped, key=_score, reverse=True)
    domain_counts: dict[str, int] = {}
    out: list[SerpResult] = []
    for r in ranked:
        d = _domain(r.url)
        count = domain_counts.get(d, 0)
        if count >= 2:
            continue
        out.append(r)
        domain_counts[d] = count + 1
        if len(out) >= limit:
            return out
    # Fill remainder if domain cap limited us
    selected_urls = {r.url for r in out}
    for r in deduped:
        if r.url in selected_urls:
            continue
        out.append(r)
        selected_urls.add(r.url)
        if len(out) >= limit:
            break
    return out



async def search_node(state: PipelineState) -> dict:
    keywords = state.get("keywords", [])
    topic = state["topic"]
    events: list[dict] = []

    if not keywords:
        return {
            "step": "search",
            "progress": 0.25,
            "serp_results": [],
            "events": [{"type": "warn", "payload": {"message": "No keywords — skipping search"}}],
        }

    tasks: list[tuple[str, str, str]] = []  # (query, keyword, platform)
    for kw in keywords:
        for platform in PLATFORMS:
            q = _build_platform_query(kw, platform, topic)
            tasks.append((q, kw, platform))
    for kw in keywords[:3]:
        q = _build_discovery_query(kw, topic)
        tasks.append((q, kw, "discovery"))

    events.append({"type": "search.start", "payload": {
        "keywords": keywords,
        "queries": len(tasks),
    }})

    sem = asyncio.Semaphore(10)
    all_results: list[SerpResult] = []

    async def _run_query(query: str, keyword: str):
        async with sem:
            try:
                results = await serp_google(query, num=20, fmt="fast")
                for r in results:
                    r.url = _normalize_url(r.url, _platform_from_url(r.url))
                    r.query_keyword = keyword
                    r.query_keywords = [keyword]
                return results
            except Exception:
                return []

    coros = [_run_query(q, kw) for q, kw, _ in tasks]
    batch_results = await asyncio.gather(*coros)

    for results in batch_results:
        all_results.extend(results)

    # Dedupe and pick diverse results
    picked = _pick_diverse(all_results, PER_PLATFORM_TARGET * len(PLATFORMS) + DISCOVERY_LIMIT)

    # Serialize to dicts for state
    serp_dicts = [
        {
            "title": r.title,
            "url": r.url,
            "snippet": r.snippet,
            "published_at": r.published_at,
            "query_keyword": r.query_keyword,
            "query_keywords": r.query_keywords,
        }
        for r in picked
    ]

    # Platform breakdown for events
    platform_counts: dict[str, int] = {}
    for r in picked:
        p = _platform_from_url(r.url)
        platform_counts[p] = platform_counts.get(p, 0) + 1

    events.append({"type": "search.done", "payload": {
        "total": len(picked),
        "raw": len(all_results),
        "by_platform": platform_counts,
    }})

    return {
        "step": "search",
        "progress": 0.25,
        "serp_results": serp_dicts,
        "events": events,
    }
