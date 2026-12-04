/**
 * Deterministic signal simulator. When live sources are unreachable (no keys,
 * offline, blocked network) the Oracle still produces a coherent picture of a
 * topic. Same query → same universe, so demos are reproducible.
 * Every simulated signal is flagged `live: false` and the UI labels it.
 */
import type { Platform, Signal } from "./types";
import { PLATFORMS } from "./types";
import { seeded } from "./text";

const ANGLES: { tpl: string[]; weight: number }[] = [
  { weight: 1.2, tpl: [
    "{q} c'est vraiment incroyable, j'ai jamais vu ça 🔥",
    "Ok {q} est en train de tout changer et personne n'en parle",
    "honestly {q} is insane right now, best thing this year",
    "{q} = masterclass. Je kiffe trop 😍",
  ] },
  { weight: 1.0, tpl: [
    "Avis impopulaire : {q} est complètement overrated",
    "{q} is so overrated, the hype is fake and kinda cringe",
    "Je suis déçu par {q}, trop cher pour ce que c'est",
    "Pourquoi tout le monde parle de {q} ? bof honnêtement",
  ] },
  { weight: 0.9, tpl: [
    "Breaking : nouvelle annonce sur {q}, sortie prévue bientôt",
    "Leak: {q} launch coming next week?! can't wait",
    "Le teaser de {q} vient de tomber, j'ai hâte 👀",
    "{q} upcoming drop — prediction: it sells out in an hour",
  ] },
  { weight: 0.8, tpl: [
    "Scandale autour de {q}, les gens sont en colère 😡",
    "{q} drama is getting toxic, this is unacceptable",
    "Boycott {q} ? le débat explose dans les commentaires",
    "Les créateurs ont marre de {q}, ratio total",
  ] },
  { weight: 0.7, tpl: [
    "Tuto : comment utiliser {q} en 3 étapes (simple et efficace)",
    "I tried {q} for 30 days, here is my honest review",
    "Guide complet {q} : erreurs à éviter et astuces",
    "{q} explained in 60 seconds, save this for later",
  ] },
  { weight: 0.5, tpl: [
    "J'ai peur que {q} devienne un risque pour nos données",
    "Is {q} safe? worried about privacy and leaks",
    "{q} et la vie privée : faut-il s'inquiéter ?",
  ] },
];

const HANDLES = ["nova", "lumi", "kairo", "zeph", "mira", "axel", "sol", "yuna", "rex", "ines", "neo", "lou", "tess", "kenzo", "aya", "milo"];
const SUFFIX = ["_officiel", ".exe", "tv", "x", "_vibes", "lab", "fr", "_ia", "studio", "91", "_daily", ""];

const PLATFORM_SCALE: Record<Platform, { views: number; likeRate: number }> = {
  tiktok: { views: 180_000, likeRate: 0.09 },
  instagram: { views: 60_000, likeRate: 0.07 },
  x: { views: 40_000, likeRate: 0.025 },
  youtube: { views: 120_000, likeRate: 0.04 },
  reddit: { views: 9_000, likeRate: 0.08 },
  hackernews: { views: 4_000, likeRate: 0.05 },
};

function pickWeighted<T extends { weight: number }>(arr: T[], r: number): T {
  const total = arr.reduce((a, x) => a + x.weight, 0);
  let acc = r * total;
  for (const x of arr) {
    acc -= x.weight;
    if (acc <= 0) return x;
  }
  return arr[arr.length - 1];
}

export function simulateSignals(query: string, count = 72, now = Date.now()): Signal[] {
  const q = query.trim() || "l'IA";
  const rnd = seeded(q.toLowerCase());
  // each topic gets its own "shape": how hot it is now and which angle dominates
  const heat = 0.4 + rnd() * 0.6;
  const skew = ANGLES.map((a) => ({ ...a, weight: a.weight * (0.4 + rnd() * 1.4) }));
  const out: Signal[] = [];
  for (let i = 0; i < count; i++) {
    const platform = PLATFORMS[Math.floor(rnd() * PLATFORMS.length)];
    const angle = pickWeighted(skew, rnd());
    const text = angle.tpl[Math.floor(rnd() * angle.tpl.length)].replaceAll("{q}", q);
    // recency: hot topics are concentrated in the last days
    const ageH = Math.pow(rnd(), 1 + heat * 2) * 24 * 21;
    const scale = PLATFORM_SCALE[platform];
    const views = Math.round(scale.views * Math.pow(rnd(), 2.2) * (0.5 + heat) * (rnd() < 0.06 ? 8 : 1));
    const likes = Math.round(views * scale.likeRate * (0.5 + rnd()));
    const comments = Math.round(likes * (0.02 + rnd() * 0.12));
    const shares = Math.round(likes * (0.01 + rnd() * 0.08));
    const handle = HANDLES[Math.floor(rnd() * HANDLES.length)] + SUFFIX[Math.floor(rnd() * SUFFIX.length)];
    out.push({
      id: `sim-${i}`,
      platform,
      author: "@" + handle,
      text,
      url: "",
      ts: now - Math.round(ageH * 3_600_000),
      metrics: { views, likes, comments, shares },
      live: false,
    });
  }
  return out;
}
