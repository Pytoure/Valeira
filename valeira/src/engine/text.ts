/** Shared text helpers: accent folding, tokenization, stopwords (FR + EN). */

export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const STOP = new Set(
  (
    "the a an and or but of to in on for with is are was were be been it this that these those i you he she we they " +
    "my your our their me him her them as at by from up out so if not no just can will would should could have has had do does did " +
    "what who how why when where which there here than then too very really about into over more most some any all its it's im i'm " +
    "le la les un une des du de et ou mais donc or ni car ce cet cette ces je tu il elle on nous vous ils elles mon ma mes ton ta tes " +
    "son sa ses notre nos votre vos leur leurs que qui quoi dont ou est sont etait etre avoir a ai as avons avez ont pas ne plus moins " +
    "tres trop bien pour par sur sous dans avec sans chez en y au aux se sa c ca ce l d j n qu s t m via " +
    "completement vraiment honnetement totalement juste tout tous toute toutes fait faire va vont etre jamais rien " +
    "c'est j'ai j'en n'est qu'il d'un d'une can't it's i'm don't won't that's here's " +
    "honestly kinda right now thing things year here getting gets got going make made one also even still lol"
  ).split(/\s+/),
);

export function tokens(text: string): string[] {
  return fold(text)
    .replace(/https?:\/\/\S+/g, " ")
    .split(/[^a-z0-9#@']+/)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

export function contentTokens(text: string): string[] {
  return tokens(text).filter((t) => t.length > 2 && !STOP.has(t) && !/^\d+$/.test(t));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Deterministic PRNG (mulberry32) seeded from a string. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Map folded tokens back to their most frequent original spelling (keeps accents for display). */
export function displayForms(texts: string[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const t of texts) {
    for (const raw of t.split(/[^\p{L}\p{N}#@']+/u)) {
      const w = raw.replace(/^'+|'+$/g, "");
      if (!w) continue;
      const k = fold(w);
      const m = counts.get(k) ?? new Map<string, number>();
      const lw = w.toLowerCase();
      m.set(lw, (m.get(lw) ?? 0) + 1);
      counts.set(k, m);
    }
  }
  const out = new Map<string, string>();
  for (const [k, m] of counts) out.set(k, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  return out;
}
