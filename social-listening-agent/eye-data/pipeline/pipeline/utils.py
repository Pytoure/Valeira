"""Shared utilities — deduplicated from multiple modules."""

import re
from urllib.parse import urlparse


def truncate(text: str, max_len: int) -> str:
    """Truncate text with ellipsis."""
    s = (text or "").strip()
    if len(s) <= max_len:
        return s
    return s[:max_len - 3].rstrip() + "..."


def platform_from_url(url: str) -> str:
    """Detect social platform from URL."""
    try:
        d = urlparse(url).hostname.lower().replace("www.", "")
    except Exception:
        return "other"
    if "reddit.com" in d:
        return "reddit"
    if "x.com" in d or "twitter.com" in d:
        return "x"
    if "linkedin.com" in d:
        return "linkedin"
    return "other"


def clean_keyword(kw: str) -> str:
    """Strip site: filters from keywords."""
    return re.sub(r"site:\S+", "", kw).strip()
