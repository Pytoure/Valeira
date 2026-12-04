/**
 * Per-signal scoring. Relevance/recency/richness weights come from
 * social-listening-agent (eye-data pipeline/scoring.py); the virality model
 * (share & comment velocity, viral emotions, recency decay) comes from
 * social-media-agentic-ai (analysis_agent/priority.py).
 */
import type { EmotionResult, Signal } from "./types";
import { clamp01, contentTokens, fold } from "./text";

const DAY = 86_400_000;

export function relevanceScore(query: string, text: string): number {
  const q = new Set(contentTokens(query));
  if (!q.size) return 0.5;
  const body = fold(text);
  let hit = 0;
  for (const t of q) if (body.includes(t)) hit++;
  return clamp01(hit / q.size);
}

/** Smooth exponential decay: half-life of 3 days. */
export function recencyScore(ts: number, now = Date.now()): number {
  const ageDays = Math.max(0, (now - ts) / DAY);
  return clamp01(Math.pow(0.5, ageDays / 3));
}

export function richnessScore(text: string): number {
  const n = text.trim().length;
  return clamp01(0.25 + Math.log10(1 + n) / 3.2);
}

export function rawEngagement(s: Signal): number {
  const m = s.metrics;
  // comments and shares are rarer and signal more intent than likes
  return m.likes + m.comments * 3 + m.shares * 5 + m.views * 0.02;
}

const VIRAL_EMOTIONS = new Set(["anger", "surprise", "disgust", "joy"]);

export function viralityScore(s: Signal, emotion: EmotionResult, now = Date.now()): number {
  const likes = Math.max(1, s.metrics.likes);
  const shareRatio = s.metrics.shares / likes;
  const commentRatio = s.metrics.comments / likes;
  const velocity = rawEngagement(s) / Math.max(1, (now - s.ts) / 3_600_000); // per hour
  const vScore = clamp01(Math.log10(1 + velocity) / 4);
  const ratioScore = clamp01(shareRatio * 2 + commentRatio);
  const emo = VIRAL_EMOTIONS.has(emotion.primary) ? emotion.intensity : emotion.intensity * 0.4;
  return clamp01(vScore * 0.5 + ratioScore * 0.3 + emo * 0.2);
}

/** Normalize engagement within a platform via log-scaling against the platform max. */
export function normalizeEngagement(signals: Signal[]): Map<string, number> {
  const maxBy = new Map<string, number>();
  for (const s of signals) maxBy.set(s.platform, Math.max(maxBy.get(s.platform) ?? 0, rawEngagement(s)));
  const out = new Map<string, number>();
  for (const s of signals) {
    const max = maxBy.get(s.platform) || 1;
    out.set(s.id, clamp01(Math.log1p(rawEngagement(s)) / Math.log1p(max)));
  }
  return out;
}
