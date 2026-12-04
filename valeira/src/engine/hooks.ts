/**
 * Hook analyzer for drafts (FORGE). Encodes the hook/format patterns that the
 * outlier-post-finder and content-repurposing skills look for in winning posts:
 * curiosity gap, specificity (numbers), direct address, pattern interrupt,
 * stakes, brevity of the first line.
 */
import { analyzeEmotion } from "./emotion";
import { analyzeSentiment } from "./sentiment";
import { clamp01, fold } from "./text";
import type { EmotionResult, SentimentResult } from "./types";

export interface HookCheck {
  id: string;
  label: string;
  ok: boolean;
  weight: number;
  tip: string;
}

export interface HookReport {
  score: number; // 0..100
  grade: "S" | "A" | "B" | "C" | "D";
  checks: HookCheck[];
  firstLine: string;
  emotion: EmotionResult;
  sentiment: SentimentResult;
  reach: { low: number; high: number }; // predicted views range for a mid-size account
  variants: string[];
}

const CURIOSITY = /(personne ne|nobody|secret|truth|v[ée]rit[ée]|why|pourquoi|how|comment|ce que|what (i|no one)|j'ai test[ée]|i tried|until|jusqu'[àa]|stop|arr[eê]te|erreur|mistake|never|jamais|avant de|before you)/i;
const STAKES = /(argent|money|\$|€|euros?|dollars?|budget|million|k |followers|abonn[ée]s|vues|views|viral|perd|lost|gagn|won|banni|banned|vir[ée]|fired|ruin|sauv[ée]|co[uû]t)/i;
const YOU = /\b(you|your|tu|te|toi|ton|ta|tes|vous|votre|vos)\b|\bt'/i;
const INTERRUPT = /(^pov|^pov:|^unpopular|^hot take|^avis impopulaire|^attends|^wait|^non\b|^stop|^breaking|^alerte|^\u{1F6A8})/iu;

export function analyzeHook(draft: string): HookReport {
  const text = draft.trim();
  const firstLine = text.split(/\n/)[0] ?? "";
  const words = firstLine.split(/\s+/).filter(Boolean);
  const emotion = analyzeEmotion(text);
  const sentiment = analyzeSentiment(text);
  const checks: HookCheck[] = [
    { id: "short", label: "Première ligne courte (≤ 12 mots)", ok: words.length > 0 && words.length <= 12, weight: 16, tip: "Coupe ta première ligne : le scroll décide en 1,3 seconde." },
    { id: "curiosity", label: "Fossé de curiosité", ok: CURIOSITY.test(firstLine), weight: 18, tip: "Ouvre une boucle : « Personne ne parle de… », « J'ai testé X pendant 30 jours »." },
    { id: "number", label: "Chiffre précis", ok: /\d/.test(firstLine), weight: 12, tip: "Un chiffre rend la promesse concrète : « 3 erreurs », « en 47 secondes »." },
    { id: "you", label: "Parle directement au public", ok: YOU.test(text), weight: 10, tip: "Ajoute « tu » ou « toi » : le cerveau se sent visé." },
    { id: "stakes", label: "Enjeu visible", ok: STAKES.test(text), weight: 12, tip: "Montre ce qui se gagne ou se perd (temps, argent, abonnés, réputation)." },
    { id: "interrupt", label: "Rupture de pattern", ok: INTERRUPT.test(firstLine) || /\?$/.test(firstLine), weight: 10, tip: "Commence par « POV : », « Avis impopulaire : » ou une question." },
    { id: "emotion", label: "Charge émotionnelle", ok: emotion.intensity >= 0.3, weight: 14, tip: "Ajoute un mot fort : surprise, fierté, colère, peur de rater." },
    { id: "cta", label: "Appel à l'action", ok: /(comment|commente|partage|share|save|enregistre|follow|abonne|dis[- ]moi|tell me|lien|link)/i.test(text), weight: 8, tip: "Termine par une question ou « enregistre pour plus tard »." },
  ];
  const max = checks.reduce((a, c) => a + c.weight, 0);
  let score = (checks.filter((c) => c.ok).reduce((a, c) => a + c.weight, 0) / max) * 100;
  if (!text) score = 0;
  score = Math.round(score);
  const grade = score >= 85 ? "S" : score >= 70 ? "A" : score >= 50 ? "B" : score >= 30 ? "C" : "D";
  const base = 4000;
  const mult = Math.pow(10, clamp01(score / 100) * 1.8 + emotion.intensity * 0.4);
  const reach = { low: Math.round((base * mult * 0.45) / 100) * 100, high: Math.round((base * mult * 1.9) / 100) * 100 };
  return { score, grade, checks, firstLine, emotion, sentiment, reach, variants: makeVariants(text) };
}

function core(text: string): string {
  const line = (text.split(/\n/)[0] ?? "").replace(/[.!?…]+$/, "").trim();
  return line.length > 70 ? line.slice(0, 67).trim() + "…" : line;
}

export function makeVariants(text: string): string[] {
  const c = core(text);
  if (!c) return [];
  const body = c.charAt(0).toUpperCase() + c.slice(1);
  const isFr = /[àâçéèêëîïôûùüÿœ]|\b(le|la|les|je|tu|une|des|pour|avec|j'ai|mon|ma)\b/i.test(text);
  // Each variant puts a short pattern-breaking hook on line 1 and keeps the
  // user's idea as the payoff on line 2, then closes with a call to action.
  return isFr
    ? [
        `Personne ne te dit ça : 3 secrets 🤯\n${body}.\nEnregistre pour plus tard 📌`,
        `POV : tu as 3 secondes pour comprendre pourquoi ça marche.\n${body}.\nTu aurais osé ?`,
        `J'ai testé pendant 30 jours. Résultat choquant 😱\n${body}.\nDis-moi en commentaire.`,
        `Avis impopulaire : tu fais cette erreur depuis le début 👀\n${body}.\nD'accord ou pas ? Dis-moi.`,
        `Stop. 3 erreurs qui te coûtent des abonnés.\n${body}.\nPartage à quelqu'un qui doit voir ça.`,
      ]
    : [
        `Nobody tells you these 3 secrets 🤯\n${body}.\nSave this for later 📌`,
        `POV: you have 3 seconds to understand why this works.\n${body}.\nWould you dare?`,
        `I tried it for 30 days. Shocking results 😱\n${body}.\nTell me in the comments.`,
        `Unpopular opinion: you've made this mistake from day one 👀\n${body}.\nAgree or not? Tell me.`,
        `Stop. 3 mistakes costing you followers.\n${body}.\nShare this with someone who needs it.`,
      ];
}
