"""Session event CRUD operations."""

from sqlalchemy import select, asc
from sqlalchemy.dialects.postgresql import insert as pg_insert

from pipeline.db.engine import get_session_factory
from pipeline.db.models import SessionEvent


async def insert_event(session_id: str, type: str, payload: dict) -> None:
    factory = get_session_factory()
    async with factory() as s:
        stmt = pg_insert(SessionEvent).values(
            session_id=session_id, type=type, payload=payload,
        )
        await s.execute(stmt)
        await s.commit()


async def insert_events_batch(events: list[dict]) -> None:
    if not events:
        return
    factory = get_session_factory()
    async with factory() as s:
        stmt = pg_insert(SessionEvent).values([
            {"session_id": e["session_id"], "type": e["type"], "payload": e.get("payload", {})}
            for e in events
        ])
        await s.execute(stmt)
        await s.commit()


async def list_events(session_id: str, limit: int = 500) -> list[dict]:
    factory = get_session_factory()
    async with factory() as s:
        stmt = (
            select(SessionEvent)
            .where(SessionEvent.session_id == session_id)
            .order_by(asc(SessionEvent.created_at))
            .limit(limit)
        )
        result = await s.execute(stmt)
        rows = result.scalars().all()
        return [
            {
                "id": r.id,
                "session_id": r.session_id,
                "type": r.type,
                "payload": r.payload,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
