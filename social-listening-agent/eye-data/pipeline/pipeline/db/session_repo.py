"""Session CRUD operations."""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select, update, text
from sqlalchemy.dialects.postgresql import insert as pg_insert

from pipeline.db.engine import get_session_factory
from pipeline.db.models import Session


async def create_session(
    session_id: str,
    topic: str,
    status: str,
    step: str,
    progress: float,
    meta: dict,
) -> None:
    factory = get_session_factory()
    async with factory() as s:
        stmt = pg_insert(Session).values(
            session_id=session_id,
            topic=topic,
            status=status,
            step=step,
            progress=progress,
            meta=meta,
        ).on_conflict_do_update(
            constraint="sessions_session_id_unique",
            set_=dict(
                topic=topic, status=status, step=step,
                progress=progress, meta=meta,
                updated_at=datetime.now(timezone.utc),
            ),
        )
        await s.execute(stmt)
        await s.commit()


async def update_step(
    session_id: str,
    step: str,
    progress: float,
    meta: dict | None = None,
) -> None:
    factory = get_session_factory()
    async with factory() as s:
        values: dict[str, Any] = {
            "step": step,
            "progress": progress,
            "updated_at": datetime.now(timezone.utc),
        }
        if meta is not None:
            values["meta"] = meta
        stmt = update(Session).where(Session.session_id == session_id).values(**values)
        await s.execute(stmt)
        await s.commit()


async def update_status(session_id: str, status: str) -> None:
    factory = get_session_factory()
    async with factory() as s:
        stmt = (
            update(Session)
            .where(Session.session_id == session_id)
            .values(status=status, updated_at=datetime.now(timezone.utc))
        )
        await s.execute(stmt)
        await s.commit()


async def patch_meta(session_id: str, meta_patch: dict) -> None:
    """Merge meta_patch into existing meta JSONB."""
    import json
    factory = get_session_factory()
    async with factory() as s:
        stmt = (
            update(Session)
            .where(Session.session_id == session_id)
            .values(
                meta=text(f"meta || '{json.dumps(meta_patch)}'::jsonb"),
                updated_at=datetime.now(timezone.utc),
            )
        )
        await s.execute(stmt)
        await s.commit()


async def get_session(session_id: str) -> dict | None:
    factory = get_session_factory()
    async with factory() as s:
        stmt = select(Session).where(Session.session_id == session_id).limit(1)
        result = await s.execute(stmt)
        row = result.scalar_one_or_none()
        if not row:
            return None
        return {
            "session_id": row.session_id,
            "topic": row.topic,
            "status": row.status,
            "step": row.step,
            "progress": row.progress,
            "meta": row.meta,
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        }
