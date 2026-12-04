import { NextResponse } from 'next/server';
import { z } from 'zod';

import { hasDatabase } from '@/lib/env';
import { getDbClient, api } from '@/lib/db-client/server';
import { createLogger } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  q: z.string().optional(),
  status: z.string().optional(),
});


function countOf(v: unknown): number {
  return Array.isArray(v) ? v.length : 0;
}

function normalizeTag(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const tag = value.trim();
  if (!tag) return null;
  return tag.length > 36 ? `${tag.slice(0, 33)}...` : tag;
}

function bumpTag(store: Map<string, { label: string; score: number }>, value: unknown, score = 1) {
  const tag = normalizeTag(value);
  if (!tag) return;
  const key = tag.toLowerCase();
  const current = store.get(key);
  if (current) {
    current.score += score;
    return;
  }
  store.set(key, { label: tag, score });
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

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

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function computeMapTags(artifacts: unknown): string[] {
  const ranked = new Map<string, { label: string; score: number }>();
  const root = asObject(artifacts);

  const nodes = asArray(root.nodes);
  for (const node of nodes.slice(0, 120)) {
    const nodeRecord = asObject(node);
    bumpTag(ranked, nodeRecord.type, 3);
    bumpTag(ranked, asObject(nodeRecord.meta).kind, 2);
  }

  const edges = asArray(root.edges);
  for (const edge of edges.slice(0, 120)) {
    bumpTag(ranked, asObject(edge).type, 2);
  }

  const tape = asArray(root.tape);
  for (const item of tape.slice(0, 60)) {
    for (const tag of asArray(asObject(item).tags).slice(0, 5)) {
      bumpTag(ranked, tag, 2);
    }
  }

  const evidence = asArray(root.evidence);
  for (const item of evidence.slice(0, 50)) {
    const aiSummary = asObject(asObject(item).aiSummary);
    for (const catalyst of asArray(aiSummary.catalysts).slice(0, 4)) {
      bumpTag(ranked, catalyst, 1);
    }
    for (const entity of asArray(aiSummary.entities).slice(0, 4)) {
      bumpTag(ranked, entity, 1);
    }
  }

  const videoItems = asArray(asObject(root.videos).items);
  for (const item of videoItems.slice(0, 40)) {
    const itemRecord = asObject(item);
    bumpTag(ranked, itemRecord.platform || itemRecord.provider, 2);
    bumpTag(ranked, itemRecord.channel || itemRecord.author, 1);
  }

  return Array.from(ranked.values())
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, 6)
    .map((entry) => entry.label);
}

export async function GET(request: Request) {
  const reqId = crypto.randomUUID();
  const log = createLogger({ reqId, route: '/api/sessions' });
  const startedAt = Date.now();

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    limit: url.searchParams.get('limit') || undefined,
    q: url.searchParams.get('q') || undefined,
    status: url.searchParams.get('status') || undefined,
  });

  if (!parsed.success) {
    log.warn('sessions.list.bad_request', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Invalid query params' }, { status: 400 });
  }

  if (!hasDatabase()) {
    log.warn('sessions.list.missing_db', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Database not configured (DATABASE_URL missing)' }, { status: 400 });
  }

  const db = getDbClient();
  if (!db) {
    log.warn('sessions.list.missing_db_client', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Database client unavailable' }, { status: 400 });
  }

  const { limit, q, status } = parsed.data;

  let rows: unknown[];
  try {
    rows = await db.query(api.sessions.list, { limit, status, q });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'fetch failed';
    log.error('sessions.list.fetch_failed', { error: message, ms: Date.now() - startedAt });
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const sessions = rows.map((s) => {
    const record = asObject(s);
    const meta = asObject(record.meta);
    const artifacts = asObject(meta.artifacts);
    return {
      id: record.sessionId,
      createdAt: toIsoOrNull(record.createdAt) || toIsoOrNull(record.created_at),
      topic: record.topic,
      status: record.status,
      step: record.step,
      progress: record.progress,
      mode: meta.mode || null,
      provider: meta.provider || null,
      model: meta.model || null,
      planQueries: countOf(asObject(meta.plan)['queries']),
      selectedUrls: countOf(meta.selectedUrls),
      counts: {
        evidence: countOf(artifacts.evidence),
        tape: countOf(artifacts.tape),
        nodes: countOf(artifacts.nodes),
        edges: countOf(artifacts.edges),
        clusters: countOf(artifacts.clusters),
        cards: countOf(artifacts.cards),
        narratives: countOf(artifacts.narratives),
      },
      snapshots: {
        price: Boolean(artifacts.price),
        videos: Boolean(artifacts.videos),
      },
      mapTags: computeMapTags(artifacts),
    };
  });

  log.info('sessions.list.ok', { sessions: sessions.length, ms: Date.now() - startedAt });
  return NextResponse.json({ sessions }, { status: 200 });
}
