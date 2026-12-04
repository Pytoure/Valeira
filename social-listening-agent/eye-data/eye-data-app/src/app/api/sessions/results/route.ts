import { NextResponse } from 'next/server';
import { z } from 'zod';

import { hasDatabase } from '@/lib/env';
import { getDbClient, api } from '@/lib/db-client/server';
import { createLogger } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function toIsoOrNull(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return date.toISOString();
  }
  return null;
}

const QuerySchema = z.object({
  sessionId: z.string().uuid(),
});

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function hasKeys(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value as Record<string, unknown>).length);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  return asObject(value);
}

function asStringArray(value: unknown): string[] {
  return asArray(value)
    .map((item) => (typeof item === 'string' ? item : ''))
    .filter(Boolean);
}

function normalizeCoverage(value: unknown): Record<string, unknown> {
  const record = asRecord(value);
  if (!hasKeys(record)) return {};
  return {
    totalCollected: asNumber(record.totalCollected ?? record.total_collected),
    byPlatform: asRecord(record.byPlatform ?? record.by_platform),
  };
}

function normalizeBrief(value: unknown) {
  const record = asRecord(value);
  if (!hasKeys(record)) return null;
  return {
    sentimentDistribution: asRecord(record.sentimentDistribution ?? record.sentiment_distribution),
    topRisks: asStringArray(record.topRisks ?? record.top_risks),
    topOpportunities: asStringArray(record.topOpportunities ?? record.top_opportunities),
    recommendedActions: asStringArray(record.recommendedActions ?? record.recommended_actions),
    confidenceNote: asString(record.confidenceNote ?? record.confidence_note),
    coverage: normalizeCoverage(record.coverage),
    whatChanged24h: asString(record.whatChanged24h ?? record.what_changed_24h) || undefined,
  };
}

function normalizeNarrative(value: unknown) {
  const record = asRecord(value);
  return {
    narrativeId: asString(record.narrativeId ?? record.narrative_id),
    title: asString(record.title),
    summary: asString(record.summary),
    sentimentLean: asString(record.sentimentLean ?? record.sentiment_lean, 'neutral'),
    confidence: asNumber(record.confidence),
    momentum: asString(record.momentum, 'steady'),
    postCount: asNumber(record.postCount ?? record.post_count),
    topPostIds: asStringArray(record.topPostIds ?? record.top_post_ids),
    iconKey: asString(record.iconKey ?? record.icon_key, 'noise'),
  };
}

function normalizeCard(value: unknown) {
  const record = asRecord(value);
  return {
    postId: asString(record.postId ?? record.post_id),
    evidenceId: asString(record.evidenceId ?? record.evidence_id),
    cardType: asString(record.cardType ?? record.card_type, 'rich'),
    platform: asString(record.platform, 'other'),
    author: asString(record.author),
    timestamp: asNumber(record.timestamp),
    url: asString(record.url),
    excerpt: asString(record.excerpt),
    queryKeyword: asString(record.queryKeyword ?? record.query_keyword) || null,
    queryKeywords: asStringArray(record.queryKeywords ?? record.query_keywords),
    sentimentLabel: asString(record.sentimentLabel ?? record.sentiment_label, 'neutral'),
    sentimentConfidence: asNumber(record.sentimentConfidence ?? record.sentiment_confidence),
    keyTakeaway: asString(record.keyTakeaway ?? record.key_takeaway),
    riskTags: asStringArray(record.riskTags ?? record.risk_tags),
    opportunityTags: asStringArray(record.opportunityTags ?? record.opportunity_tags),
    narrativeIds: asStringArray(record.narrativeIds ?? record.narrative_ids),
    iconKey: asString(record.iconKey ?? record.icon_key, 'noise'),
    evidenceQuality: asNumber(record.evidenceQuality ?? record.evidence_quality),
  };
}

function normalizeMapNode(value: unknown) {
  const record = asRecord(value);
  const meta = asRecord(record.meta);
  return {
    id: asString(record.id),
    type: asString(record.type, 'event'),
    label: asString(record.label),
    meta: {
      provider: asString(meta.provider) || undefined,
      kind: asString(meta.kind) || undefined,
      url: asString(meta.url) || undefined,
      evidenceIds: asStringArray(meta.evidenceIds ?? meta.evidence_ids),
    },
  };
}

function normalizeMapEdge(value: unknown) {
  const record = asRecord(value);
  return {
    id: asString(record.id),
    from: asString(record.from ?? record.source),
    to: asString(record.to ?? record.target),
    type: asString(record.type, 'same_story'),
    confidence: asNumber(record.confidence),
    evidenceIds: asStringArray(record.evidenceIds ?? record.evidence_ids),
    rationale: asString(record.rationale) || undefined,
  };
}

function toTimestampOrNull(value: unknown): number | null {
  const iso = toIsoOrNull(value);
  if (!iso) return null;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : null;
}

function normalizeEvidence(value: unknown, fallbackId?: string) {
  const record = asRecord(value);
  const aiSummary = asRecord(record.aiSummary ?? record.ai_summary);
  const publishedAt = asNumber(record.publishedAt ?? record.published_at, 0) || toTimestampOrNull(record.publishedAt ?? record.published_at) || 0;
  const observedAt = asNumber(record.observedAt ?? record.observed_at, 0) || toTimestampOrNull(record.observedAt ?? record.observed_at) || 0;

  return {
    id: asString(record.id, fallbackId || ''),
    title: asString(record.title) || asString(record.url),
    url: asString(record.url),
    source: asString(record.source || record.platform, 'other'),
    publishedAt: publishedAt || observedAt || undefined,
    observedAt: observedAt || publishedAt || undefined,
    timeKind: asString(record.timeKind ?? record.time_kind, publishedAt ? 'published' : 'observed'),
    excerpt: asString(record.excerpt) || undefined,
    queryKeyword: asString(record.queryKeyword ?? record.query_keyword) || undefined,
    queryKeywords: asStringArray(record.queryKeywords ?? record.query_keywords),
    aiSummary: Object.keys(aiSummary).length
      ? {
          bullets: asStringArray(aiSummary.bullets).slice(0, 5),
          entities: asStringArray(aiSummary.entities).slice(0, 12),
          catalysts: asStringArray(aiSummary.catalysts).slice(0, 10),
          sentiment: asString(aiSummary.sentiment) || undefined,
          confidence: asNumber(aiSummary.confidence) || undefined,
        }
      : undefined,
  };
}

function deriveEvidenceFromResults(posts: unknown, analyses: unknown) {
  const analysisByPostId = new Map<string, Record<string, unknown>>();
  for (const item of asArray(analyses)) {
    const record = asRecord(item);
    const postId = asString(record.postId ?? record.post_id);
    if (!postId) continue;
    analysisByPostId.set(postId, record);
  }

  return asArray(posts)
    .map((item, idx) => {
      const record = asRecord(item);
      const postId = asString(record.postId ?? record.post_id);
      const analysis = analysisByPostId.get(postId) || {};
      const raw = asRecord(record.raw);
      const evidence = normalizeEvidence(
        {
          id: asString(record.evidenceId ?? record.evidence_id, `ev_${idx + 1}`),
          title: asString(record.title) || asString(record.excerpt) || asString(record.url),
          url: asString(record.url),
          source: asString(record.platform, 'other'),
          publishedAt: toTimestampOrNull(record.postedAt ?? record.posted_at),
          observedAt: toTimestampOrNull(record.observedAt ?? record.observed_at ?? record.createdAt ?? record.created_at),
          excerpt: asString(record.excerpt),
          queryKeyword: asString(raw.queryKeyword ?? raw.query_keyword),
          aiSummary: {
            bullets: asString(analysis.keyTakeaway ?? analysis.key_takeaway)
              ? [asString(analysis.keyTakeaway ?? analysis.key_takeaway)]
              : [],
            catalysts: Array.from(
              new Set([
                ...asStringArray(analysis.riskTags ?? analysis.risk_tags),
                ...asStringArray(analysis.opportunityTags ?? analysis.opportunity_tags),
              ]),
            ).slice(0, 10),
            sentiment: asString(analysis.sentimentLabel ?? analysis.sentiment_label) || undefined,
            confidence: asNumber(analysis.sentimentConfidence ?? analysis.sentiment_confidence) || undefined,
          },
        },
        `ev_${idx + 1}`,
      );

      return evidence;
    })
    .filter((item) => item.id && item.url);
}

export async function GET(request: Request) {
  const reqId = crypto.randomUUID();
  const log = createLogger({ reqId, route: '/api/sessions/results' });
  const startedAt = Date.now();

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    sessionId: url.searchParams.get('sessionId') || '',
  });

  if (!parsed.success) {
    log.warn('sessions.results.bad_request', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Missing or invalid ?sessionId=' }, { status: 400 });
  }

  if (!hasDatabase()) {
    log.warn('sessions.results.missing_db', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Database not configured (DATABASE_URL missing)' }, { status: 400 });
  }

  const db = getDbClient();
  if (!db) {
    log.warn('sessions.results.no_client', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Database client unavailable' }, { status: 400 });
  }

  const { sessionId } = parsed.data;

  const session = await db.query(api.sessions.get, { sessionId });
  if (!session) {
    log.warn('sessions.results.session_not_found', { sessionId, ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  let results: unknown;
  try {
    results = await db.query(api.sessionResults.get, { sessionId });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'fetch failed';
    log.error('sessions.results.fetch_failed', {
      sessionId,
      error: message,
      ms: Date.now() - startedAt,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }

  if (!results) {
    return NextResponse.json({ error: 'Results not found' }, { status: 404 });
  }

  const sessionRecord = asObject(session);
  const resultRecord = asObject(results);
  const sessionMeta = asObject(sessionRecord.meta);
  const artifacts = asObject(sessionMeta.artifacts);

  const cards = asArray(resultRecord.cards);
  const artifactCards = asArray(artifacts.cards);

  const resultMap = asObject(resultRecord.map);
  const resultMapNodes = asArray(resultMap.nodes);
  const resultMapEdges = asArray(resultMap.edges);
  const artifactMapNodes = asArray(artifacts.nodes);
  const artifactMapEdges = asArray(artifacts.edges);
  const artifactEvidence = asArray(artifacts.evidence);

  const brief = normalizeBrief(resultRecord.brief || artifacts.brief || null);
  const resultCoverage = normalizeCoverage(resultRecord.coverage);
  const artifactCoverage = normalizeCoverage(artifacts.coverage);
  const briefCoverage = normalizeCoverage(brief?.coverage);

  const normalizedCards = (cards.length ? cards : artifactCards)
    .map((item) => normalizeCard(item))
    .filter((item) => item.postId && item.url);
  const normalizedNarratives = asArray(resultRecord.narratives)
    .map((item) => normalizeNarrative(item))
    .filter((item) => item.narrativeId && item.title);
  const normalizedMap = {
    nodes: (resultMapNodes.length ? resultMapNodes : artifactMapNodes)
      .map((item) => normalizeMapNode(item))
      .filter((item) => item.id),
    edges: (resultMapEdges.length ? resultMapEdges : artifactMapEdges)
      .map((item) => normalizeMapEdge(item))
      .filter((item) => item.id && item.from && item.to),
  };
  const normalizedEvidence = (artifactEvidence.length ? artifactEvidence.map((item, idx) => normalizeEvidence(item, `ev_${idx + 1}`)) : deriveEvidenceFromResults(resultRecord.posts, resultRecord.analyses))
    .filter((item) => item.id && item.url);
  const normalizedCoverage = hasKeys(resultCoverage)
    ? resultCoverage
    : hasKeys(briefCoverage)
      ? briefCoverage
      : artifactCoverage;

  log.info('sessions.results.ok', {
    sessionId,
    cards: normalizedCards.length,
    mapNodes: normalizedMap.nodes.length,
    mapEdges: normalizedMap.edges.length,
    evidence: normalizedEvidence.length,
    narratives: normalizedNarratives.length,
    ms: Date.now() - startedAt,
  });

  return NextResponse.json(
    {
      session: {
        id: sessionRecord.sessionId,
        topic: sessionRecord.topic,
        createdAt: toIsoOrNull(sessionRecord.createdAt) || toIsoOrNull(sessionRecord.created_at),
      },
      brief,
      narratives: normalizedNarratives,
      categories: normalizedNarratives,
      evidence: normalizedEvidence,
      cards: normalizedCards,
      map: normalizedMap,
      coverage: normalizedCoverage,
    },
    { status: 200 },
  );
}
