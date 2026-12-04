/**
 * Narrative clustering: greedy single-pass clustering on keyword Jaccard,
 * then MMR (maximal marginal relevance) to pick diverse representatives.
 * Ported from last30days-skill/scripts/lib/cluster.py (_mmr_representatives, λ=0.75).
 */
import type { AnalyzedSignal, EmotionName, Narrative, Platform } from "./types";
import { contentTokens, displayForms, jaccard } from "./text";
import { EMOTIONS } from "./emotion";

const SIM_THRESHOLD = 0.18;

/** Human name of a narrative's angle, from its dominant emotion. */
export const ANGLE_FR: Record<EmotionName, string> = {
  joy: "Engouement", trust: "Confiance", fear: "Inquiétude", surprise: "Choc",
  sadness: "Déception", disgust: "Rejet", anger: "Colère", anticipation: "Attente",
};

function keywordSet(s: AnalyzedSignal, queryTokens: Set<string>): Set<string> {
  return new Set(contentTokens(s.text).filter((t) => !queryTokens.has(t)));
}

export function mmrRepresentatives(
  members: AnalyzedSignal[],
  sets: Map<string, Set<string>>,
  limit = 3,
  lambda = 0.75,
): string[] {
  const selected: AnalyzedSignal[] = [];
  const remaining = [...members];
  while (remaining.length && selected.length < limit) {
    let bestIdx = 0;
    let bestVal = -Infinity;
    remaining.forEach((c, i) => {
      const maxSim = selected.length
        ? Math.max(...selected.map((s) => jaccard(sets.get(c.id)!, sets.get(s.id)!)))
        : 0;
      const val = lambda * c.score - (1 - lambda) * maxSim;
      if (val > bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    });
    selected.push(remaining.splice(bestIdx, 1)[0]);
  }
  return selected.map((s) => s.id);
}

export function clusterNarratives(signals: AnalyzedSignal[], query: string, maxClusters = 6): Narrative[] {
  const q = new Set(contentTokens(query));
  const sets = new Map(signals.map((s) => [s.id, keywordSet(s, q)]));
  const ordered = [...signals].sort((a, b) => b.score - a.score);
  const clusters: { centroid: Map<string, number>; members: AnalyzedSignal[] }[] = [];

  for (const s of ordered) {
    const set = sets.get(s.id)!;
    let best = -1;
    let bestSim = 0;
    clusters.forEach((c, i) => {
      const top = new Set([...c.centroid.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k]) => k));
      const sim = jaccard(set, top);
      if (sim > bestSim) {
        bestSim = sim;
        best = i;
      }
    });
    if (best >= 0 && bestSim >= SIM_THRESHOLD) {
      clusters[best].members.push(s);
      for (const t of set) clusters[best].centroid.set(t, (clusters[best].centroid.get(t) ?? 0) + 1);
    } else {
      clusters.push({ centroid: new Map([...set].map((t) => [t, 1])), members: [s] });
    }
  }

  const total = signals.reduce((a, s) => a + s.score, 0) || 1;
  const display = displayForms(signals.map((s) => s.text));
  const narratives = clusters
    .filter((c) => c.members.length >= 2)
    .map((c, i): Narrative => {
      const keywords = [...c.centroid.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([k]) => display.get(k) ?? k);
      const emo = Object.fromEntries(EMOTIONS.map((e) => [e, 0])) as Record<EmotionName, number>;
      for (const m of c.members) for (const e of EMOTIONS) emo[e] += m.emotion.scores[e] * m.score;
      const emotion = [...EMOTIONS].sort((a, b) => emo[b] - emo[a])[0];
      const weight = c.members.reduce((a, s) => a + s.score, 0) / total;
      const sentiment = c.members.reduce((a, s) => a + s.sentiment.score, 0) / c.members.length;
      const platforms = [...new Set(c.members.map((m) => m.platform))] as Platform[];
      return {
        id: `n${i}`,
        title: `${ANGLE_FR[emotion]} · ${keywords.slice(0, 2).join(", ")}`,
        keywords,
        signalIds: c.members.map((m) => m.id),
        representativeIds: mmrRepresentatives(c.members, sets),
        weight,
        sentiment,
        emotion,
        platforms,
      };
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxClusters);
  return narratives;
}
