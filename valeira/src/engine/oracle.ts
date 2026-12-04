/**
 * ORACLE pipeline: collect → analyze → fuse (RRF) → cluster (MMR) → forecast.
 * The orchestration mirrors eye-data's plan/collect/analyze/synthesize graph,
 * minus the LLM: everything here is deterministic and runs in milliseconds.
 */
import { analyzeEmotion, EMOTIONS, EMOTION_FR } from "./emotion";
import { ANGLE_FR, clusterNarratives } from "./cluster";
import { rrfFuse } from "./fusion";
import { normalizeEngagement, recencyScore, relevanceScore, viralityScore } from "./scoring";
import { analyzeSentiment } from "./sentiment";
import { clamp01 } from "./text";
import type { AnalyzedSignal, EmotionName, MomentumPoint, OracleReport, Platform, Signal } from "./types";
import { PLATFORMS } from "./types";

const DAY = 86_400_000;

export function analyzeSignals(signals: Signal[], query: string, now = Date.now()): AnalyzedSignal[] {
  const eng = normalizeEngagement(signals);
  const partial = signals.map((s) => {
    const emotion = analyzeEmotion(s.text);
    return {
      ...s,
      sentiment: analyzeSentiment(s.text),
      emotion,
      relevance: relevanceScore(query, s.text),
      recency: recencyScore(s.ts, now),
      engagement: eng.get(s.id) ?? 0,
      virality: viralityScore(s, emotion, now),
      score: 0,
    };
  });
  const fused = rrfFuse(partial);
  return partial
    .map((s) => ({ ...s, score: Math.round((fused.get(s.id) ?? 0) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score);
}

/** Least-squares slope on (x, y). */
function slope(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  ys.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  return den ? num / den : 0;
}

export function momentum(signals: AnalyzedSignal[], now = Date.now(), days = 21, horizon = 5) {
  const start = now - days * DAY;
  const buckets = Array.from({ length: days }, (_, i) => ({ t: start + i * DAY, volume: 0 }));
  for (const s of signals) {
    const i = Math.floor((s.ts - start) / DAY);
    if (i >= 0 && i < days) buckets[i].volume += 1 + s.engagement * 4;
  }
  const recent = buckets.slice(-7).map((b) => Math.log1p(b.volume));
  const k = slope(recent);
  // anchor on the mean of the last 3 days (single days are noisy), damp the slope,
  // and cap the projection so a forecast never claims more than 1.8x the observed peak
  const anchor = recent.slice(-3).reduce((a, b) => a + b, 0) / Math.max(1, recent.slice(-3).length);
  const peak = Math.max(...buckets.map((b) => b.volume), 1);
  const forecast: MomentumPoint[] = Array.from({ length: horizon }, (_, i) => ({
    t: now + i * DAY,
    volume: Math.min(peak * 1.8, Math.max(0, Math.expm1(anchor + k * (i + 1) * 0.5))),
    forecast: true,
  }));
  const trend: OracleReport["trend"] = k > 0.08 ? "rising" : k < -0.08 ? "cooling" : "peaking";
  return { points: [...buckets, ...forecast], slope: k, trend };
}

export function buildReport(
  query: string,
  signals: Signal[],
  mode: OracleReport["mode"],
  sources: OracleReport["sources"],
  now = Date.now(),
): OracleReport {
  const analyzed = analyzeSignals(signals, query, now);
  const narratives = clusterNarratives(analyzed, query);
  const m = momentum(analyzed, now);
  const totalScore = analyzed.reduce((a, s) => a + s.score, 0) || 1;
  const sentiment = analyzed.reduce((a, s) => a + s.sentiment.score * s.score, 0) / totalScore;
  const emotions = Object.fromEntries(EMOTIONS.map((e) => [e, 0])) as Record<EmotionName, number>;
  for (const s of analyzed) for (const e of EMOTIONS) emotions[e] += s.emotion.scores[e] * s.score;
  const emoMax = Math.max(...Object.values(emotions), 1e-9);
  for (const e of EMOTIONS) emotions[e] = emotions[e] / emoMax;
  const platformShare = Object.fromEntries(PLATFORMS.map((p) => [p, 0])) as Record<Platform, number>;
  for (const s of analyzed) platformShare[s.platform] += 1 / analyzed.length;

  const fresh = analyzed.filter((s) => now - s.ts < 3 * DAY).length / Math.max(1, analyzed.length);
  const viral = analyzed.slice(0, 15).reduce((a, s) => a + s.virality, 0) / 15;
  const intensity = analyzed.reduce((a, s) => a + s.emotion.intensity, 0) / Math.max(1, analyzed.length);
  const hypeIndex = Math.round(
    100 * clamp01(fresh * 0.3 + viral * 0.3 + clamp01(0.5 + m.slope * 2) * 0.25 + intensity * 0.15),
  );

  const topEmotion = [...EMOTIONS].sort((a, b) => emotions[b] - emotions[a])[0];
  const lead = narratives[0];
  const trendFr = { rising: "en pleine ascension", peaking: "à son pic", cooling: "en refroidissement" }[m.trend];
  const prophecy =
    `« ${query} » est ${trendFr}. ` +
    (lead ? `Le récit dominant : ${ANGLE_FR[lead.emotion].toLowerCase()} autour de « ${lead.keywords.slice(0, 2).join(" », « ")} » (${Math.round(lead.weight * 100)} % du signal). ` : "") +
    `L'émotion qui domine : ${EMOTION_FR[topEmotion].toLowerCase()}. ` +
    (m.trend === "rising"
      ? "Fenêtre d'opportunité ouverte : publie dans les 48 h pour surfer la vague."
      : m.trend === "peaking"
        ? "La vague est haute : prends un angle à contre-courant pour te démarquer."
        : "Le sujet retombe : garde-le pour un format récap ou « ce qu'on a appris ».");

  return {
    query,
    mode,
    generatedAt: now,
    signals: analyzed,
    narratives,
    hypeIndex,
    momentum: m.points,
    trend: m.trend,
    sentiment: Math.round(sentiment * 1000) / 1000,
    emotions,
    platformShare,
    prophecy,
    sources,
  };
}
