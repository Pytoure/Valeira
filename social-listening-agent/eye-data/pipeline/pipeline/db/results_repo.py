"""Session results CRUD — posts, analyses, narratives, briefs."""

from datetime import datetime, timezone

from sqlalchemy import select, delete, desc
from sqlalchemy.dialects.postgresql import insert as pg_insert

from pipeline.db.engine import get_session_factory
from pipeline.db.models import (
    SessionBrief,
    SessionNarrative,
    SessionPost,
    SessionPostAnalysis,
)


async def upsert_posts(session_id: str, posts: list[dict]) -> None:
    if not posts:
        return
    factory = get_session_factory()
    async with factory() as s:
        for p in posts:
            posted_at = None
            if p.get("timestamp"):
                posted_at = datetime.fromtimestamp(p["timestamp"] / 1000, tz=timezone.utc)

            stmt = pg_insert(SessionPost).values(
                session_id=session_id,
                post_id=p["post_id"],
                evidence_id=p.get("evidence_id"),
                platform=p["platform"],
                author=p.get("author"),
                url=p["url"],
                title=p.get("title"),
                excerpt=p.get("excerpt"),
                posted_at=posted_at,
                relevance_score=p.get("relevance_score", 0),
                recency_score=p.get("recency_score", 0),
                engagement_score=p.get("engagement_score", 0),
                text_richness_score=p.get("text_richness_score", 0),
                rank_score=p.get("rank_score", 0),
                raw=p.get("raw", {}),
            ).on_conflict_do_update(
                constraint="session_posts_session_post",
                set_=dict(
                    relevance_score=p.get("relevance_score", 0),
                    recency_score=p.get("recency_score", 0),
                    engagement_score=p.get("engagement_score", 0),
                    text_richness_score=p.get("text_richness_score", 0),
                    rank_score=p.get("rank_score", 0),
                    updated_at=datetime.now(timezone.utc),
                ),
            )
            await s.execute(stmt)
        await s.commit()


async def upsert_analyses(session_id: str, analyses: list[dict]) -> None:
    if not analyses:
        return
    factory = get_session_factory()
    async with factory() as s:
        for a in analyses:
            stmt = pg_insert(SessionPostAnalysis).values(
                session_id=session_id,
                post_id=a["post_id"],
                sentiment_label=a["sentiment_label"],
                sentiment_confidence=a.get("sentiment_confidence", 0),
                key_takeaway=a["key_takeaway"],
                risk_tags=a.get("risk_tags", []),
                opportunity_tags=a.get("opportunity_tags", []),
                narrative_candidates=a.get("narrative_candidates", []),
                icon_key=a["icon_key"],
                evidence_quality=a.get("evidence_quality", 0),
                classifier_meta=a.get("classifier_meta", {}),
            ).on_conflict_do_update(
                constraint="session_post_analysis_session_post",
                set_=dict(
                    sentiment_label=a["sentiment_label"],
                    sentiment_confidence=a.get("sentiment_confidence", 0),
                    key_takeaway=a["key_takeaway"],
                    risk_tags=a.get("risk_tags", []),
                    opportunity_tags=a.get("opportunity_tags", []),
                    narrative_candidates=a.get("narrative_candidates", []),
                    icon_key=a["icon_key"],
                    evidence_quality=a.get("evidence_quality", 0),
                    classifier_meta=a.get("classifier_meta", {}),
                    updated_at=datetime.now(timezone.utc),
                ),
            )
            await s.execute(stmt)
        await s.commit()


async def replace_narratives(session_id: str, narratives: list[dict]) -> None:
    factory = get_session_factory()
    async with factory() as s:
        await s.execute(
            delete(SessionNarrative).where(SessionNarrative.session_id == session_id)
        )
        if narratives:
            stmt = pg_insert(SessionNarrative).values([
                {
                    "session_id": session_id,
                    "narrative_id": n["narrative_id"],
                    "title": n["title"],
                    "summary": n["summary"],
                    "sentiment_lean": n["sentiment_lean"],
                    "confidence": n.get("confidence", 0),
                    "momentum": n["momentum"],
                    "post_count": n.get("post_count", 0),
                    "top_post_ids": n.get("top_post_ids", []),
                    "icon_key": n["icon_key"],
                }
                for n in narratives
            ])
            await s.execute(stmt)
        await s.commit()


async def upsert_brief(session_id: str, brief: dict) -> None:
    factory = get_session_factory()
    async with factory() as s:
        values = {
            "session_id": session_id,
            "sentiment_distribution": brief.get("sentiment_distribution", {}),
            "top_risks": brief.get("top_risks", []),
            "top_opportunities": brief.get("top_opportunities", []),
            "recommended_actions": brief.get("recommended_actions", []),
            "confidence_note": brief.get("confidence_note", ""),
            "coverage": brief.get("coverage", {}),
            "what_changed_24h": brief.get("what_changed_24h"),
        }
        stmt = pg_insert(SessionBrief).values(**values).on_conflict_do_update(
            constraint="session_briefs_session_version",
            set_={k: v for k, v in values.items() if k != "session_id"},
        )
        await s.execute(stmt)
        await s.commit()


async def get_results(session_id: str) -> dict | None:
    factory = get_session_factory()
    async with factory() as s:
        posts = (await s.execute(
            select(SessionPost)
            .where(SessionPost.session_id == session_id)
            .order_by(desc(SessionPost.rank_score))
        )).scalars().all()

        analyses = (await s.execute(
            select(SessionPostAnalysis)
            .where(SessionPostAnalysis.session_id == session_id)
        )).scalars().all()

        narratives = (await s.execute(
            select(SessionNarrative)
            .where(SessionNarrative.session_id == session_id)
            .order_by(desc(SessionNarrative.post_count))
        )).scalars().all()

        briefs = (await s.execute(
            select(SessionBrief)
            .where(SessionBrief.session_id == session_id)
            .limit(1)
        )).scalars().all()

        if not posts and not narratives:
            return None

        return {
            "posts": [_row_to_dict(p) for p in posts],
            "analyses": [_row_to_dict(a) for a in analyses],
            "narratives": [_row_to_dict(n) for n in narratives],
            "brief": _row_to_dict(briefs[0]) if briefs else None,
        }


def _row_to_dict(row) -> dict:
    """Convert an ORM row to a plain dict."""
    d = {}
    for col in row.__table__.columns:
        val = getattr(row, col.key)
        if isinstance(val, datetime):
            val = val.isoformat()
        d[col.key] = val
    return d
