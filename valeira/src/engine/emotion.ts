/**
 * Plutchik emotion detection with intensity weights and mixed-emotion support.
 * Ported from social-media-agentic-ai/analysis_agent/emotion.py (+ FR words).
 */
import type { EmotionName, EmotionResult } from "./types";
import { tokens } from "./text";

export const EMOTIONS: EmotionName[] = ["joy", "trust", "fear", "surprise", "sadness", "disgust", "anger", "anticipation"];

export const EMOTION_FR: Record<EmotionName, string> = {
  joy: "Joie", trust: "Confiance", fear: "Peur", surprise: "Surprise",
  sadness: "Tristesse", disgust: "Dégoût", anger: "Colère", anticipation: "Anticipation",
};

const LEX: Record<EmotionName, Record<string, number>> = {
  joy: { love: 0.85, amazing: 0.8, happy: 0.7, fun: 0.6, best: 0.7, win: 0.6, slay: 0.8, lol: 0.5, haha: 0.5, mdr: 0.5, ptdr: 0.6, adore: 0.85, genial: 0.8, heureux: 0.7, heureuse: 0.7, kiffe: 0.8, ouf: 0.6, bonheur: 0.8, fier: 0.6, fiere: 0.6, iconic: 0.7, beautiful: 0.6, magnifique: 0.75 },
  trust: { reliable: 0.8, trust: 0.8, honest: 0.75, recommend: 0.65, legit: 0.7, proven: 0.7, safe: 0.6, confiance: 0.8, fiable: 0.8, honnete: 0.75, recommande: 0.65, solide: 0.6, verified: 0.7, authentique: 0.7, authentic: 0.7 },
  fear: { erreur: 0.45, erreurs: 0.45, mistake: 0.45, mistakes: 0.45, perds: 0.45, wasting: 0.45, scared: 0.8, afraid: 0.8, worried: 0.65, risk: 0.5, danger: 0.75, threat: 0.7, anxious: 0.7, panic: 0.9, peur: 0.8, inquiet: 0.65, inquiete: 0.65, risque: 0.5, flippe: 0.75, angoisse: 0.8, crash: 0.55, leak: 0.5, hacked: 0.8, breach: 0.75 },
  surprise: { secret: 0.5, secrets: 0.5, wow: 0.8, unexpected: 0.7, shocked: 0.75, insane: 0.6, unbelievable: 0.8, omg: 0.75, wtf: 0.6, plot: 0.4, twist: 0.6, choque: 0.75, choquant: 0.8, shocking: 0.8, incroyable: 0.65, surprise: 0.7, dingue: 0.7, quoi: 0.3, jamais: 0.2, finally: 0.4, enfin: 0.4 },
  sadness: { sad: 0.75, miss: 0.55, lost: 0.55, cry: 0.7, crying: 0.7, rip: 0.75, depressed: 0.9, lonely: 0.75, triste: 0.75, pleure: 0.7, manque: 0.55, deprime: 0.85, seul: 0.5, dommage: 0.5, disappointed: 0.6, decu: 0.6, decue: 0.6 },
  disgust: { gross: 0.8, disgusting: 0.95, cringe: 0.75, toxic: 0.75, trash: 0.7, scam: 0.75, fake: 0.6, degoutant: 0.95, genant: 0.7, malaise: 0.65, arnaque: 0.8, honte: 0.6, beurk: 0.85, nul: 0.5 },
  anger: { angry: 0.8, furious: 1, hate: 0.9, mad: 0.65, outrage: 0.9, worst: 0.6, unacceptable: 0.75, ridiculous: 0.6, colere: 0.8, enerve: 0.75, rage: 0.9, deteste: 0.85, scandale: 0.8, inadmissible: 0.8, ras: 0.4, marre: 0.65, boycott: 0.8, ratio: 0.4 },
  anticipation: { soon: 0.5, waiting: 0.5, hype: 0.7, launch: 0.6, drop: 0.55, coming: 0.5, tomorrow: 0.45, next: 0.3, cant: 0.3, bientot: 0.55, attends: 0.5, demain: 0.45, sortie: 0.55, teaser: 0.65, leak: 0.4, preview: 0.5, prediction: 0.6, upcoming: 0.55 },
};

export function analyzeEmotion(text: string): EmotionResult {
  const toks = tokens(text);
  const raw = Object.fromEntries(EMOTIONS.map((e) => [e, 0])) as Record<EmotionName, number>;
  for (const t of toks) for (const e of EMOTIONS) raw[e] += LEX[e][t] ?? 0;
  // "j'ai hâte" / "can't wait" → anticipation
  const f = text.toLowerCase();
  if (/(can'?t wait|j'ai h[aâ]te|vivement)/.test(f)) raw.anticipation += 0.9;
  if (/\?\!|\!\?|😱|🤯|😮|👀/.test(text)) raw.surprise += 0.6;
  if (/😂|🤣|😍|🥰|🔥/.test(text)) raw.joy += 0.5;
  if (/😡|🤬/.test(text)) raw.anger += 0.7;
  if (/😢|😭/.test(text)) raw.sadness += 0.6;
  const total = EMOTIONS.reduce((s, e) => s + raw[e], 0);
  const scores = { ...raw };
  if (total > 0) for (const e of EMOTIONS) scores[e] = raw[e] / total;
  const ranked = [...EMOTIONS].sort((a, b) => raw[b] - raw[a]);
  const primary = total > 0 ? ranked[0] : "anticipation";
  const secondary = total > 0 && raw[ranked[1]] > 0 && raw[ranked[1]] >= raw[ranked[0]] * 0.6 ? ranked[1] : null;
  const intensity = Math.min(1, total / 2.5);
  return { scores, primary, secondary, intensity: Math.round(intensity * 100) / 100 };
}
