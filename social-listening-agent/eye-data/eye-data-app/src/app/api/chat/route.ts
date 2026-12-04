import { NextResponse } from 'next/server';
import { z } from 'zod';

import { env, hasNat, natUrl } from '@/lib/env';
import { getDbClient, api } from '@/lib/db-client/server';
import { createLogger } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ChatRequestSchema = z.object({
  sessionId: z.string().uuid(),
  message: z.string().min(2).max(2000),
  focusEvidenceIds: z.array(z.string()).max(24).optional(),
});

type JsonRecord = Record<string, unknown>;

type NatChatResponse = {
  model?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
};

function truncateText(raw: unknown, max: number) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s.length <= max) return s;
  if (max <= 3) return s.slice(0, max);
  return `${s.slice(0, max - 3).trimEnd()}...`;
}

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function extractNatText(value: unknown): string {
  if (typeof value === 'string') return value.trim();

  if (Array.isArray(value)) {
    return value.map((item) => extractNatText(item)).filter(Boolean).join('\n').trim();
  }

  if (!value || typeof value !== 'object') return '';

  const record = value as JsonRecord;
  if (typeof record.text === 'string' && record.text.trim()) return record.text.trim();
  if (typeof record.content === 'string' && record.content.trim()) return record.content.trim();
  if (record.content) return extractNatText(record.content);
  return '';
}

function buildEvidence(results: JsonRecord) {
  const posts = asArray(results.posts);
  const analyses = asArray(results.analyses);
  const analysesByPostId = new Map<string, JsonRecord>();

  for (const rawAnalysis of analyses) {
    const analysis = asRecord(rawAnalysis);
    const postId = asString(analysis.postId);
    if (postId) analysesByPostId.set(postId, analysis);
  }

  return posts
    .map((rawPost, index) => {
      const post = asRecord(rawPost);
      const postId = asString(post.postId);
      const analysis = analysesByPostId.get(postId) || {};
      const rawMeta = asRecord(post.raw);
      const evidenceId = asString(post.evidenceId) || `ev_${index + 1}`;
      const url = asString(post.url);
      if (!evidenceId || !url) return null;

      return {
        id: evidenceId,
        title: truncateText(post.title || post.excerpt || url, 220) || url,
        source: asString(post.platform) || 'other',
        url,
        excerpt: truncateText(post.excerpt, 520) || undefined,
        queryKeyword: truncateText(rawMeta.queryKeyword || rawMeta.query_keyword, 120) || undefined,
        aiSummary: {
          bullets: truncateText(analysis.keyTakeaway, 190) ? [truncateText(analysis.keyTakeaway, 190)] : [],
          catalysts: [...asArray(analysis.riskTags), ...asArray(analysis.opportunityTags)]
            .map((item) => asString(item).trim())
            .filter(Boolean)
            .slice(0, 8),
          sentiment: asString(analysis.sentimentLabel) || undefined,
          confidence: asNumber(analysis.sentimentConfidence) || undefined,
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

function buildPrompt(args: {
  sessionTopic: string;
  userQuestion: string;
  focusEvidenceIds: string[];
  results: JsonRecord;
  artifacts: JsonRecord;
}) {
  const evidence = buildEvidence(args.results);
  const evidenceById = new Map(evidence.map((item) => [item.id, item] as const));
  const focusEvidence = args.focusEvidenceIds
    .map((evidenceId) => evidenceById.get(evidenceId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 12);

  const narratives = asArray(args.results.narratives)
    .map((rawItem) => {
      const item = asRecord(rawItem);
      return {
        narrativeId: asString(item.narrativeId),
        title: truncateText(item.title, 180),
        summary: truncateText(item.summary, 320),
        sentimentLean: asString(item.sentimentLean),
        confidence: asNumber(item.confidence),
        momentum: asString(item.momentum),
        postCount: asNumber(item.postCount),
      };
    })
    .slice(0, 8);

  const brief = asRecord(args.results.brief);
  const map = {
    nodes: asArray(args.artifacts.nodes).slice(0, 26),
    edges: asArray(args.artifacts.edges).slice(0, 40),
  };

  const system = [
    'You are the Eye Data analyst assistant.',
    'Answer only from the provided session artifacts and evidence.',
    'If the evidence is insufficient, say that explicitly.',
    'Cite evidence IDs in square brackets when making factual claims, for example [ev_3].',
    'Keep the answer concise, specific, and directly useful.',
  ].join('\n');

  const user = [
    `Session topic: ${args.sessionTopic}`,
    `User question: ${args.userQuestion}`,
    `Focus evidence (JSON): ${JSON.stringify(focusEvidence)}`,
    `Narratives (JSON): ${JSON.stringify(narratives)}`,
    `Brief (JSON): ${JSON.stringify({
      sentimentDistribution: brief.sentimentDistribution || {},
      topRisks: asArray(brief.topRisks).slice(0, 8),
      topOpportunities: asArray(brief.topOpportunities).slice(0, 8),
      recommendedActions: asArray(brief.recommendedActions).slice(0, 8),
      confidenceNote: truncateText(brief.confidenceNote, 240),
      whatChanged24h: truncateText(brief.whatChanged24h, 240),
    })}`,
    `Evidence (JSON): ${JSON.stringify(evidence.slice(0, 18))}`,
    `Tape (JSON): ${JSON.stringify(asArray(args.artifacts.tape).slice(0, 12))}`,
    `Clusters (JSON): ${JSON.stringify(asArray(args.artifacts.clusters).slice(0, 6))}`,
    `Map (JSON): ${JSON.stringify(map)}`,
  ].join('\n\n');

  return { system, user };
}

async function postNatChat(body: Record<string, unknown>) {
  const paths = ['/v1/chat/completions', '/v1/chat'];
  let lastResponse: Response | null = null;

  for (const path of paths) {
    const response = await fetch(natUrl(path), {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (response.ok) return response;
    lastResponse = response;
    if (response.status !== 404 && response.status !== 405) return response;
  }

  return lastResponse;
}

export async function POST(request: Request) {
  const reqId = crypto.randomUUID();
  const log = createLogger({ reqId, route: '/api/chat' });
  const startedAt = Date.now();

  if (!hasNat()) {
    return NextResponse.json(
      { error: 'NAT chat backend is not configured (missing NAT_BASE_URL or NEXT_PUBLIC_NAT_BASE_URL).' },
      { status: 503 },
    );
  }

  const db = getDbClient();
  if (!db) {
    return NextResponse.json(
      { error: 'Database not configured (DATABASE_URL missing).' },
      { status: 503 },
    );
  }

  let body: z.infer<typeof ChatRequestSchema>;
  try {
    body = ChatRequestSchema.parse(await request.json());
  } catch {
    log.warn('chat.bad_request', { ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const sessionRow = await db.query(api.sessions.get, { sessionId: body.sessionId });
  if (!sessionRow) {
    log.warn('chat.session_not_found', { sessionId: body.sessionId, ms: Date.now() - startedAt });
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const results = (await db.query(api.sessionResults.get, { sessionId: body.sessionId })) || {};
  const meta = asRecord((sessionRow as JsonRecord).meta);
  const artifacts = asRecord(meta.artifacts);
  const focusEvidenceIds = (body.focusEvidenceIds || []).filter((id) => typeof id === 'string').slice(0, 24);
  const prompt = buildPrompt({
    sessionTopic: asString((sessionRow as JsonRecord).topic),
    userQuestion: body.message,
    focusEvidenceIds,
    results: asRecord(results),
    artifacts,
  });

  let upstream: Response | null = null;
  try {
    upstream = await postNatChat({
      model: env.nat.chatModel,
      stream: false,
      temperature: 0.2,
      max_tokens: 650,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'NAT chat request failed';
    log.error('chat.nat_failed', { sessionId: body.sessionId, error: message, ms: Date.now() - startedAt });
    return NextResponse.json({ error: message }, { status: 502 });
  }

  if (!upstream) {
    return NextResponse.json({ error: 'NAT chat backend did not return a response.' }, { status: 502 });
  }

  const text = await upstream.text().catch(() => '');
  let payload: NatChatResponse | null = null;
  try {
    payload = text ? (JSON.parse(text) as NatChatResponse) : null;
  } catch {
    payload = null;
  }

  if (!upstream.ok) {
    const errorMessage =
      (payload && typeof (payload as JsonRecord).error === 'string' && (payload as JsonRecord).error) ||
      text ||
      `Chat request failed (${upstream.status})`;
    log.error('chat.nat_error', {
      sessionId: body.sessionId,
      status: upstream.status,
      error: truncateText(errorMessage, 260),
      ms: Date.now() - startedAt,
    });
    return NextResponse.json({ error: errorMessage }, { status: upstream.status });
  }

  const content = extractNatText(payload?.choices?.[0]?.message?.content);
  const usage = payload?.usage || {};
  const model = payload?.model || env.nat.chatModel;

  await db.mutation(api.sessionEvents.insertBatch, {
    events: [
      {
        sessionId: body.sessionId,
        type: 'chat.question',
        payload: { content: truncateText(body.message, 900), focusEvidenceIds },
      },
      {
        sessionId: body.sessionId,
        type: 'ai.usage',
        payload: {
          provider: 'nemo-agent-toolkit',
          model,
          tag: 'chat',
          prompt_tokens: asNumber(usage.prompt_tokens),
          completion_tokens: asNumber(usage.completion_tokens),
          total_tokens: asNumber(usage.total_tokens),
        },
      },
      {
        sessionId: body.sessionId,
        type: 'chat.answer',
        payload: { content: truncateText(content, 1800) },
      },
    ],
  }).catch(() => {});

  log.info('chat.ok', {
    sessionId: body.sessionId,
    model,
    total_tokens: asNumber(usage.total_tokens),
    ms: Date.now() - startedAt,
  });

  return NextResponse.json(
    {
      ok: Boolean(content),
      content,
      usage: {
        provider: 'nemo-agent-toolkit',
        model,
        prompt_tokens: asNumber(usage.prompt_tokens),
        completion_tokens: asNumber(usage.completion_tokens),
        total_tokens: asNumber(usage.total_tokens),
      },
    },
    { status: 200 },
  );
}
