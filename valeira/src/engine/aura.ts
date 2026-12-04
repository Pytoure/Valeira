/**
 * MIRROR — creator "aura" profile built only from posts the user pastes in
 * (their own content). Combines the outlier baseline, emotion & sentiment
 * analysis and posting-time patterns into six axes and an archetype.
 */
import { analyzeEmotion } from "./emotion";
import { analyzeHook } from "./hooks";
import { findOutliers, type Outlier, type PostPerf } from "./outliers";
import { analyzeSentiment } from "./sentiment";
import { clamp01, median, seeded } from "./text";

export interface AuraAxis {
  id: string;
  label: string;
  value: number; // 0..1
}

export interface Archetype {
  id: string;
  name: string;
  tagline: string;
  color: string;
}

export interface AuraReport {
  score: number; // 0..100
  rank: string; // "Top 3 %"
  archetype: Archetype;
  axes: AuraAxis[];
  baseline: number;
  outliers: Outlier[];
  bestHooks: { text: string; multiplier: number; grade: string }[];
  heat: number[][]; // [7 days][24 hours] relative performance 0..1
  prophecy: string;
  postCount: number;
}

export const ARCHETYPES: Record<string, Archetype> = {
  supernova: { id: "supernova", name: "SUPERNOVA", tagline: "Quand tu exploses, tout l'algorithme le sent.", color: "#ff3df2" },
  oracle: { id: "oracle", name: "ORACLE", tagline: "On te croit. C'est la ressource la plus rare du réseau.", color: "#36f1ff" },
  catalyst: { id: "catalyst", name: "CATALYSEUR", tagline: "Tu déclenches le débat. Les commentaires sont ton carburant.", color: "#ff8a3d" },
  architect: { id: "architect", name: "ARCHITECTE", tagline: "Régulier, précis, inarrêtable. Tu construis un empire brique par brique.", color: "#7cff6b" },
  phoenix: { id: "phoenix", name: "PHÉNIX", tagline: "Ta courbe se relève. Le meilleur arrive.", color: "#ffd23d" },
};

export function parsePosts(raw: string): PostPerf[] {
  return raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      // "12.5k | text", "12500 ; text" or just "text"
      const m = line.match(/^\s*([\d.,]+)\s*([kKmM])?\s*[|;\t]\s*(.+)$/);
      if (m) {
        let v = parseFloat(m[1].replace(",", "."));
        if (m[2]?.toLowerCase() === "k") v *= 1e3;
        if (m[2]?.toLowerCase() === "m") v *= 1e6;
        return { id: `p${i}`, text: m[3], views: Math.round(v) };
      }
      return { id: `p${i}`, text: line, views: 0 };
    });
}

export function demoCreatorPosts(seed = "demo"): PostPerf[] {
  const rnd = seeded(seed);
  const texts = [
    "J'ai testé la routine 5h du matin pendant 30 jours. Voilà ce qui a changé 👀",
    "Mon setup bureau à 300€ vs 3000€ : tu vois la différence ?",
    "Personne ne parle de cette erreur qui tue tes vues sur TikTok",
    "Petit vlog tranquille du dimanche",
    "POV : tu lances ton business à 19 ans sans un euro",
    "Mes 3 apps préférées pour monter mes vidéos",
    "Avis impopulaire : poster tous les jours ne sert à rien. Dis-moi en commentaire",
    "Q&A : vous m'avez demandé mon parcours",
    "Comment j'ai gagné 10k abonnés en 2 semaines (sans pub)",
    "Unboxing du nouveau casque, premières impressions",
    "Ce que l'algorithme ne veut pas que tu saches 🔥",
    "Je réponds à vos commentaires les plus drôles 😂",
    "Pourquoi j'ai failli tout arrêter",
    "Ma morning routine réaliste",
    "J'ai demandé à une IA de gérer mon compte pendant 7 jours. Résultat choquant",
    "Récap de la semaine",
  ];
  const now = Date.now();
  return texts.map((text, i) => {
    const hook = analyzeHook(text).score;
    const base = 9000 * (0.5 + rnd());
    const breakout = hook >= 60 && rnd() < 0.55 ? 3 + rnd() * 4 : 1;
    const views = Math.round(base * Math.pow(1 + hook / 30, 2) * breakout);
    // posting times cluster around evenings with some noise
    const ts = now - (texts.length - i) * 2.2 * 86_400_000 + Math.round((17 + rnd() * 5 - 12) * 3_600_000);
    return { id: `d${i}`, text, views, ts };
  });
}

export function buildAura(posts: PostPerf[]): AuraReport {
  const usable = posts.filter((p) => p.text.trim());
  const hasViews = usable.some((p) => p.views > 0);
  const withViews = hasViews
    ? usable
    : usable.map((p) => ({ ...p, views: Math.round(1000 * Math.pow(1 + analyzeHook(p.text).score / 35, 2)) }));
  const { baseline, posts: outliers } = findOutliers(withViews);
  const analyzed = withViews.map((p) => ({ p, s: analyzeSentiment(p.text), e: analyzeEmotion(p.text), h: analyzeHook(p.text) }));

  const n = Math.max(1, analyzed.length);
  const novaRate = outliers.filter((o) => o.tier === "nova" || o.tier === "rising").length / n;
  const resonance = analyzed.reduce((a, x) => a + x.e.intensity, 0) / n;
  const trustish = analyzed.reduce((a, x) => a + (x.e.scores.trust + x.e.scores.joy) * 0.5 + (x.s.score > 0 ? 0.3 : 0), 0) / n;
  const debate = analyzed.reduce((a, x) => a + x.e.scores.anger + x.e.scores.surprise + (/\?/.test(x.p.text) ? 0.3 : 0), 0) / n;
  const hookAvg = analyzed.reduce((a, x) => a + x.h.score, 0) / n / 100;
  const logs = withViews.map((p) => Math.log1p(p.views));
  const lm = median(logs);
  const spread = median(logs.map((l) => Math.abs(l - lm)));
  const consistency = clamp01(1 - spread / 1.5);
  const half = Math.floor(withViews.length / 2);
  const ordered = [...withViews].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
  const older = median(ordered.slice(0, half).map((p) => p.views)) || 1;
  const newer = median(ordered.slice(half).map((p) => p.views)) || 1;
  const momentum = clamp01(0.5 + Math.log2(newer / older) / 3);

  const axes: AuraAxis[] = [
    { id: "virality", label: "Viralité", value: clamp01(novaRate * 2.2) },
    { id: "magnetism", label: "Magnétisme", value: clamp01(hookAvg * 1.15) },
    { id: "resonance", label: "Résonance", value: clamp01(resonance * 1.4) },
    { id: "trust", label: "Crédibilité", value: clamp01(trustish * 1.6) },
    { id: "debate", label: "Étincelle", value: clamp01(debate * 1.3) },
    { id: "consistency", label: "Régularité", value: consistency },
  ];
  const scoreRaw = axes.reduce((a, x) => a + x.value, 0) / axes.length;
  // Display curve: everyone has an aura, so no axis reads as zero; ordering is preserved.
  for (const ax of axes) ax.value = Math.round((0.18 + 0.82 * Math.pow(ax.value, 0.7)) * 100) / 100;
  // flattering curve: everyone has an aura, the top end is earned
  const score = Math.round(42 + Math.pow(scoreRaw, 0.8) * 56 + momentum * 2);
  const pct = Math.max(1, Math.round(100 - score) / 1.6);
  const rank = `Top ${pct < 1 ? 1 : Math.round(pct)} %`;

  const pick = (() => {
    const m: [string, number][] = [
      ["supernova", axes[0].value * 1.1],
      ["oracle", axes[3].value],
      ["catalyst", axes[4].value],
      ["architect", axes[5].value * 0.95],
      ["phoenix", momentum > 0.68 ? momentum : 0],
    ];
    return m.sort((a, b) => b[1] - a[1])[0][0];
  })();

  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  const counts = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const o of outliers) {
    if (!o.ts) continue;
    const d = new Date(o.ts);
    const day = (d.getDay() + 6) % 7;
    const h = d.getHours();
    for (let dh = -2; dh <= 2; dh++) {
      const hh = (h + dh + 24) % 24;
      const w = 1 - Math.abs(dh) * 0.3;
      heat[day][hh] += o.multiplier * w;
      counts[day][hh] += w;
    }
  }
  const maxHeat = Math.max(...heat.flat().map((v, i) => (counts.flat()[i] ? v / counts.flat()[i] : 0)), 1e-9);
  const heatNorm = heat.map((row, d) => row.map((v, h) => (counts[d][h] ? v / counts[d][h] / maxHeat : 0)));

  const bestHooks = outliers
    .filter((o) => o.tier === "nova" || o.tier === "rising")
    .slice(0, 4)
    .map((o) => ({ text: o.text, multiplier: o.multiplier, grade: analyzeHook(o.text).grade }));

  const arch = ARCHETYPES[pick];
  const top = outliers[0];
  const prophecy = top
    ? `Ton signal le plus fort a fait ×${top.multiplier} ta moyenne. Les posts qui ${
        axes[1].value > 0.5 ? "ouvrent une boucle de curiosité" : "osent une première ligne plus courte"
      } sont ceux que l'algorithme pousse. Refais-le, et ton prochain pic arrive dans les 14 jours.`
    : "Donne-moi tes posts : je lirai ta trajectoire.";

  return { score: Math.min(99, score), rank, archetype: arch, axes, baseline, outliers, bestHooks, heat: heatNorm, prophecy, postCount: usable.length };
}
