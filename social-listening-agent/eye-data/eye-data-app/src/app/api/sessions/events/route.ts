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
  limit: z.coerce.number().int().min(1).max(800).optional().default(250),
});

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export async function GET(request: Request) {
  const reqId = crypto.randomUUID();
  const log = createLogger({ reqId, route: '/api/sessions/events' });
  const startedAt = Date.now();

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    sessionId: url.searchParams.get('sessionId') || url.searchParams.get('id') || '',
    limit: url.searchParams.get('limit') || undefined,
  });

  if (!parsed.success) {
    log.warn('sessions.events.bad_request', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Missing or invalid ?sessionId=' }, { status: 400 });
  }

  if (!hasDatabase()) {
    log.warn('sessions.events.missing_db', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Database not configured (DATABASE_URL missing)' }, { status: 400 });
  }

  const db = getDbClient();
  if (!db) {
    log.warn('sessions.events.missing_db_client', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Database client unavailable' }, { status: 400 });
  }

  const { sessionId, limit } = parsed.data;

  const session = await db.query(api.sessions.get, { sessionId });
  if (!session) {
    log.warn('sessions.events.session_not_found', { sessionId, ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  let events: unknown[];
  try {
    events = await db.query(api.sessionEvents.list, { sessionId, limit });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'fetch failed';
    log.error('sessions.events.events_fetch_failed', { sessionId, error: message, ms: Date.now() - startedAt });
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const sessionRecord = asObject(session);

  log.info('sessions.events.ok', { sessionId, events: events.length, ms: Date.now() - startedAt });

  return NextResponse.json(
    {
      session: {
        id: sessionRecord.sessionId,
        created_at: toIsoOrNull(sessionRecord.createdAt) || toIsoOrNull(sessionRecord.created_at),
        topic: sessionRecord.topic,
        status: sessionRecord.status,
        step: sessionRecord.step,
        progress: sessionRecord.progress,
        meta: sessionRecord.meta,
      },
      events,
    },
    { status: 200 },
  );
}
