/**
 * Weighted Reciprocal Rank Fusion across per-platform streams.
 * Ported from last30days-skill/scripts/lib/fusion.py (Cormack et al. 2009, k=60).
 * Each platform ranks its own signals by several criteria; RRF fuses those
 * rankings so no single platform's raw numbers (TikTok views vs HN points)
 * can drown the others.
 */
import type { AnalyzedSignal, Platform } from "./types";

export const RRF_K = 60;

/** Platform trust weights: real-money / high-signal sources count a bit more. */
export const PLATFORM_WEIGHT: Record<Platform, number> = {
  tiktok: 1.0, instagram: 0.95, x: 1.0, youtube: 1.05, reddit: 1.1, hackernews: 1.1,
};

type Criterion = (s: AnalyzedSignal) => number;

const CRITERIA: { w: number; f: Criterion }[] = [
  { w: 1.0, f: (s) => s.relevance },
  { w: 0.9, f: (s) => s.engagement },
  { w: 0.7, f: (s) => s.recency },
  { w: 0.6, f: (s) => s.virality },
];

export function rrfFuse(signals: AnalyzedSignal[]): Map<string, number> {
  const fused = new Map<string, number>();
  const byPlatform = new Map<Platform, AnalyzedSignal[]>();
  for (const s of signals) {
    const arr = byPlatform.get(s.platform) ?? [];
    arr.push(s);
    byPlatform.set(s.platform, arr);
  }
  for (const [platform, list] of byPlatform) {
    for (const { w, f } of CRITERIA) {
      const ranked = [...list].sort((a, b) => f(b) - f(a));
      ranked.forEach((s, rank) => {
        fused.set(s.id, (fused.get(s.id) ?? 0) + (PLATFORM_WEIGHT[platform] * w) / (RRF_K + rank + 1));
      });
    }
  }
  // normalize to 0..1
  const max = Math.max(...fused.values(), 1e-9);
  for (const [k, v] of fused) fused.set(k, v / max);
  return fused;
}
