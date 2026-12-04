/**
 * Live, keyless, public sources (server-side only). Approach borrowed from
 * last30days-skill (reddit_keyless.py, hackernews.py): public JSON endpoints,
 * no login, short timeouts, failure never breaks the scan.
 * Only public posts about a topic are collected — never private data.
 */
import type { Signal } from "./types";

const UA = "valeira-oracle/0.1 (+https://github.com/pytoure/valeira)";

async function getJson(url: string, ms = 4500): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

interface HnHit { objectID: string; title?: string; story_title?: string; comment_text?: string; author: string; points?: number; num_comments?: number; created_at_i: number; url?: string }

export async function fetchHackerNews(q: string): Promise<Signal[]> {
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const data = (await getJson(
    `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=30&numericFilters=created_at_i>${since}`,
  )) as { hits: HnHit[] };
  return data.hits.map((h) => ({
    id: `hn-${h.objectID}`,
    platform: "hackernews" as const,
    author: h.author,
    text: h.title ?? h.story_title ?? "",
    url: `https://news.ycombinator.com/item?id=${h.objectID}`,
    ts: h.created_at_i * 1000,
    metrics: { likes: h.points ?? 0, comments: h.num_comments ?? 0, shares: 0, views: (h.points ?? 0) * 40 },
    live: true,
  }));
}

interface RedditChild { data: { id: string; title: string; selftext?: string; author: string; ups: number; num_comments: number; created_utc: number; permalink: string } }

export async function fetchReddit(q: string): Promise<Signal[]> {
  const data = (await getJson(
    `https://www.reddit.com/search.json?q=${encodeURIComponent(q)}&sort=relevance&t=month&limit=40`,
  )) as { data: { children: RedditChild[] } };
  return data.data.children.map(({ data: d }) => ({
    id: `rd-${d.id}`,
    platform: "reddit" as const,
    author: "u/" + d.author,
    text: [d.title, (d.selftext ?? "").slice(0, 280)].filter(Boolean).join(" — "),
    url: `https://www.reddit.com${d.permalink}`,
    ts: d.created_utc * 1000,
    metrics: { likes: d.ups, comments: d.num_comments, shares: 0, views: d.ups * 25 },
    live: true,
  }));
}

export const LIVE_SOURCES: { name: string; fetch: (q: string) => Promise<Signal[]> }[] = [
  { name: "Hacker News", fetch: fetchHackerNews },
  { name: "Reddit", fetch: fetchReddit },
];
