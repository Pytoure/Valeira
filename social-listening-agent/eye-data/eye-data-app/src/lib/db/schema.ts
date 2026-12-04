import {
  pgTable,
  bigserial,
  uuid,
  text,
  doublePrecision,
  jsonb,
  timestamp,
  integer,
  boolean,
  index,
  unique,
} from 'drizzle-orm/pg-core';

// ── Sessions ──────────────────────────────────────────────────────
export const sessions = pgTable('sessions', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: uuid('session_id').notNull().unique(),
  topic: text('topic').notNull(),
  status: text('status').notNull(),
  step: text('step').notNull(),
  progress: doublePrecision('progress').notNull().default(0),
  meta: jsonb('meta').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_sessions_created_desc').on(t.createdAt),
  index('idx_sessions_status').on(t.status),
]);

// ── Session Events ────────────────────────────────────────────────
export const sessionEvents = pgTable('session_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: uuid('session_id').notNull().references(() => sessions.sessionId, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_session_events_session_created').on(t.sessionId, t.createdAt),
]);

// ── Session Posts ─────────────────────────────────────────────────
export const sessionPosts = pgTable('session_posts', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: uuid('session_id').notNull().references(() => sessions.sessionId, { onDelete: 'cascade' }),
  postId: text('post_id').notNull(),
  evidenceId: text('evidence_id'),
  platform: text('platform').notNull(),
  author: text('author'),
  url: text('url').notNull(),
  title: text('title'),
  excerpt: text('excerpt'),
  postedAt: timestamp('posted_at', { withTimezone: true }),
  observedAt: timestamp('observed_at', { withTimezone: true }).notNull().defaultNow(),
  relevanceScore: doublePrecision('relevance_score').notNull().default(0),
  recencyScore: doublePrecision('recency_score').notNull().default(0),
  engagementScore: doublePrecision('engagement_score').notNull().default(0),
  textRichnessScore: doublePrecision('text_richness_score').notNull().default(0),
  rankScore: doublePrecision('rank_score').notNull().default(0),
  raw: jsonb('raw').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique('session_posts_session_post').on(t.sessionId, t.postId),
  index('idx_session_posts_session_rank').on(t.sessionId, t.rankScore),
]);

// ── Post Analysis ─────────────────────────────────────────────────
export const sessionPostAnalysis = pgTable('session_post_analysis', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: uuid('session_id').notNull().references(() => sessions.sessionId, { onDelete: 'cascade' }),
  postId: text('post_id').notNull(),
  sentimentLabel: text('sentiment_label').notNull(),
  sentimentConfidence: doublePrecision('sentiment_confidence').notNull().default(0),
  keyTakeaway: text('key_takeaway').notNull(),
  riskTags: text('risk_tags').array().notNull().default([]),
  opportunityTags: text('opportunity_tags').array().notNull().default([]),
  narrativeCandidates: text('narrative_candidates').array().notNull().default([]),
  iconKey: text('icon_key').notNull(),
  evidenceQuality: doublePrecision('evidence_quality').notNull().default(0),
  classifierMeta: jsonb('classifier_meta').notNull().default({}),
  analysisVersion: integer('analysis_version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique('session_post_analysis_session_post').on(t.sessionId, t.postId),
  index('idx_session_post_analysis_session').on(t.sessionId),
]);

// ── Narratives ────────────────────────────────────────────────────
export const sessionNarratives = pgTable('session_narratives', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: uuid('session_id').notNull().references(() => sessions.sessionId, { onDelete: 'cascade' }),
  narrativeId: text('narrative_id').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  sentimentLean: text('sentiment_lean').notNull(),
  confidence: doublePrecision('confidence').notNull().default(0),
  momentum: text('momentum').notNull(),
  postCount: integer('post_count').notNull().default(0),
  topPostIds: text('top_post_ids').array().notNull().default([]),
  iconKey: text('icon_key').notNull(),
  narrativeVersion: integer('narrative_version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique('session_narratives_session_narrative').on(t.sessionId, t.narrativeId),
  index('idx_session_narratives_session').on(t.sessionId),
]);

// ── Briefs ────────────────────────────────────────────────────────
export const sessionBriefs = pgTable('session_briefs', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: uuid('session_id').notNull().references(() => sessions.sessionId, { onDelete: 'cascade' }),
  briefVersion: integer('brief_version').notNull().default(1),
  sentimentDistribution: jsonb('sentiment_distribution').notNull().default({}),
  topRisks: text('top_risks').array().notNull().default([]),
  topOpportunities: text('top_opportunities').array().notNull().default([]),
  recommendedActions: text('recommended_actions').array().notNull().default([]),
  confidenceNote: text('confidence_note').notNull(),
  coverage: jsonb('coverage').notNull().default({}),
  whatChanged24h: text('what_changed_24h'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique('session_briefs_session_version').on(t.sessionId, t.briefVersion),
  index('idx_session_briefs_session').on(t.sessionId),
]);
