import 'server-only';

import { brightDataSerpZone, env } from '@/lib/env';

export type SerpResult = {
  title: string;
  url: string;
  snippet?: string;
  publishedAt?: number;
  queryKeyword?: string;
  queryKeywords?: string[];
};

type SerpFormat = 'light_json_google' | 'full_json_google' | 'markdown';

const BRIGHTDATA_HTTP_TIMEOUT_MS = Math.max(
  8_000,
  Number(process.env.BRIGHTDATA_HTTP_TIMEOUT_MS || 30_000) || 30_000,
);

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = BRIGHTDATA_HTTP_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeSerpUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    if (/(^|\.)google\./i.test(url.hostname) && url.pathname === '/url') {
      const target = url.searchParams.get('url') || url.searchParams.get('q') || '';
      if (target && /^https?:\/\//i.test(target)) return normalizeSerpUrl(target);
    }

    url.hash = '';
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'].forEach((key) =>
      url.searchParams.delete(key),
    );
    return url.toString();
  } catch {
    return rawUrl;
  }
}

function parseSerpMarkdown(markdown: string): SerpResult[] {
  const out: SerpResult[] = [];
  const seen = new Set<string>();
  const linkPattern = /\[([^\]]{1,220})\]\((https?:\/\/[^)]+)\)/g;

  for (let match = linkPattern.exec(markdown); match; match = linkPattern.exec(markdown)) {
    const title = (match[1] || '').trim();
    const url = normalizeSerpUrl((match[2] || '').trim());
    if (!url || seen.has(url)) continue;
    seen.add(url);

    const tail = markdown.slice(match.index + match[0].length, match.index + match[0].length + 240);
    const snippet = tail.replace(/^[\s\-–—:]+/, '').split('\n')[0]?.trim();
    out.push({ title: title || url, url, snippet: snippet || undefined });
  }

  return out;
}

function asResults(items: Array<{ title?: unknown; url?: unknown; link?: unknown; snippet?: unknown; description?: unknown }>) {
  const out: SerpResult[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const url = normalizeSerpUrl(String(item.url || item.link || '').trim());
    if (!url || !url.startsWith('http') || seen.has(url)) continue;
    seen.add(url);
    out.push({
      title: String(item.title || '').trim() || url,
      url,
      snippet: String(item.snippet || item.description || '').trim() || undefined,
    });
  }

  return out;
}

function parseSerpJson(raw: unknown): SerpResult[] {
  if (!raw || typeof raw !== 'object') return [];
  const value = raw as Record<string, unknown>;

  if (Array.isArray(value.organic_results)) return asResults(value.organic_results as Array<Record<string, unknown>>);
  if (Array.isArray(value.organic)) return asResults(value.organic as Array<Record<string, unknown>>);
  if (Array.isArray(value.news_results)) return asResults(value.news_results as Array<Record<string, unknown>>);
  if (Array.isArray(value.top_stories)) return asResults(value.top_stories as Array<Record<string, unknown>>);
  if (Array.isArray(value.results)) return asResults(value.results as Array<Record<string, unknown>>);

  if (Array.isArray(raw)) return asResults(raw as Array<Record<string, unknown>>);
  if (value.results && typeof value.results === 'object') {
    const nested = value.results as Record<string, unknown>;
    if (Array.isArray(nested.organic)) return asResults(nested.organic as Array<Record<string, unknown>>);
    if (Array.isArray(nested.organic_results)) return asResults(nested.organic_results as Array<Record<string, unknown>>);
    if (Array.isArray(nested.news_results)) return asResults(nested.news_results as Array<Record<string, unknown>>);
  }

  return [];
}

export async function searchGoogleSerp({
  query,
  format = 'light_json_google',
  vertical = 'web',
  recency,
  start,
  num,
  timeoutMs,
}: {
  query: string;
  format?: SerpFormat;
  vertical?: 'web' | 'news';
  recency?: 'h' | 'd' | 'w' | 'm' | 'y' | '';
  start?: number;
  num?: number;
  timeoutMs?: number;
}): Promise<SerpResult[]> {
  if (!env.brightdata.token) throw new Error('Bright Data token not configured');

  const q = query.trim();
  if (!q) return [];

  const safeNum = Math.max(10, Math.min(100, Number(num || 10) || 10));
  const safeStart = Math.max(0, Number(start || 0) || 0);
  const tbm = vertical === 'news' ? '&tbm=nws' : '';
  const tbs = recency ? `&tbs=qdr:${recency}` : '';
  const startParam = safeStart > 0 ? `&start=${safeStart}` : '';
  const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(q)}&hl=en&gl=us&num=${safeNum}${startParam}${tbm}${tbs}`;

  const dataFormat =
    format === 'full_json_google' ? 'parsed' : format === 'light_json_google' ? 'parsed_light' : 'markdown';

  const response = await fetchWithTimeout(
    'https://api.brightdata.com/request',
    {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.brightdata.token}`,
        'user-agent': 'eye-data/request',
      },
      body: JSON.stringify({
        url: googleUrl,
        zone: brightDataSerpZone(),
        format: 'raw',
        data_format: dataFormat,
      }),
    },
    timeoutMs,
  );

  const text = await response.text();
  if (!response.ok) {
    const snippet = text.length > 900 ? `${text.slice(0, 900)}...` : text;
    throw new Error(`Bright Data SERP failed (${response.status}): ${snippet}`);
  }

  if (dataFormat !== 'markdown') {
    try {
      const parsed = parseSerpJson(JSON.parse(text));
      if (parsed.length) return parsed;
    } catch {
      // Fall through to markdown parsing.
    }
  }

  return parseSerpMarkdown(text);
}
