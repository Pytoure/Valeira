import { NextResponse } from 'next/server';

import { brightDataSerpZone, env, hasBrightData, hasDatabase, hasNat, natUrl } from '@/lib/env';
import { getDbClient, api } from '@/lib/db-client/server';
import { createLogger } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function probeNat() {
  if (!hasNat()) return { ok: false, error: 'missing NAT_BASE_URL' as const };

  const startedAt = Date.now();
  try {
    const response = await fetch(natUrl('/openapi.json'), {
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const paths = payload?.paths && typeof payload.paths === 'object'
      ? Object.keys(payload.paths as Record<string, unknown>)
      : [];
    const hasWorkflow = paths.includes('/v1/workflow');
    const hasChat = paths.includes('/v1/chat') || paths.includes('/v1/chat/completions');

    return {
      ok: response.ok && (hasWorkflow || hasChat),
      latencyMs: Date.now() - startedAt,
      status: response.status,
      ...(payload ? { payload: { paths: { workflow: hasWorkflow, chat: hasChat } } } : null),
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function probeDatabase() {
  const client = getDbClient();
  if (!client) return { ok: false, error: 'missing DATABASE_URL' as const };

  const startedAt = Date.now();
  try {
    const rows = await client.query(api.sessions.list, { limit: 1 });
    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      rows: rows.length,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const probe = url.searchParams.get('probe') === '1' || url.searchParams.get('probe') === 'true';

  const reqId = crypto.randomUUID();
  const log = createLogger({ reqId, route: '/api/health' });
  const startedAt = Date.now();

  const base = {
    ok: true,
    now: new Date().toISOString(),
    config: {
      nat: {
        configured: hasNat(),
        baseUrl: env.nat.baseUrl,
      },
      brightdata: {
        configured: hasBrightData(),
        unlockerZone: env.brightdata.zone,
        serpZone: brightDataSerpZone(),
      },
      database: {
        configured: hasDatabase(),
        url: process.env.DATABASE_URL ? 'configured' : '',
      },
    },
  };

  if (!probe) {
    log.info('health.response', { ms: Date.now() - startedAt });
    return NextResponse.json(base, { status: 200 });
  }

  const [natProbe, databaseProbe] = await Promise.allSettled([
    probeNat(),
    probeDatabase(),
  ]);

  const probes = {
    nat: natProbe.status === 'fulfilled' ? natProbe.value : { ok: false, error: String(natProbe.reason) },
    database: databaseProbe.status === 'fulfilled' ? databaseProbe.value : { ok: false, error: String(databaseProbe.reason) },
  };

  const ok = Boolean((probes.nat as { ok?: boolean }).ok && (probes.database as { ok?: boolean }).ok);

  log.info('health.probe', { ok, probes, ms: Date.now() - startedAt });
  return NextResponse.json({ ...base, ok, probes }, { status: ok ? 200 : 503 });
}
