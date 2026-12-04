import { describe, expect, it } from "vitest";
import { analyzeSentiment } from "./sentiment";
import { analyzeEmotion } from "./emotion";
import { rrfFuse } from "./fusion";
import { findOutliers } from "./outliers";
import { analyzeHook } from "./hooks";
import { buildAura, demoCreatorPosts, parsePosts } from "./aura";
import { buildReport, analyzeSignals } from "./oracle";
import { simulateSignals } from "./simulate";

const NOW = Date.UTC(2026, 11, 4, 12);

describe("sentiment", () => {
  it("reads positive and negative in FR and EN", () => {
    expect(analyzeSentiment("C'est vraiment incroyable, je kiffe 🔥").label).toBe("positive");
    expect(analyzeSentiment("this is the worst scam ever").label).toBe("negative");
  });
  it("handles negation", () => {
    expect(analyzeSentiment("this is not good").score).toBeLessThan(0);
    expect(analyzeSentiment("ce n'est pas nul").score).toBeGreaterThan(0);
  });
  it("is neutral on plain text", () => {
    expect(analyzeSentiment("le train part à 8h").label).toBe("neutral");
  });
});

describe("emotion", () => {
  it("detects anger and anticipation", () => {
    expect(analyzeEmotion("je suis furieux, c'est un scandale 😡").primary).toBe("anger");
    expect(analyzeEmotion("le teaser est sorti, j'ai hâte").primary).toBe("anticipation");
  });
});

describe("RRF fusion", () => {
  it("normalizes to 1 at the top and ranks the dominant signal first", () => {
    const sigs = analyzeSignals(simulateSignals("test", 30, NOW), "test", NOW);
    const fused = rrfFuse(sigs);
    expect(Math.max(...fused.values())).toBeCloseTo(1);
    expect(sigs[0].score).toBeGreaterThanOrEqual(sigs[sigs.length - 1].score);
  });
});

describe("outliers", () => {
  it("flags a post far above baseline as nova", () => {
    const posts = [1000, 1200, 900, 1100, 950, 15000].map((v, i) => ({ id: `${i}`, text: "x", views: v }));
    const { posts: out, baseline } = findOutliers(posts);
    expect(baseline).toBeGreaterThan(900);
    expect(out[0].views).toBe(15000);
    expect(out[0].tier).toBe("nova");
  });
});

describe("hooks", () => {
  it("scores a strong hook above a weak one", () => {
    const strong = analyzeHook("Personne ne te dit ça : 3 erreurs qui tuent tes vues. Dis-moi en commentaire");
    const weak = analyzeHook("petit vlog tranquille du dimanche après-midi avec des amis à la plage");
    expect(strong.score).toBeGreaterThan(weak.score);
    expect(strong.variants.length).toBe(5);
  });
});

describe("aura", () => {
  it("parses '12.5k | text' lines", () => {
    const p = parsePosts("12.5k | hello\n300 ; world\njust text");
    expect(p.map((x) => x.views)).toEqual([12500, 300, 0]);
  });
  it("builds a flattering but bounded score", () => {
    const a = buildAura(demoCreatorPosts("seed"));
    expect(a.score).toBeGreaterThanOrEqual(42);
    expect(a.score).toBeLessThanOrEqual(99);
    expect(a.axes).toHaveLength(6);
    expect(a.heat).toHaveLength(7);
  });
});

describe("oracle", () => {
  it("is deterministic for the same query and time", () => {
    const a = buildReport("Paris 2026", simulateSignals("Paris 2026", 60, NOW), "simulation", [], NOW);
    const b = buildReport("Paris 2026", simulateSignals("Paris 2026", 60, NOW), "simulation", [], NOW);
    expect(a.hypeIndex).toBe(b.hypeIndex);
    expect(a.narratives.map((n) => n.title)).toEqual(b.narratives.map((n) => n.title));
  });
  it("produces narratives, momentum with forecast, and a prophecy", () => {
    const r = buildReport("Tesla", simulateSignals("Tesla", 72, NOW), "simulation", [], NOW);
    expect(r.narratives.length).toBeGreaterThan(0);
    expect(r.momentum.some((m) => m.forecast)).toBe(true);
    expect(r.hypeIndex).toBeGreaterThanOrEqual(0);
    expect(r.hypeIndex).toBeLessThanOrEqual(100);
    expect(r.prophecy).toContain("Tesla");
  });
});
