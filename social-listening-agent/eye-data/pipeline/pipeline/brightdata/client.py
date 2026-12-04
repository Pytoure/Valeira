"""Low-level async HTTP client for Bright Data APIs with retry."""

import asyncio
import json
import random
from typing import Any

import httpx

from pipeline.config import settings

_TIMEOUT_S = 30


async def _request_text(
    url: str,
    data_format: str | None = None,
    zone_override: str | None = None,
    *,
    max_attempts: int = 3,
    timeout_s: float = _TIMEOUT_S,
) -> str:
    """POST to Bright Data /request endpoint, return raw text."""
    if not settings.brightdata_api_token:
        raise RuntimeError("BRIGHTDATA_API_TOKEN not configured")

    zone = zone_override or settings.brightdata_unlocker_zone
    payload: dict[str, Any] = {"url": url, "zone": zone, "format": "raw"}
    if data_format:
        payload["data_format"] = data_format

    for attempt in range(1, max_attempts + 1):
        try:
            async with httpx.AsyncClient(timeout=timeout_s, verify=False) as client:
                resp = await client.post(
                    "https://api.brightdata.com/request",
                    headers={
                        "content-type": "application/json",
                        "authorization": f"Bearer {settings.brightdata_api_token}",
                        "user-agent": "eye-data/request",
                    },
                    json=payload,
                )
            if resp.status_code == 200:
                return resp.text

            retryable = resp.status_code in (429, 408) or 500 <= resp.status_code < 600
            if retryable and attempt < max_attempts:
                await asyncio.sleep(0.32 * attempt**2 + random.random() * 0.26)
                continue

            raise RuntimeError(
                f"Bright Data request failed ({resp.status_code}) zone={zone}: {resp.text[:500]}"
            )
        except (httpx.TimeoutException, httpx.ConnectError) as e:
            if attempt < max_attempts:
                await asyncio.sleep(0.25 * attempt + random.random() * 0.22)
                continue
            raise RuntimeError(f"Bright Data request failed after {max_attempts} attempts: {e}") from e

    raise RuntimeError("Bright Data request failed (unknown)")


async def api_json(
    endpoint: str,
    *,
    method: str = "GET",
    body: Any = None,
    max_attempts: int = 3,
) -> Any:
    """Generic Bright Data API call, returns parsed JSON."""
    if not settings.brightdata_api_token:
        raise RuntimeError("BRIGHTDATA_API_TOKEN not configured")

    headers: dict[str, str] = {
        "authorization": f"Bearer {settings.brightdata_api_token}",
        "user-agent": "eye-data/request",
    }
    if body is not None:
        headers["content-type"] = "application/json"

    for attempt in range(1, max_attempts + 1):
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT_S, verify=False) as client:
                resp = await client.request(
                    method,
                    endpoint,
                    headers=headers,
                    json=body if body is not None else httpx.USE_CLIENT_DEFAULT,
                    content=None if body is not None else httpx.USE_CLIENT_DEFAULT,
                )
            if not resp.is_success:
                retryable = resp.status_code in (429, 408) or 500 <= resp.status_code < 600
                if retryable and attempt < max_attempts:
                    await asyncio.sleep(0.3 * attempt**2 + random.random() * 0.22)
                    continue
                raise RuntimeError(f"Bright Data API failed ({resp.status_code}) {endpoint}: {resp.text[:500]}")

            return resp.json()
        except (httpx.TimeoutException, httpx.ConnectError) as e:
            if attempt < max_attempts:
                await asyncio.sleep(0.26 * attempt + random.random() * 0.22)
                continue
            raise RuntimeError(f"Bright Data API failed after {max_attempts} attempts: {e}") from e

    raise RuntimeError("Bright Data API failed (unknown)")


async def request_markdown(url: str) -> str:
    """Scrape a URL and return markdown content via Web Unlocker."""
    return await _request_text(url, data_format="markdown")


async def request_ndjson(endpoint: str) -> list[dict]:
    """GET an NDJSON endpoint and parse line by line."""
    if not settings.brightdata_api_token:
        raise RuntimeError("BRIGHTDATA_API_TOKEN not configured")

    async with httpx.AsyncClient(timeout=_TIMEOUT_S, verify=False) as client:
        resp = await client.get(
            endpoint,
            headers={
                "authorization": f"Bearer {settings.brightdata_api_token}",
                "user-agent": "eye-data/request",
            },
        )
    if not resp.is_success:
        raise RuntimeError(f"Bright Data NDJSON failed ({resp.status_code}): {resp.text[:500]}")

    results: list[dict] = []
    for line in resp.text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            parsed = json.loads(line)
            if isinstance(parsed, dict):
                results.append(parsed)
        except json.JSONDecodeError:
            pass
    return results
