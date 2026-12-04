"""Collect node — build CollectedPost objects from SERP results."""

import hashlib
import re
import time
from dataclasses import asdict

from pipeline.graph.state import PipelineState
from pipeline.graph.types import CollectedPost
from pipeline.utils import platform_from_url as _platform_from_url, truncate as _truncate


def _infer_author(url: str, platform: str) -> str | None:
    lower = url.lower()
    if platform == "reddit":
        m = re.search(r"/r/([^/]+)", lower)
        return f"r/{m.group(1)}" if m else None
    if platform == "x":
        m = re.search(r"x\.com/([^/]+)", lower)
        if m and m.group(1) != "i":
            return f"@{m.group(1)}"
    if platform == "linkedin":
        m = re.search(r"linkedin\.com/in/([^/?#]+)", lower)
        if m:
            return m.group(1).replace("-", " ").replace("_", " ")
    return None


def _sanitize_excerpt(text: str) -> str:
    """Strip common nav/boilerplate noise from excerpts."""
    s = (text or "").strip()
    # Remove lines that look like navigation
    lines = [l for l in s.splitlines() if len(l.strip()) > 15 or not re.match(r"^[\s|·•►▸→\-]+$", l)]
    return "\n".join(lines).strip()


def _stable_id(url: str) -> str:
    return hashlib.md5(url.encode()).hexdigest()[:10]


async def collect_node(state: PipelineState) -> dict:
    serp_results = state.get("serp_results", [])
    now_ms = int(time.time() * 1000)
    events: list[dict] = []

    # Dedupe by URL
    seen: set[str] = set()
    unique: list[dict] = []
    for r in serp_results:
        url = r.get("url", "")
        if not url or url in seen:
            continue
        seen.add(url)
        unique.append(r)

    # Build CollectedPost objects
    posts: list[dict] = []
    for idx, r in enumerate(unique):
        url = r["url"]
        platform = _platform_from_url(url)
        author = _infer_author(url, platform)
        title = _truncate(r.get("title") or url, 180)
        raw_excerpt = r.get("snippet") or r.get("title") or ""
        excerpt = _truncate(_sanitize_excerpt(raw_excerpt), 480)

        post = CollectedPost(
            post_id=f"post_{idx + 1}",
            evidence_id=f"ev_{_stable_id(url)}",
            platform=platform,
            author=author,
            url=url,
            title=title,
            excerpt=excerpt,
            timestamp=r.get("published_at") or now_ms,
            observed_at=now_ms,
            query_keyword=r.get("query_keyword"),
            query_keywords=r.get("query_keywords", []),
            source=platform,
        )
        posts.append(asdict(post))

    # Platform counts
    platform_counts: dict[str, int] = {}
    for p in posts:
        plat = p["platform"]
        platform_counts[plat] = platform_counts.get(plat, 0) + 1

    events.append({"type": "collect.done", "payload": {
        "total": len(posts),
        "from_serp": len(serp_results),
        "deduped": len(serp_results) - len(unique),
        "by_platform": platform_counts,
    }})

    return {
        "step": "collect",
        "progress": 0.40,
        "posts": posts,
        "events": events,
    }
