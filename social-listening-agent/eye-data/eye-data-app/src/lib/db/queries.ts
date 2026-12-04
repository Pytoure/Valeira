import 'server-only';

import { eq, desc, asc, sql } from 'drizzle-orm';
import { getDb, type Db } from './index';
import {
  sessions,
  sessionEvents,
  sessionPosts,
  sessionPostAnalysis,
  sessionNarratives,
  sessionBriefs,
} from './schema';

// ── Sessions ──────────────────────────────────────────────────────

export async function createSession(args: {
  sessionId: string;
  topic: string;
  status: string;
  step: string;
  progress: number;
  meta: Record<string, unknown>;
}) {
  const db = getDb();
  if (!db) return;
  await db.insert(sessions).values({
    sessionId: args.sessionId,
    topic: args.topic,
    status: args.status,
    step: args.step,
    progress: args.progress,
    meta: args.meta,
  }).onConflictDoUpdate({
    target: sessions.sessionId,
    set: {
      topic: args.topic,
      status: args.status,
      step: args.step,
      progress: args.progress,
      meta: args.meta,
      updatedAt: new Date(),
    },
  });
}

export async function updateSessionStep(args: {
  sessionId: string;
  step: string;
  progress: number;
  meta?: Record<string, unknown>;
}) {
  const db = getDb();
  if (!db) return;
  const set: Record<string, unknown> = {
    step: args.step,
    progress: args.progress,
    updatedAt: new Date(),
  };
  if (args.meta) set.meta = args.meta;
  await db.update(sessions).set(set).where(eq(sessions.sessionId, args.sessionId));
}

export async function updateSessionStatus(args: { sessionId: string; status: string }) {
  const db = getDb();
  if (!db) return;
  await db.update(sessions)
    .set({ status: args.status, updatedAt: new Date() })
    .where(eq(sessions.sessionId, args.sessionId));
}

export async function patchSessionMeta(args: { sessionId: string; meta: Record<string, unknown> }) {
  const db = getDb();
  if (!db) return;
  await db.update(sessions)
    .set({ meta: sql`meta || ${JSON.stringify(args.meta)}::jsonb`, updatedAt: new Date() })
    .where(eq(sessions.sessionId, args.sessionId));
}

export async function getSession(args: { sessionId: string }) {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select().from(sessions).where(eq(sessions.sessionId, args.sessionId)).limit(1);
  return rows[0] || null;
}

export async function listSessions(args: { limit?: number; status?: string }) {
  const db = getDb();
  if (!db) return [];
  if (args.status) {
    return db.select().from(sessions).where(eq(sessions.status, args.status)).orderBy(desc(sessions.createdAt)).limit(args.limit || 50);
  }
  return db.select().from(sessions).orderBy(desc(sessions.createdAt)).limit(args.limit || 50);
}

// ── Events ────────────────────────────────────────────────────────

export async function insertEvent(args: { sessionId: string; type: string; payload: unknown }) {
  const db = getDb();
  if (!db) return;
  await db.insert(sessionEvents).values({
    sessionId: args.sessionId,
    type: args.type,
    payload: args.payload as Record<string, unknown>,
  });
}

export async function insertEventsBatch(args: { events: Array<{ sessionId: string; type: string; payload: unknown }> }) {
  const db = getDb();
  if (!db) return;
  if (!args.events.length) return;
  await db.insert(sessionEvents).values(
    args.events.map((e) => ({
      sessionId: e.sessionId,
      type: e.type,
      payload: e.payload as Record<string, unknown>,
    })),
  );
}

export async function listEvents(args: { sessionId: string; limit?: number }) {
  const db = getDb();
  if (!db) return [];
  return db.select().from(sessionEvents)
    .where(eq(sessionEvents.sessionId, args.sessionId))
    .orderBy(asc(sessionEvents.createdAt))
    .limit(args.limit || 500);
}

// ── Posts ──────────────────────────────────────────────────────────

export async function upsertPosts(args: {
  sessionId: string;
  posts: Array<{
    postId: string;
    evidenceId?: string | null;
    platform: string;
    author?: string | null;
    url: string;
    title?: string | null;
    excerpt?: string | null;
    timestamp?: number | null;
    observedAt?: number | null;
    relevanceScore?: number;
    recencyScore?: number;
    engagementScore?: number;
    textRichnessScore?: number;
    rankScore?: number;
    raw?: unknown;
  }>;
}) {
  const db = getDb();
  if (!db || !args.posts.length) return;
  for (const post of args.posts) {
    await db.insert(sessionPosts).values({
      sessionId: args.sessionId,
      postId: post.postId,
      evidenceId: post.evidenceId,
      platform: post.platform,
      author: post.author,
      url: post.url,
      title: post.title,
      excerpt: post.excerpt,
      postedAt: post.timestamp ? new Date(post.timestamp) : null,
      observedAt: post.observedAt ? new Date(post.observedAt) : new Date(),
      relevanceScore: post.relevanceScore ?? 0,
      recencyScore: post.recencyScore ?? 0,
      engagementScore: post.engagementScore ?? 0,
      textRichnessScore: post.textRichnessScore ?? 0,
      rankScore: post.rankScore ?? 0,
      raw: (post.raw ?? {}) as Record<string, unknown>,
    }).onConflictDoUpdate({
      target: [sessionPosts.sessionId, sessionPosts.postId],
      set: {
        relevanceScore: post.relevanceScore ?? 0,
        recencyScore: post.recencyScore ?? 0,
        engagementScore: post.engagementScore ?? 0,
        textRichnessScore: post.textRichnessScore ?? 0,
        rankScore: post.rankScore ?? 0,
        updatedAt: new Date(),
      },
    });
  }
}

// ── Post Analysis ─────────────────────────────────────────────────

export async function upsertPostAnalyses(args: {
  sessionId: string;
  analyses: Array<{
    postId: string;
    sentimentLabel: string;
    sentimentConfidence: number;
    keyTakeaway: string;
    riskTags: string[];
    opportunityTags: string[];
    narrativeCandidates: string[];
    iconKey: string;
    evidenceQuality: number;
    classifierMeta?: Record<string, unknown>;
  }>;
}) {
  const db = getDb();
  if (!db || !args.analyses.length) return;
  for (const a of args.analyses) {
    await db.insert(sessionPostAnalysis).values({
      sessionId: args.sessionId,
      postId: a.postId,
      sentimentLabel: a.sentimentLabel,
      sentimentConfidence: a.sentimentConfidence,
      keyTakeaway: a.keyTakeaway,
      riskTags: a.riskTags,
      opportunityTags: a.opportunityTags,
      narrativeCandidates: a.narrativeCandidates,
      iconKey: a.iconKey,
      evidenceQuality: a.evidenceQuality,
      classifierMeta: (a.classifierMeta ?? {}) as Record<string, unknown>,
    }).onConflictDoUpdate({
      target: [sessionPostAnalysis.sessionId, sessionPostAnalysis.postId],
      set: {
        sentimentLabel: a.sentimentLabel,
        sentimentConfidence: a.sentimentConfidence,
        keyTakeaway: a.keyTakeaway,
        riskTags: a.riskTags,
        opportunityTags: a.opportunityTags,
        narrativeCandidates: a.narrativeCandidates,
        iconKey: a.iconKey,
        evidenceQuality: a.evidenceQuality,
        classifierMeta: (a.classifierMeta ?? {}) as Record<string, unknown>,
        updatedAt: new Date(),
      },
    });
  }
}

// ── Narratives ────────────────────────────────────────────────────

export async function replaceNarratives(args: {
  sessionId: string;
  narratives: Array<{
    narrativeId: string;
    title: string;
    summary: string;
    sentimentLean: string;
    confidence: number;
    momentum: string;
    postCount: number;
    topPostIds: string[];
    iconKey: string;
  }>;
}) {
  const db = getDb();
  if (!db) return;
  // Delete old narratives for this session, then insert new ones
  await db.delete(sessionNarratives).where(eq(sessionNarratives.sessionId, args.sessionId));
  if (args.narratives.length) {
    await db.insert(sessionNarratives).values(
      args.narratives.map((n) => ({
        sessionId: args.sessionId,
        narrativeId: n.narrativeId,
        title: n.title,
        summary: n.summary,
        sentimentLean: n.sentimentLean,
        confidence: n.confidence,
        momentum: n.momentum,
        postCount: n.postCount,
        topPostIds: n.topPostIds,
        iconKey: n.iconKey,
      })),
    );
  }
}

// ── Briefs ────────────────────────────────────────────────────────

export async function insertBrief(args: {
  sessionId: string;
  brief: {
    sentimentDistribution: Record<string, number>;
    topRisks: string[];
    topOpportunities: string[];
    recommendedActions: string[];
    confidenceNote: string;
    coverage: Record<string, unknown>;
    whatChanged24h?: string;
  };
}) {
  const db = getDb();
  if (!db) return;
  await db.insert(sessionBriefs).values({
    sessionId: args.sessionId,
    sentimentDistribution: args.brief.sentimentDistribution,
    topRisks: args.brief.topRisks,
    topOpportunities: args.brief.topOpportunities,
    recommendedActions: args.brief.recommendedActions,
    confidenceNote: args.brief.confidenceNote,
    coverage: args.brief.coverage,
    whatChanged24h: args.brief.whatChanged24h,
  }).onConflictDoUpdate({
    target: [sessionBriefs.sessionId, sessionBriefs.briefVersion],
    set: {
      sentimentDistribution: args.brief.sentimentDistribution,
      topRisks: args.brief.topRisks,
      topOpportunities: args.brief.topOpportunities,
      recommendedActions: args.brief.recommendedActions,
      confidenceNote: args.brief.confidenceNote,
      coverage: args.brief.coverage,
      whatChanged24h: args.brief.whatChanged24h,
    },
  });
}

// ── Session Results (combined query) ──────────────────────────────

export async function getSessionResults(args: { sessionId: string }) {
  const db = getDb();
  if (!db) return null;
  const [posts, analyses, narratives, briefs] = await Promise.all([
    db.select().from(sessionPosts).where(eq(sessionPosts.sessionId, args.sessionId)).orderBy(desc(sessionPosts.rankScore)),
    db.select().from(sessionPostAnalysis).where(eq(sessionPostAnalysis.sessionId, args.sessionId)),
    db.select().from(sessionNarratives).where(eq(sessionNarratives.sessionId, args.sessionId)).orderBy(desc(sessionNarratives.postCount)),
    db.select().from(sessionBriefs).where(eq(sessionBriefs.sessionId, args.sessionId)).limit(1),
  ]);
  return { posts, analyses, narratives, brief: briefs[0] || null };
}
