/**
 * Weighted-lexicon sentiment with negation windows, amplifiers, diminishers
 * and emoji. Ported from social-media-agentic-ai/analysis_agent/sentiment.py
 * and extended with French vocabulary.
 */
import type { SentimentResult } from "./types";
import { tokens } from "./text";

const POS: Record<string, number> = {
  love: 1, amazing: 1, incredible: 1, outstanding: 1, phenomenal: 1, insane: 0.8, goat: 0.9, fire: 0.75,
  excellent: 0.95, brilliant: 0.95, fantastic: 0.9, awesome: 0.9, perfect: 0.9, impressive: 0.85,
  great: 0.75, good: 0.6, happy: 0.7, nice: 0.55, cool: 0.55, beautiful: 0.7, stunning: 0.75, best: 0.75,
  win: 0.6, wins: 0.6, useful: 0.55, smooth: 0.6, easy: 0.55, fast: 0.5, clean: 0.5, iconic: 0.8, legendary: 0.9,
  genius: 0.9, wow: 0.7, recommend: 0.6, favorite: 0.7, slay: 0.85, based: 0.5, hype: 0.6, viral: 0.5,
  // FR
  adore: 1, genial: 0.9, incroyable: 0.95, magnifique: 0.85, parfait: 0.9, top: 0.7, super: 0.7, bien: 0.45,
  bon: 0.5, beau: 0.65, belle: 0.65, ouf: 0.8, dingue: 0.8, masterclass: 0.9, pepite: 0.85, kiffe: 0.85,
  kif: 0.8, merci: 0.5, bravo: 0.75, sublime: 0.85, enorme: 0.75, lourd: 0.7, frais: 0.5,
  efficace: 0.6, facile: 0.5, rapide: 0.5, inspirant: 0.7, puissant: 0.7, reussite: 0.7, fier: 0.65, fiere: 0.65,
};

const NEG: Record<string, number> = {
  hate: 1, terrible: 0.95, awful: 0.95, horrible: 0.95, worst: 1, disgusting: 0.95, scam: 1, fraud: 1,
  bad: 0.65, poor: 0.6, broken: 0.75, bug: 0.5, buggy: 0.65, slow: 0.5, expensive: 0.45, overrated: 0.6,
  boring: 0.55, cringe: 0.75, fake: 0.75, flop: 0.75, mid: 0.45, trash: 0.85, sad: 0.6, angry: 0.7,
  disappointed: 0.7, disappointing: 0.7, fail: 0.65, failed: 0.65, problem: 0.45, issue: 0.4, lawsuit: 0.7,
  drama: 0.5, toxic: 0.8, ratio: 0.4, dead: 0.5, ban: 0.55, banned: 0.6, leak: 0.45, crash: 0.6,
  // FR
  nul: 0.8, nulle: 0.8, deteste: 1, arnaque: 1, decu: 0.7, decue: 0.7, decevant: 0.7,
  cher: 0.4, lent: 0.5, bof: 0.4, genant: 0.7, malaise: 0.65, triste: 0.6, colere: 0.7,
  pire: 0.9, catastrophe: 0.9, honte: 0.75, faux: 0.5, panne: 0.6, probleme: 0.45, ennuyeux: 0.55, relou: 0.55,
};

const AMP: Record<string, number> = {
  very: 1.5, really: 1.4, so: 1.3, extremely: 1.8, super: 1.4, totally: 1.4, absolutely: 1.6, insanely: 1.7,
  tres: 1.5, trop: 1.4, vraiment: 1.4, grave: 1.4, carrement: 1.5, hyper: 1.5, ultra: 1.6, completement: 1.5,
};
const DIM: Record<string, number> = {
  slightly: 0.5, somewhat: 0.6, kinda: 0.6, "kind": 0.7, bit: 0.6, barely: 0.4, peu: 0.6, assez: 0.8, plutot: 0.75,
};
const NEGATORS = new Set(["not", "no", "never", "dont", "don't", "isnt", "isn't", "wasnt", "nothing", "ne", "pas", "jamais", "aucun", "rien", "sans"]);

const EMOJI_POS = /[\u{1F525}\u{1F60D}\u{1F929}\u{1F64C}\u{1F4AF}\u{2764}\u{1F970}\u{1F44F}\u{2728}\u{1F680}\u{1F60E}\u{1F451}]/gu;
const EMOJI_NEG = /[\u{1F621}\u{1F620}\u{1F92C}\u{1F44E}\u{1F622}\u{1F62D}\u{1F92E}\u{1F480}\u{1F644}\u{1F612}]/gu;

export function analyzeSentiment(text: string): SentimentResult {
  const toks = tokens(text);
  let pos = 0;
  let neg = 0;
  let hits = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    let w = POS[t] ?? 0;
    let polarity = 1;
    if (!w) {
      w = NEG[t] ?? 0;
      polarity = -1;
    }
    if (!w) continue;
    hits++;
    // modifiers in a 2-token window before the word
    for (let j = Math.max(0, i - 2); j < i; j++) {
      const m = toks[j];
      if (AMP[m]) w *= AMP[m];
      if (DIM[m]) w *= DIM[m];
    }
    // negation in a 3-token window (FR "ne ... pas" spans the word, so also look 1 ahead)
    const win = toks.slice(Math.max(0, i - 3), i);
    if (win.some((x) => NEGATORS.has(x)) || toks[i + 1] === "pas") polarity *= -0.8;
    if (polarity > 0) pos += w * polarity;
    else neg += w * -polarity;
  }
  pos += (text.match(EMOJI_POS)?.length ?? 0) * 0.6;
  neg += (text.match(EMOJI_NEG)?.length ?? 0) * 0.6;
  const excl = Math.min(3, (text.match(/!/g) ?? []).length);
  const raw = pos - neg;
  const intensity = 1 + excl * 0.1;
  const score = Math.tanh((raw * intensity) / 2.2);
  const confidence = Math.min(1, 0.25 + hits * 0.15 + Math.abs(score) * 0.4);
  const label = score > 0.12 ? "positive" : score < -0.12 ? "negative" : "neutral";
  return { score: Math.round(score * 1000) / 1000, label, confidence: Math.round(confidence * 100) / 100 };
}


