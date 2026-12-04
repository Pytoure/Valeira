"""GET /health — connectivity probes for LLM, Bright Data, and Postgres."""

import time

import asyncpg
import httpx
from fastapi import APIRouter, Query

from pipeline.config import settings
from pipeline.llm.client import chat_text

router = APIRouter()


async def _probe_llm() -> dict:
    if not settings.llm_api_key:
        return {"ok": False, "error": "missing LLM_API_KEY"}
    start = time.monotonic()
    try:
        resp = await chat_text(
            "Reply with exactly: ok",
            "Say ok",
            temperature=0,
            max_tokens=8,
        )
        return {
            "ok": bool(resp.strip()),
            "latency_ms": int((time.monotonic() - start) * 1000),
            "model": settings.llm_model,
            "sample": str(resp)[:40],
        }
    except Exception as e:
        return {
            "ok": False,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "error": str(e)[:240],
        }


async def _probe_brightdata() -> dict:
    if not settings.brightdata_api_token:
        return {"ok": False, "error": "missing BRIGHTDATA_API_TOKEN"}
    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=15, verify=False) as client:
            resp = await client.post(
                "https://api.brightdata.com/request",
                headers={
                    "content-type": "application/json",
                    "authorization": f"Bearer {settings.brightdata_api_token}",
                },
                json={
                    "url": "https://example.com/",
                    "zone": settings.brightdata_unlocker_zone,
                    "format": "raw",
                    "data_format": "markdown",
                },
            )
        return {
            "ok": resp.status_code == 200,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "status": resp.status_code,
            "bytes": len(resp.content),
        }
    except Exception as e:
        return {
            "ok": False,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "error": str(e)[:240],
        }


async def _probe_database() -> dict:
    if not settings.database_url:
        return {"ok": False, "error": "missing DATABASE_URL"}
    start = time.monotonic()
    try:
        conn = await asyncpg.connect(settings.database_url)
        rows = await conn.fetch(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
        )
        await conn.close()
        return {
            "ok": True,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "tables": len(rows),
        }
    except Exception as e:
        return {
            "ok": False,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "error": str(e)[:240],
        }


@router.get("/health")
async def health(probe: bool = Query(False)):
    base = {
        "ok": True,
        "config": {
            "llm": {
                "configured": bool(settings.llm_api_key),
                "model": settings.llm_model,
            },
            "brightdata": {
                "configured": bool(settings.brightdata_api_token),
                "serp_zone": settings.brightdata_serp_zone,
                "unlocker_zone": settings.brightdata_unlocker_zone,
            },
            "database": {
                "configured": bool(settings.database_url),
            },
        },
    }
    if not probe:
        return base

    import asyncio

    llm, bd, db = await asyncio.gather(
        _probe_llm(), _probe_brightdata(), _probe_database()
    )
    probes = {"llm": llm, "brightdata": bd, "database": db}
    ok = all(p.get("ok") for p in probes.values())
    return {**base, "ok": ok, "probes": probes}
