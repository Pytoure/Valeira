import 'server-only';

import { Pool, type PoolClient } from 'pg';

type SessionRecord = {
  _id: number;
  _creationTime: number;
  sessionId: string;
  topic: string;
  status: string;
  step: string;
  progress: number;
  meta: Record<string, unknown>;
};

type SessionEventRecord = {
  id: number;
  created_at: string;
  type: string;
  payload: Record<string, unknown> | unknown;
};

export type SessionPostInput = {
  postId: string;
  evidenceId?: string | null;
  platform: string;
  author?: string | null;
  url: string;
  title?: string | null;
  excerpt?: string | null;
  timestamp?: number | null;
  observedAt?: number | null;
  relevanceScore?: number | null;
  recencyScore?: number | null;
  engagementScore?: number | null;
  textRichnessScore?: number | null;
  rankScore?: number | null;
  raw?: unknown;
};

export type SessionPostAnalysisInput = {
  postId: string;
  sentimentLabel: string;
  sentimentConfidence: number;
  keyTakeaway: string;
  riskTags: string[];
  opportunityTags: string[];
  narrativeCandidates: string[];
  iconKey: string;
  evidenceQuality: number;
  version?: number;
  classifierMeta?: unknown;
};

export type SessionNarrativeInput = {
  narrativeId: string;
  title: string;
  summary: string;
  sentimentLean: string;
  confidence: number;
  momentum: string;
  postCount: number;
  topPostIds: string[];
  iconKey: string;
  version?: number;
};

export type SessionBriefInput = {
  version?: number;
  sentimentDistribution: Record<string, number>;
  topRisks: string[];
  topOpportunities: string[];
  recommendedActions: string[];
  confidenceNote: string;
  coverage: Record<string, unknown>;
  whatChanged24h?: string;
};

export type SessionResultsPayload = {
  brief: Record<string, unknown> | null;
  narratives: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  cards: Record<string, unknown>[];
  map: Record<string, unknown>;
  coverage: Record<string, unknown>;
};

let _pool: Pool | null | undefined;
let _schemaPromise: Promise<void> | null = null;

function hasDb(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function isNeonConnection(str: string) {
  return /neon\.tech/i.test(str) || /sslmode=require/i.test(str);
}

function getPool(): Pool {
  if (_pool) return _pool;
  const connectionString = process.env.DATABASE_URL || '';
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured');
  }
  _pool = new Pool({
    connectionString,
    ssl: isNeonConnection(connectionString) ? { rejectUnauthorized: false } : undefined,
    max: 8,
  });
  return _pool;
}

function safeJson(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function safeArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asStringArray(value: unknown): string[] {
  return safeArray(value)
    .map((x) => String(x || '').trim())
    .filter(Boolean);
}

function toSessionRecord(row: any): SessionRecord {
  return {
    _id: Number(row.id),
    _creationTime: new Date(row.created_at).getTime(),
    sessionId: String(row.session_id),
    topic: String(row.topic || ''),
    status: String(row.status || ''),
    step: String(row.step || ''),
    progress: Number(row.progress || 0),
    meta: safeJson(row.meta),
  };
}

function toEventRecord(row: any): SessionEventRecord {
  return {
    id: Number(row.id),
    created_at: new Date(row.created_at).toISOString(),
    type: String(row.type || ''),
    payload: row.payload ?? {},
  };
}

async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function ensureSchema(): Promise<void> {
  if (!hasDb()) return;
  if (_schemaPromise) return _schemaPromise;
  _schemaPromise = (async () => {
    const pool = getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL UNIQUE,
        topic TEXT NOT NULL,
        status TEXT NOT NULL,
        step TEXT NOT NULL,
        progress DOUBLE PRECISION NOT NULL DEFAULT 0,
        meta JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_sessions_created_desc
      ON sessions (created_at DESC);
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_sessions_status
      ON sessions (status);
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_events (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_session_events_session_created
      ON session_events (session_id, created_at ASC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_posts (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
        post_id TEXT NOT NULL,
        evidence_id TEXT,
        platform TEXT NOT NULL,
        author TEXT,
        url TEXT NOT NULL,
        title TEXT,
        excerpt TEXT,
        posted_at TIMESTAMPTZ,
        observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        relevance_score DOUBLE PRECISION NOT NULL DEFAULT 0,
        recency_score DOUBLE PRECISION NOT NULL DEFAULT 0,
        engagement_score DOUBLE PRECISION NOT NULL DEFAULT 0,
        text_richness_score DOUBLE PRECISION NOT NULL DEFAULT 0,
        rank_score DOUBLE PRECISION NOT NULL DEFAULT 0,
        raw JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(session_id, post_id)
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_session_posts_session_rank
      ON session_posts (session_id, rank_score DESC, posted_at DESC NULLS LAST);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_post_analysis (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
        post_id TEXT NOT NULL,
        sentiment_label TEXT NOT NULL,
        sentiment_confidence DOUBLE PRECISION NOT NULL DEFAULT 0,
        key_takeaway TEXT NOT NULL,
        risk_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
        opportunity_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
        narrative_candidates JSONB NOT NULL DEFAULT '[]'::jsonb,
        icon_key TEXT NOT NULL,
        evidence_quality DOUBLE PRECISION NOT NULL DEFAULT 0,
        classifier_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
        analysis_version INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(session_id, post_id)
      );
    `);
    await pool.query(`
      ALTER TABLE session_post_analysis
      ADD COLUMN IF NOT EXISTS classifier_meta JSONB NOT NULL DEFAULT '{}'::jsonb;
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_session_post_analysis_session
      ON session_post_analysis (session_id, created_at ASC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_narratives (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
        narrative_id TEXT NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        sentiment_lean TEXT NOT NULL,
        confidence DOUBLE PRECISION NOT NULL DEFAULT 0,
        momentum TEXT NOT NULL,
        post_count INTEGER NOT NULL DEFAULT 0,
        top_post_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        icon_key TEXT NOT NULL,
        narrative_version INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(session_id, narrative_id)
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_session_narratives_session
      ON session_narratives (session_id, post_count DESC, updated_at DESC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_briefs (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
        brief_version INTEGER NOT NULL DEFAULT 1,
        sentiment_distribution JSONB NOT NULL DEFAULT '{}'::jsonb,
        top_risks JSONB NOT NULL DEFAULT '[]'::jsonb,
        top_opportunities JSONB NOT NULL DEFAULT '[]'::jsonb,
        recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
        confidence_note TEXT NOT NULL,
        coverage JSONB NOT NULL DEFAULT '{}'::jsonb,
        what_changed_24h TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(session_id, brief_version)
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_session_briefs_session_created
      ON session_briefs (session_id, created_at DESC);
    `);
  })().catch((e) => {
    _schemaPromise = null;
    throw e;
  });
  return _schemaPromise;
}

export async function dbCreateSession(args: {
  sessionId: string;
  topic: string;
  status: string;
  step: string;
  progress: number;
  meta: unknown;
}): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `
      INSERT INTO sessions (session_id, topic, status, step, progress, meta)
      VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb)
      ON CONFLICT (session_id)
      DO UPDATE SET
        topic = EXCLUDED.topic,
        status = EXCLUDED.status,
        step = EXCLUDED.step,
        progress = EXCLUDED.progress,
        meta = EXCLUDED.meta,
        updated_at = NOW()
    `,
    [
      args.sessionId,
      args.topic,
      args.status,
      args.step,
      args.progress,
      JSON.stringify(args.meta ?? {}),
    ],
  );
}

export async function dbUpdateStep(args: {
  sessionId: string;
  step: string;
  progress: number;
  meta?: unknown;
}): Promise<void> {
  await ensureSchema();
  if (args.meta === undefined) {
    await getPool().query(
      `
        UPDATE sessions
        SET step = $2, progress = $3, updated_at = NOW()
        WHERE session_id = $1::uuid
      `,
      [args.sessionId, args.step, args.progress],
    );
    return;
  }

  await getPool().query(
    `
      UPDATE sessions
      SET
        step = $2,
        progress = $3,
        meta = COALESCE(meta, '{}'::jsonb) || $4::jsonb,
        updated_at = NOW()
      WHERE session_id = $1::uuid
    `,
    [args.sessionId, args.step, args.progress, JSON.stringify(args.meta ?? {})],
  );
}

export async function dbUpdateStatus(args: {
  sessionId: string;
  status: string;
}): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `
      UPDATE sessions
      SET status = $2, updated_at = NOW()
      WHERE session_id = $1::uuid
    `,
    [args.sessionId, args.status],
  );
}

export async function dbPatchMeta(args: {
  sessionId: string;
  metaPatch: unknown;
}): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `
      UPDATE sessions
      SET
        meta = COALESCE(meta, '{}'::jsonb) || $2::jsonb,
        updated_at = NOW()
      WHERE session_id = $1::uuid
    `,
    [args.sessionId, JSON.stringify(args.metaPatch ?? {})],
  );
}

export async function dbGetSession(args: {
  sessionId: string;
}): Promise<SessionRecord | null> {
  await ensureSchema();
  const res = await getPool().query(
    `
      SELECT id, session_id, topic, status, step, progress, meta, created_at
      FROM sessions
      WHERE session_id = $1::uuid
      LIMIT 1
    `,
    [args.sessionId],
  );
  if (!res.rows.length) return null;
  return toSessionRecord(res.rows[0]);
}

export async function dbListSessions(args: {
  limit?: number;
  status?: string;
  q?: string;
}): Promise<SessionRecord[]> {
  await ensureSchema();
  const limit = Math.max(1, Math.min(200, Number(args.limit || 50)));

  const where: string[] = [];
  const params: unknown[] = [];

  if (args.status) {
    params.push(args.status);
    where.push(`status = $${params.length}`);
  }
  if (args.q && args.q.trim()) {
    params.push(`%${args.q.trim()}%`);
    where.push(`topic ILIKE $${params.length}`);
  }
  params.push(limit);
  const sql = `
    SELECT id, session_id, topic, status, step, progress, meta, created_at
    FROM sessions
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY created_at DESC
    LIMIT $${params.length}
  `;
  const res = await getPool().query(sql, params);
  return res.rows.map(toSessionRecord);
}

export async function dbInsertEvent(args: {
  sessionId: string;
  type: string;
  payload: unknown;
}): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `
      INSERT INTO session_events (session_id, type, payload)
      VALUES ($1::uuid, $2, $3::jsonb)
    `,
    [args.sessionId, args.type, JSON.stringify(args.payload ?? {})],
  );
}

export async function dbInsertEventsBatch(args: {
  events: Array<{ sessionId: string; type: string; payload: unknown }>;
}): Promise<void> {
  await ensureSchema();
  if (!args.events.length) return;
  await withTx(async (client) => {
    for (const event of args.events) {
      await client.query(
        `
          INSERT INTO session_events (session_id, type, payload)
          VALUES ($1::uuid, $2, $3::jsonb)
        `,
        [event.sessionId, event.type, JSON.stringify(event.payload ?? {})],
      );
    }
  });
}

export async function dbListEvents(args: {
  sessionId: string;
  limit?: number;
}): Promise<SessionEventRecord[]> {
  await ensureSchema();
  const limit = Math.max(1, Math.min(800, Number(args.limit || 250)));
  const res = await getPool().query(
    `
      SELECT id, type, payload, created_at
      FROM session_events
      WHERE session_id = $1::uuid
      ORDER BY created_at ASC
      LIMIT $2
    `,
    [args.sessionId, limit],
  );
  return res.rows.map(toEventRecord);
}

export async function dbUpsertSessionPosts(args: {
  sessionId: string;
  posts: SessionPostInput[];
}): Promise<void> {
  await ensureSchema();
  if (!args.posts.length) return;

  await withTx(async (client) => {
    for (const post of args.posts) {
      await client.query(
        `
          INSERT INTO session_posts (
            session_id,
            post_id,
            evidence_id,
            platform,
            author,
            url,
            title,
            excerpt,
            posted_at,
            observed_at,
            relevance_score,
            recency_score,
            engagement_score,
            text_richness_score,
            rank_score,
            raw,
            updated_at
          ) VALUES (
            $1::uuid,
            $2,
            $3,
            $4,
            $5,
            $6,
            $7,
            $8,
            CASE WHEN $9::bigint > 0 THEN to_timestamp($9::bigint / 1000.0) ELSE NULL END,
            CASE WHEN $10::bigint > 0 THEN to_timestamp($10::bigint / 1000.0) ELSE NOW() END,
            $11,
            $12,
            $13,
            $14,
            $15,
            $16::jsonb,
            NOW()
          )
          ON CONFLICT (session_id, post_id)
          DO UPDATE SET
            evidence_id = EXCLUDED.evidence_id,
            platform = EXCLUDED.platform,
            author = EXCLUDED.author,
            url = EXCLUDED.url,
            title = EXCLUDED.title,
            excerpt = EXCLUDED.excerpt,
            posted_at = EXCLUDED.posted_at,
            observed_at = EXCLUDED.observed_at,
            relevance_score = EXCLUDED.relevance_score,
            recency_score = EXCLUDED.recency_score,
            engagement_score = EXCLUDED.engagement_score,
            text_richness_score = EXCLUDED.text_richness_score,
            rank_score = EXCLUDED.rank_score,
            raw = EXCLUDED.raw,
            updated_at = NOW()
        `,
        [
          args.sessionId,
          post.postId,
          post.evidenceId || null,
          post.platform,
          post.author || null,
          post.url,
          post.title || null,
          post.excerpt || null,
          Math.round(Number(post.timestamp || 0)),
          Math.round(Number(post.observedAt || Date.now())),
          Number(post.relevanceScore || 0),
          Number(post.recencyScore || 0),
          Number(post.engagementScore || 0),
          Number(post.textRichnessScore || 0),
          Number(post.rankScore || 0),
          JSON.stringify(post.raw ?? {}),
        ],
      );
    }
  });
}

export async function dbUpsertSessionPostAnalyses(args: {
  sessionId: string;
  analyses: SessionPostAnalysisInput[];
}): Promise<void> {
  await ensureSchema();
  if (!args.analyses.length) return;

  await withTx(async (client) => {
    for (const analysis of args.analyses) {
      await client.query(
        `
          INSERT INTO session_post_analysis (
            session_id,
            post_id,
            sentiment_label,
            sentiment_confidence,
            key_takeaway,
            risk_tags,
            opportunity_tags,
            narrative_candidates,
            icon_key,
            evidence_quality,
            classifier_meta,
            analysis_version,
            updated_at
          ) VALUES (
            $1::uuid,
            $2,
            $3,
            $4,
            $5,
            $6::jsonb,
            $7::jsonb,
            $8::jsonb,
            $9,
            $10,
            $11::jsonb,
            $12,
            NOW()
          )
          ON CONFLICT (session_id, post_id)
          DO UPDATE SET
            sentiment_label = EXCLUDED.sentiment_label,
            sentiment_confidence = EXCLUDED.sentiment_confidence,
            key_takeaway = EXCLUDED.key_takeaway,
            risk_tags = EXCLUDED.risk_tags,
            opportunity_tags = EXCLUDED.opportunity_tags,
            narrative_candidates = EXCLUDED.narrative_candidates,
            icon_key = EXCLUDED.icon_key,
            evidence_quality = EXCLUDED.evidence_quality,
            classifier_meta = EXCLUDED.classifier_meta,
            analysis_version = EXCLUDED.analysis_version,
            updated_at = NOW()
        `,
        [
          args.sessionId,
          analysis.postId,
          analysis.sentimentLabel,
          Number(analysis.sentimentConfidence || 0),
          analysis.keyTakeaway,
          JSON.stringify(analysis.riskTags || []),
          JSON.stringify(analysis.opportunityTags || []),
          JSON.stringify(analysis.narrativeCandidates || []),
          analysis.iconKey,
          Number(analysis.evidenceQuality || 0),
          JSON.stringify(analysis.classifierMeta ?? {}),
          Math.max(1, Math.round(Number(analysis.version || 1))),
        ],
      );
    }
  });
}

export async function dbReplaceSessionNarratives(args: {
  sessionId: string;
  narratives: SessionNarrativeInput[];
}): Promise<void> {
  await ensureSchema();
  await withTx(async (client) => {
    await client.query(
      `DELETE FROM session_narratives WHERE session_id = $1::uuid`,
      [args.sessionId],
    );

    for (const narrative of args.narratives) {
      await client.query(
        `
          INSERT INTO session_narratives (
            session_id,
            narrative_id,
            title,
            summary,
            sentiment_lean,
            confidence,
            momentum,
            post_count,
            top_post_ids,
            icon_key,
            narrative_version,
            updated_at
          ) VALUES (
            $1::uuid,
            $2,
            $3,
            $4,
            $5,
            $6,
            $7,
            $8,
            $9::jsonb,
            $10,
            $11,
            NOW()
          )
        `,
        [
          args.sessionId,
          narrative.narrativeId,
          narrative.title,
          narrative.summary,
          narrative.sentimentLean,
          Number(narrative.confidence || 0),
          narrative.momentum,
          Math.max(0, Math.round(Number(narrative.postCount || 0))),
          JSON.stringify(narrative.topPostIds || []),
          narrative.iconKey,
          Math.max(1, Math.round(Number(narrative.version || 1))),
        ],
      );
    }
  });
}

export async function dbInsertSessionBrief(args: {
  sessionId: string;
  brief: SessionBriefInput;
}): Promise<void> {
  await ensureSchema();
  const version = Math.max(1, Math.round(Number(args.brief.version || 1)));
  await getPool().query(
    `
      INSERT INTO session_briefs (
        session_id,
        brief_version,
        sentiment_distribution,
        top_risks,
        top_opportunities,
        recommended_actions,
        confidence_note,
        coverage,
        what_changed_24h
      ) VALUES (
        $1::uuid,
        $2,
        $3::jsonb,
        $4::jsonb,
        $5::jsonb,
        $6::jsonb,
        $7,
        $8::jsonb,
        $9
      )
      ON CONFLICT (session_id, brief_version)
      DO UPDATE SET
        sentiment_distribution = EXCLUDED.sentiment_distribution,
        top_risks = EXCLUDED.top_risks,
        top_opportunities = EXCLUDED.top_opportunities,
        recommended_actions = EXCLUDED.recommended_actions,
        confidence_note = EXCLUDED.confidence_note,
        coverage = EXCLUDED.coverage,
        what_changed_24h = EXCLUDED.what_changed_24h,
        created_at = NOW()
    `,
    [
      args.sessionId,
      version,
      JSON.stringify(args.brief.sentimentDistribution || {}),
      JSON.stringify(args.brief.topRisks || []),
      JSON.stringify(args.brief.topOpportunities || []),
      JSON.stringify(args.brief.recommendedActions || []),
      String(args.brief.confidenceNote || ''),
      JSON.stringify(args.brief.coverage || {}),
      args.brief.whatChanged24h || null,
    ],
  );
}

export async function dbGetSessionResults(args: {
  sessionId: string;
}): Promise<SessionResultsPayload | null> {
  await ensureSchema();
  const pool = getPool();

  const [sessionRes, postsRes, narrativesRes, briefRes] = await Promise.all([
    pool.query(
      `
        SELECT meta
        FROM sessions
        WHERE session_id = $1::uuid
        LIMIT 1
      `,
      [args.sessionId],
    ),
    pool.query(
      `
        SELECT
          p.post_id,
          p.evidence_id,
          p.platform,
          p.author,
          p.url,
          p.title,
          p.excerpt,
          (EXTRACT(EPOCH FROM p.posted_at) * 1000)::bigint AS posted_at_ms,
          p.rank_score,
          p.raw,
          a.sentiment_label,
          a.sentiment_confidence,
          a.key_takeaway,
          a.risk_tags,
          a.opportunity_tags,
          a.narrative_candidates,
          a.icon_key,
          a.evidence_quality,
          a.classifier_meta
        FROM session_posts p
        LEFT JOIN session_post_analysis a
          ON a.session_id = p.session_id AND a.post_id = p.post_id
        WHERE p.session_id = $1::uuid
        ORDER BY p.rank_score DESC, p.id ASC
      `,
      [args.sessionId],
    ),
    pool.query(
      `
        SELECT
          narrative_id,
          title,
          summary,
          sentiment_lean,
          confidence,
          momentum,
          post_count,
          top_post_ids,
          icon_key
        FROM session_narratives
        WHERE session_id = $1::uuid
        ORDER BY post_count DESC, updated_at DESC
      `,
      [args.sessionId],
    ),
    pool.query(
      `
        SELECT
          brief_version,
          sentiment_distribution,
          top_risks,
          top_opportunities,
          recommended_actions,
          confidence_note,
          coverage,
          what_changed_24h,
          created_at
        FROM session_briefs
        WHERE session_id = $1::uuid
        ORDER BY brief_version DESC, created_at DESC
        LIMIT 1
      `,
      [args.sessionId],
    ),
  ]);

  if (!sessionRes.rows.length) return null;

  const narratives = narrativesRes.rows.map((row) => ({
    narrativeId: String(row.narrative_id),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    sentimentLean: String(row.sentiment_lean || 'neutral'),
    confidence: Number(row.confidence || 0),
    momentum: String(row.momentum || 'steady'),
    postCount: Number(row.post_count || 0),
    topPostIds: asStringArray(row.top_post_ids),
    iconKey: String(row.icon_key || 'noise'),
  }));

  const narrativeIdsByIcon = new Map<string, string[]>();
  for (const narrative of narratives) {
    const key = String(narrative.iconKey || 'noise').toLowerCase();
    const prev = narrativeIdsByIcon.get(key) || [];
    prev.push(String(narrative.narrativeId));
    narrativeIdsByIcon.set(key, prev);
  }

  const allCards = postsRes.rows.map((row) => {
    const iconKey = String(row.icon_key || 'noise');
    const raw = safeJson(row.raw);
    const queryKeywords = asStringArray(raw.queryKeywords).slice(0, 6);
    const queryKeyword = String(raw.queryKeyword || queryKeywords[0] || '').trim() || null;
    const narrativeCandidates = asStringArray(row.narrative_candidates);
    const narrativeFromCandidates = narrativeCandidates
      .flatMap((candidate) => narrativeIdsByIcon.get(String(candidate).toLowerCase()) || [])
      .slice(0, 2);
    const narrativeIds = narrativeFromCandidates.length
      ? narrativeFromCandidates
      : (narrativeIdsByIcon.get(iconKey.toLowerCase()) || []).slice(0, 2);

    return {
      postId: String(row.post_id),
      evidenceId: String(row.evidence_id || row.post_id),
      cardType: 'rich' as const,
      platform: String(row.platform || 'other'),
      author: String(row.author || ''),
      timestamp: Number(row.posted_at_ms || 0),
      url: String(row.url || ''),
      excerpt: String(row.excerpt || row.title || ''),
      queryKeyword,
      queryKeywords,
      sentimentLabel: String(row.sentiment_label || 'neutral'),
      sentimentConfidence: Number(row.sentiment_confidence || 0),
      keyTakeaway: String(row.key_takeaway || row.title || ''),
      riskTags: asStringArray(row.risk_tags),
      opportunityTags: asStringArray(row.opportunity_tags),
      narrativeIds,
      iconKey,
      evidenceQuality: Number(row.evidence_quality || 0),
      classifierMeta: safeJson(row.classifier_meta),
    };
  });

  const cardsFiltered = allCards.filter((card) => {
    const meta = safeJson(card.classifierMeta);
    const relevanceLabel = String(meta.relevanceLabel || '').trim().toLowerCase();
    return relevanceLabel !== 'irrelevant';
  });
  const cards = cardsFiltered.length > 0 ? cardsFiltered : allCards;

  const briefRow = briefRes.rows[0];
  const brief = briefRow
    ? {
        version: Number(briefRow.brief_version || 1),
        sentimentDistribution: safeJson(briefRow.sentiment_distribution),
        topRisks: asStringArray(briefRow.top_risks),
        topOpportunities: asStringArray(briefRow.top_opportunities),
        recommendedActions: asStringArray(briefRow.recommended_actions),
        confidenceNote: String(briefRow.confidence_note || ''),
        coverage: safeJson(briefRow.coverage),
        whatChanged24h: String(briefRow.what_changed_24h || ''),
        createdAt: new Date(briefRow.created_at).toISOString(),
      }
    : null;

  const byPlatform = cards.reduce<Record<string, number>>((acc, card) => {
    const key = String(card.platform || 'other');
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const coverage = {
    totalCollected: cards.length,
    byPlatform,
  };

  const sessionMeta = safeJson(sessionRes.rows[0]?.meta);
  const artifacts = safeJson(sessionMeta.artifacts);
  const mapFromMeta = safeJson(artifacts.map);

  let map: Record<string, unknown>;
  if (Array.isArray(mapFromMeta.nodes) && Array.isArray(mapFromMeta.edges)) {
    map = mapFromMeta;
  } else {
    const narrativeNodes = narratives.slice(0, 10).map((n) => ({
      id: `n_${n.narrativeId}`,
      type: 'entity',
      label: n.title,
      meta: { kind: 'narrative' },
    }));

    const postNodes = cards
      .filter((c) => c.cardType === 'rich')
      .slice(0, 16)
      .map((c) => ({
        id: `n_${c.postId}`,
        type: 'event',
        label: String(c.keyTakeaway || c.excerpt || '').slice(0, 34),
        meta: { kind: 'post', url: c.url, evidenceIds: [c.evidenceId] },
      }));

    const nodeIds = new Set([...narrativeNodes, ...postNodes].map((n) => n.id));
    const edges: Array<Record<string, unknown>> = [];

    for (const card of cards.filter((c) => c.cardType === 'rich').slice(0, 16)) {
      const postNode = `n_${card.postId}`;
      if (!nodeIds.has(postNode)) continue;
      for (const narrativeId of (card.narrativeIds || []).slice(0, 2)) {
        const narrativeNode = `n_${narrativeId}`;
        if (!nodeIds.has(narrativeNode)) continue;
        edges.push({
          id: `e_${narrativeId}_${card.postId}`,
          from: postNode,
          to: narrativeNode,
          type: 'same_story',
          confidence: Number(card.evidenceQuality || 0.4),
          evidenceIds: [card.evidenceId],
          rationale: 'Post contributes evidence to this narrative.',
        });
      }
    }

    map = {
      nodes: [...narrativeNodes, ...postNodes].slice(0, 26),
      edges: edges.slice(0, 40),
    };
  }

  return {
    brief,
    narratives,
    categories: narratives,
    cards,
    map,
    coverage,
  };
}
