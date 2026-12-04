"""Web Unlocker scraping + Dataset API via Bright Data."""

import asyncio
from dataclasses import dataclass
from urllib.parse import quote

from pipeline.brightdata.client import api_json, request_markdown, request_ndjson


async def scrape_markdown(url: str) -> str:
    """Scrape a URL and return markdown via Web Unlocker."""
    return await request_markdown(url)


@dataclass
class DatasetProgress:
    status: str | None = None
    snapshot_id: str | None = None
    dataset_id: str | None = None
    records: int = 0
    errors: int = 0


async def dataset_trigger(
    dataset_id: str,
    inputs: list[dict],
    *,
    discover_by: str | None = None,
    type: str = "discover_new",
    include_errors: bool = True,
    limit_per_input: int | None = None,
) -> str:
    """Trigger a Bright Data dataset collection, return snapshot_id."""
    params = [f"dataset_id={quote(dataset_id)}"]
    if include_errors:
        params.append("include_errors=true")
    if type:
        params.append(f"type={quote(type)}")
    if discover_by:
        params.append(f"discover_by={quote(discover_by)}")
    if limit_per_input and limit_per_input > 0:
        params.append(f"limit_per_input={limit_per_input}")

    url = f"https://api.brightdata.com/datasets/v3/trigger?{'&'.join(params)}"
    data = await api_json(url, method="POST", body=inputs, max_attempts=2)

    snapshot_id = str(data.get("snapshot_id", "")).strip()
    if not snapshot_id:
        raise RuntimeError(f"Dataset trigger returned no snapshot_id (dataset={dataset_id})")
    return snapshot_id


async def dataset_progress(snapshot_id: str) -> DatasetProgress:
    """Poll dataset collection progress."""
    safe_id = quote(snapshot_id, safe="")
    data = await api_json(
        f"https://api.brightdata.com/datasets/v3/progress/{safe_id}",
        method="GET",
        max_attempts=2,
    )
    return DatasetProgress(
        status=data.get("status"),
        snapshot_id=data.get("snapshot_id"),
        dataset_id=data.get("dataset_id"),
        records=data.get("records", 0),
        errors=data.get("errors", 0),
    )


async def dataset_fetch_ndjson(snapshot_id: str) -> list[dict]:
    """Fetch completed dataset snapshot as NDJSON."""
    safe_id = quote(snapshot_id, safe="")
    url = f"https://api.brightdata.com/datasets/v3/snapshot/{safe_id}?format=ndjson"
    return await request_ndjson(url)
