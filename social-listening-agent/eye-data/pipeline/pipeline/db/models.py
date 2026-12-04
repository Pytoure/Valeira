"""SQLAlchemy models — mirrors the Drizzle schema exactly."""

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    DateTime,
    Float,
    Index,
    Integer,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.sql import func


class Base(DeclarativeBase):
    pass


class Session(Base):
    __tablename__ = "sessions"
    __table_args__ = (
        UniqueConstraint("session_id", name="sessions_session_id_unique"),
        Index("idx_sessions_created_desc", "created_at"),
        Index("idx_sessions_status", "status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(UUID(as_uuid=False), nullable=False)
    topic: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    step: Mapped[str] = mapped_column(Text, nullable=False)
    progress: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    meta: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SessionEvent(Base):
    __tablename__ = "session_events"
    __table_args__ = (
        Index("idx_session_events_session_created", "session_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(UUID(as_uuid=False), nullable=False)
    type: Mapped[str] = mapped_column(Text, nullable=False)
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SessionPost(Base):
    __tablename__ = "session_posts"
    __table_args__ = (
        UniqueConstraint("session_id", "post_id", name="session_posts_session_post"),
        Index("idx_session_posts_session_rank", "session_id", "rank_score"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(UUID(as_uuid=False), nullable=False)
    post_id: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_id: Mapped[str | None] = mapped_column(Text)
    platform: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[str | None] = mapped_column(Text)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str | None] = mapped_column(Text)
    excerpt: Mapped[str | None] = mapped_column(Text)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    relevance_score: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    recency_score: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    engagement_score: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    text_richness_score: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    rank_score: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    raw: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SessionPostAnalysis(Base):
    __tablename__ = "session_post_analysis"
    __table_args__ = (
        UniqueConstraint("session_id", "post_id", name="session_post_analysis_session_post"),
        Index("idx_session_post_analysis_session", "session_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(UUID(as_uuid=False), nullable=False)
    post_id: Mapped[str] = mapped_column(Text, nullable=False)
    sentiment_label: Mapped[str] = mapped_column(Text, nullable=False)
    sentiment_confidence: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    key_takeaway: Mapped[str] = mapped_column(Text, nullable=False)
    risk_tags: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    opportunity_tags: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    narrative_candidates: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    icon_key: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_quality: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    classifier_meta: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    analysis_version: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SessionNarrative(Base):
    __tablename__ = "session_narratives"
    __table_args__ = (
        UniqueConstraint("session_id", "narrative_id", name="session_narratives_session_narrative"),
        Index("idx_session_narratives_session", "session_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(UUID(as_uuid=False), nullable=False)
    narrative_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    sentiment_lean: Mapped[str] = mapped_column(Text, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, server_default="0")
    momentum: Mapped[str] = mapped_column(Text, nullable=False)
    post_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    top_post_ids: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    icon_key: Mapped[str] = mapped_column(Text, nullable=False)
    narrative_version: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SessionBrief(Base):
    __tablename__ = "session_briefs"
    __table_args__ = (
        UniqueConstraint("session_id", "brief_version", name="session_briefs_session_version"),
        Index("idx_session_briefs_session", "session_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(UUID(as_uuid=False), nullable=False)
    brief_version: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    sentiment_distribution: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    top_risks: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    top_opportunities: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    recommended_actions: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    confidence_note: Mapped[str] = mapped_column(Text, nullable=False)
    coverage: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    what_changed_24h: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
