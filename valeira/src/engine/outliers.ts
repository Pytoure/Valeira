/**
 * Outlier detection against a creator's own baseline.
 * Method from social-media-research-skills/outlier-post-finder: compare each
 * post to the account's median, not to the platform. We use a robust z-score
 * (median + MAD) so one mega-viral post doesn't hide the others.
 */
import { median } from "./text";

export interface PostPerf {
  id: string;
  text: string;
  views: number;
  ts?: number;
}

export interface Outlier extends PostPerf {
  multiplier: number; // views / median
  z: number; // robust z-score
  tier: "nova" | "rising" | "baseline" | "dim";
}

export function findOutliers(posts: PostPerf[]): { baseline: number; posts: Outlier[] } {
  const views = posts.map((p) => Math.max(0, p.views));
  const logs = views.map((v) => Math.log1p(v));
  const med = median(views);
  const logMed = median(logs);
  const mad = median(logs.map((l) => Math.abs(l - logMed))) || 0.25;
  const out = posts.map((p, i): Outlier => {
    const z = (0.6745 * (logs[i] - logMed)) / mad;
    const multiplier = med > 0 ? p.views / med : 1;
    const tier = z >= 2 || multiplier >= 3 ? "nova" : z >= 1 || multiplier >= 1.6 ? "rising" : z <= -1.2 ? "dim" : "baseline";
    return { ...p, z: Math.round(z * 100) / 100, multiplier: Math.round(multiplier * 10) / 10, tier };
  });
  return { baseline: med, posts: out.sort((a, b) => b.multiplier - a.multiplier) };
}
