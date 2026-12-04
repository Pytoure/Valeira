import type { SocialPlatformKey } from './PipelineTimeline';
import type { GraphNode, GraphEdge } from './types';
import type {
  EvidenceItem,
  IconKey,
  PerfApiEntry,
  PerfSummary,
  PipelineStep,
  ReferenceToken,
  SentimentLabel,
  Session,
  SocialCard,
  StepDurationsMs,
  TraceEventRow,
} from './terminal-types';

export function hasObjectKeys(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value as Record<string, unknown>).length);
}

export function preferNonEmptyArray<T>(primary: T[] | undefined, fallback: T[] | undefined): T[] {
  if (Array.isArray(primary) && primary.length > 0) return primary;
  if (Array.isArray(fallback) && fallback.length > 0) return fallback;
  if (Array.isArray(primary)) return primary;
  if (Array.isArray(fallback)) return fallback;
  return [];
}

export function preferNonEmptyMap(
  primary: { nodes?: GraphNode[]; edges?: GraphEdge[] } | undefined,
  fallback: { nodes?: GraphNode[]; edges?: GraphEdge[] } | undefined,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const primaryNodes = Array.isArray(primary?.nodes) ? primary.nodes : [];
  const primaryEdges = Array.isArray(primary?.edges) ? primary.edges : [];
  const fallbackNodes = Array.isArray(fallback?.nodes) ? fallback.nodes : [];
  const fallbackEdges = Array.isArray(fallback?.edges) ? fallback.edges : [];

  return {
    nodes: primaryNodes.length > 0 ? primaryNodes : fallbackNodes,
    edges: primaryEdges.length > 0 ? primaryEdges : fallbackEdges,
  };
}

export function socialPlatformLabel(platform: SocialPlatformKey) {
  if (platform === 'x') return 'X';
  if (platform === 'linkedin') return 'LinkedIn';
  return 'Reddit';
}

export function isLowSignalNarrativeLabel(label: string) {
  const v = String(label || '').trim().toLowerCase();
  if (!v) return false;
  if (v === 'general noise') return true;
  if (/^secondary narrative\s*\d+$/i.test(v)) return true;
  if (/^narrative\s*\d+$/i.test(v)) return true;
  if (v === 'noise') return true;
  return false;
}

export function pruneLowSignalNarrativesFromMap(nodes: GraphNode[], edges: GraphEdge[]) {
  if (!nodes.length) return { nodes, edges };
  const entityNodes = nodes.filter((node) => node.type === 'entity');
  if (!entityNodes.length) return { nodes, edges };

  const keepEntityIds = new Set(
    entityNodes
      .filter((node) => !isLowSignalNarrativeLabel(node.label))
      .map((node) => String(node.id)),
  );
  // Keep low-signal narratives if they are all we have for this run/filter.
  if (!keepEntityIds.size) return { nodes, edges };

  const blockedEntityIds = new Set(
    entityNodes
      .filter((node) => !keepEntityIds.has(String(node.id)))
      .map((node) => String(node.id)),
  );
  if (!blockedEntityIds.size) return { nodes, edges };

  const keptNodes = nodes.filter((node) => !blockedEntityIds.has(String(node.id)));
  const keptNodeIds = new Set(keptNodes.map((node) => String(node.id)));
  const keptEdges = edges.filter(
    (edge) => keptNodeIds.has(String(edge.from)) && keptNodeIds.has(String(edge.to)),
  );

  if (!keptNodes.length) return { nodes, edges };
  return { nodes: keptNodes, edges: keptEdges };
}

export function normalizePipelineStep(raw: string): PipelineStep {
  if (raw === 'idle') return 'idle';
  if (raw === 'plan') return 'plan';
  if (raw === 'search') return 'search';
  if (raw === 'collect') return 'collect';
  if (raw === 'rank') return 'rank';
  if (raw === 'analyze_posts') return 'analyze_posts';
  if (raw === 'synthesize_narratives') return 'synthesize_narratives';
  if (raw === 'compose_brief') return 'compose_brief';
  if (raw === 'render') return 'render';
  if (raw === 'ready') return 'ready';

  // Backward compatibility with previous pipeline labels.
  if (raw === 'scrape') return 'collect';
  if (raw === 'extract') return 'collect';
  if (raw === 'link') return 'analyze_posts';
  if (raw === 'cluster') return 'synthesize_narratives';

  return 'ready';
}

export function compactPlatformCounts(value: unknown) {
  if (!value || typeof value !== 'object') return '';
  const src = value as Record<string, unknown>;
  const pairs: Array<[string, number]> = [
    ['r', Number(src.reddit || 0)],
    ['x', Number(src.x || 0)],
    ['li', Number(src.linkedin || 0)],
  ];
  const parts = pairs.filter(([, n]) => Number.isFinite(n) && n > 0);
  if (!parts.length) return '';
  return parts.map(([k, n]) => `${k}:${n}`).join(' ');
}

export function elapsedLabelFromPayload(payload: any): string {
  const secRaw =
    typeof payload?.elapsedSec === 'number'
      ? payload.elapsedSec
      : typeof payload?.elapsedMs === 'number'
        ? payload.elapsedMs / 1000
        : null;
  if (typeof secRaw !== 'number' || !Number.isFinite(secRaw) || secRaw < 0) return '';
  return `t+${secRaw.toFixed(1)}s`;
}

export const now = () => Date.now();

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function domainFromUrl(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

export function platformFromUrl(rawUrl: string): 'reddit' | 'x' | 'linkedin' | 'other' {
  const domain = domainFromUrl(rawUrl).toLowerCase();
  if (domain.endsWith('reddit.com')) return 'reddit';
  if (domain.endsWith('x.com') || domain.endsWith('twitter.com')) return 'x';
  if (domain.endsWith('linkedin.com')) return 'linkedin';
  return 'other';
}

export function shortenText(raw: string, max = 180) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 3)).trimEnd()}...`;
}

export function normalizeKeywordLabel(raw: string) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

export function asFiniteNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function formatElapsedMs(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  if (safe < 1000) return `${safe}ms`;
  if (safe < 60_000) return `${(safe / 1000).toFixed(1)}s`;
  const mins = Math.floor(safe / 60_000);
  const rem = safe - mins * 60_000;
  return `${mins}m ${(rem / 1000).toFixed(1)}s`;
}

export function normalizePerfSummary(raw: unknown): PerfSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const totalMs = asFiniteNumber(src.totalMs);
  if (!totalMs) return null;

  const stepDurationsSrc =
    src.stepDurationsMs && typeof src.stepDurationsMs === 'object'
      ? (src.stepDurationsMs as Record<string, unknown>)
      : {};
  const stepDurationsMs = Object.fromEntries(
    Object.entries(stepDurationsSrc)
      .map(([k, v]): [string, number] => [String(k), asFiniteNumber(v)])
      .filter(([, v]) => v > 0),
  ) as Record<string, number>;

  const apiSrc = Array.isArray(src.api) ? src.api : [];
  const api: PerfApiEntry[] = apiSrc
    .map((row) => {
      const r = (row || {}) as Record<string, unknown>;
      return {
        name: String(r.name || 'api'),
        calls: Math.max(0, Math.round(asFiniteNumber(r.calls))),
        totalMs: asFiniteNumber(r.totalMs),
        avgMs: asFiniteNumber(r.avgMs),
        failures: Math.max(0, Math.round(asFiniteNumber(r.failures))),
      };
    })
    .filter((r) => r.totalMs > 0)
    .sort((a, b) => b.totalMs - a.totalMs);

  return {
    status: String(src.status || 'unknown'),
    totalMs,
    generatedAt: asFiniteNumber(src.generatedAt),
    marksStored: Math.max(0, Math.round(asFiniteNumber(src.marksStored))),
    stepDurationsMs,
    api,
  };
}

export function normalizeStepDurations(raw: unknown): StepDurationsMs {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: StepDurationsMs = {};
  for (const [key, value] of Object.entries(src)) {
    const step = normalizePipelineStep(String(key || ''));
    if (step === 'idle') continue;
    const ms = asFiniteNumber(value);
    if (ms <= 0) continue;
    out[step] = (out[step] || 0) + ms;
  }
  return out;
}

export function stepDurationsFromTraceEvents(events: TraceEventRow[]): StepDurationsMs {
  const out: StepDurationsMs = {};
  for (const ev of events || []) {
    if (ev.type !== 'perf.mark') continue;
    const payload = ev.payload;
    if (!payload || typeof payload !== 'object') continue;
    const phase = String((payload as Record<string, unknown>).phase || '');
    if (phase !== 'step') continue;
    const step = normalizePipelineStep(String((payload as Record<string, unknown>).name || ''));
    if (step === 'idle') continue;
    const ms = asFiniteNumber((payload as Record<string, unknown>).ms);
    if (ms <= 0) continue;
    out[step] = (out[step] || 0) + ms;
  }
  return out;
}

export function toneForTag(tag: string): 'neutral' | 'blue' | 'orange' | 'teal' {
  const t = String(tag || '').toLowerCase();
  if (!t) return 'neutral';
  if (/(fed|rates?|yield|treasury|cpi|inflation|macro|dxy|dollar|gold|xau|oil|wti|brent)/.test(t)) return 'blue';
  if (/(etf|sec|regulat|lawsuit|policy|approval|ban|sanction)/.test(t)) return 'orange';
  if (/(flow|liquidity|volume|derivatives|funding|miners?|spillover|correlat|co[_-]?move)/.test(t)) return 'teal';
  if (/(rumou?r|unverified|speculation)/.test(t)) return 'orange';
  return 'neutral';
}

export function sanitizeExcerpt(raw: string) {
  let s = String(raw || '').trim();
  if (!s) return '';

  s = s.replace(/\r\n/g, '\n');
  s = s.replace(/```[\s\S]*?```/g, '\n');
  s = s.replace(/!\[[^\]]*]\([^)]*\)/g, ' ');
  s = s.replace(/\[([^\]]{0,220})]\(([^)]+)\)/g, (_, label) => String(label || '').trim());
  s = s.replace(/\[\s*]\([^)]+\)/g, ' ');
  s = s.replace(/[*_`>#]/g, ' ');

  s = s
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

  const lines = s.split('\n').map((l) => l.trim()).filter(Boolean);
  const best =
    lines.find((l) => l.length >= 90 && /[.!?]/.test(l)) ||
    lines.find((l) => l.length >= 140) ||
    lines[0] ||
    '';
  return best.replace(/\s+/g, ' ').trim();
}

export function normalizeToken(raw: string) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeSlugToken(raw: string) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '');
}

export function topicSlugCandidates(topic: string) {
  const tokens = normalizeToken(topic)
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 5);
  if (!tokens.length) return [];

  const out = new Set<string>();
  out.add(normalizeSlugToken(tokens[0] || ''));
  if (tokens.length >= 2) {
    out.add(normalizeSlugToken(`${tokens[0]}${tokens[1]}`));
    out.add(normalizeSlugToken(`${tokens[0]}${tokens[1]}${tokens[2] || ''}`));
  }
  for (const t of tokens) out.add(normalizeSlugToken(t));

  return Array.from(out).filter((s) => s.length >= 3).slice(0, 10);
}

export function inferSelfPostHandle(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const seg = u.pathname.split('/').filter(Boolean);
    if (!seg.length) return '';

    if (/(^|\.)x\.com$/.test(host) || /(^|\.)twitter\.com$/.test(host)) {
      const blocked = new Set(['search', 'home', 'explore', 'i', 'settings', 'messages', 'compose']);
      const handle = normalizeSlugToken(seg[0] || '');
      if (!handle || blocked.has(handle)) return '';
      return handle;
    }

    if (/(^|\.)linkedin\.com$/.test(host)) {
      if ((seg[0] || '').toLowerCase() === 'company') {
        return normalizeSlugToken(seg[1] || '');
      }
      if ((seg[0] || '').toLowerCase() === 'posts') {
        const head = String(seg[1] || '').split('_')[0] || '';
        return normalizeSlugToken(head);
      }
      return '';
    }

    if (/(^|\.)reddit\.com$/.test(host)) {
      const head = (seg[0] || '').toLowerCase();
      if (head === 'u' || head === 'user') return normalizeSlugToken(seg[1] || '');
      return '';
    }

    return '';
  } catch {
    return '';
  }
}

export function isLikelySelfPost(rawUrl: string, topicSlugs: string[]) {
  if (!topicSlugs.length) return false;
  const handle = inferSelfPostHandle(rawUrl);
  if (!handle) return false;
  return topicSlugs.some((slug) => {
    if (!slug) return false;
    if (handle === slug) return true;
    if (slug.length >= 5 && handle.includes(slug)) return true;
    if (handle.length >= 6 && slug.includes(handle)) return true;
    return false;
  });
}

export function parseReferenceTokens(content: string): ReferenceToken[] {
  const out: ReferenceToken[] = [];
  const re = /\[([^\]]{1,64})\]/g;
  for (let m = re.exec(content); m; m = re.exec(content)) {
    const token = (m[1] || '').trim();
    if (!token) continue;
    if (/^ev_[a-z0-9_:-]+$/i.test(token)) out.push({ kind: 'evidence', id: token });
    else if (/^n_[a-z0-9_:-]+$/i.test(token)) out.push({ kind: 'node', id: token });
    else if (/^[a-z][a-z0-9_-]{1,30}$/i.test(token)) out.push({ kind: 'tag', id: token });
  }
  return out;
}

export async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      el.style.top = '0';
      document.body.appendChild(el);
      el.focus();
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

export function uniqueTagsFromSession(session: Session | null): string[] {
  if (!session) return [];
  const tags = new Set<string>();
  for (const t of session.tape || []) {
    for (const raw of t.tags || []) {
      const v = String(raw || '').trim();
      if (v) tags.add(v);
    }
  }
  for (const e of session.evidence || []) {
    for (const raw of e.aiSummary?.catalysts || []) {
      const v = String(raw || '').trim();
      if (v) tags.add(v);
    }
  }
  return Array.from(tags).slice(0, 22);
}

export function buildSeries(startAt: number): { y: number[]; t: number[] } {
  const points = 120; // 24h @ 12m
  const y: number[] = [];
  const t: number[] = [];
  let p = 100;
  for (let i = 0; i < points; i += 1) {
    const ts = startAt - (points - 1 - i) * 12 * 60_000;
    t.push(ts);
    const drift = Math.sin(i / 11) * 0.32 + Math.cos(i / 8) * 0.2;
    const noise = (Math.random() - 0.5) * 0.8;
    p = Math.max(74, Math.min(132, p + drift + noise));
    y.push(Number(p.toFixed(2)));
  }
  return { y, t };
}

export function guessTopicFromQuery(input: string): string | null {
  const s = input.trim();
  if (!s) return null;

  const lower = s.toLowerCase();
  if (/\bbright\s*data\b/.test(lower)) return 'Bright Data';
  if (/\bapify\b/.test(lower)) return 'Apify';
  if (/\boxylabs\b/.test(lower)) return 'Oxylabs';
  if (/\bzyte\b/.test(lower)) return 'Zyte';
  if (/\bscrapingbee\b/.test(lower)) return 'ScrapingBee';
  if (/\bproxy\b/.test(lower)) return 'Proxy tools';
  if (/\bweb scraping\b/.test(lower)) return 'Web scraping tools';

  return null;
}

export function isUuid(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

export function socialPlatformDisplay(platform: SocialCard['platform']) {
  if (platform === 'x') return 'X';
  if (platform === 'linkedin') return 'LinkedIn';
  if (platform === 'reddit') return 'Reddit';
  return 'Web';
}

export function buildSentimentReadout({
  sentiment,
  count,
  percent,
  themeLabel,
  platformLabel,
}: {
  sentiment: SentimentLabel;
  count: number;
  percent: number;
  themeLabel?: string | null;
  platformLabel?: string | null;
}) {
  const sample = `${count} posts`;
  const share = `${percent.toFixed(1)}% of visible coverage`;
  const theme = themeLabel || 'the main discussion theme';
  const platform = platformLabel || 'the main source channel';

  if (sentiment === 'positive') {
    return `${share} is positive (${sample}), led by ${theme} and strongest on ${platform}.`;
  }
  if (sentiment === 'negative') {
    return `${share} is negative (${sample}), with complaints clustering around ${theme} on ${platform}.`;
  }
  if (sentiment === 'mixed') {
    return `${share} is mixed (${sample}), where users praise parts of the product but still push back on ${theme}, especially on ${platform}.`;
  }
  return `${share} is neutral (${sample}), meaning most mentions reference ${theme} without strong praise or criticism, mostly on ${platform}.`;
}

export function buildSentimentActions({
  sentiment,
  themeLabel,
  platformLabel,
}: {
  sentiment: SentimentLabel;
  themeLabel?: string | null;
  platformLabel?: string | null;
}) {
  const theme = themeLabel || 'the main theme';
  const platform = platformLabel || 'the dominant platform';

  if (sentiment === 'positive') {
    return [
      `Reuse the strongest ${theme} proof points in product marketing and launch messaging.`,
      `Capture 2-3 source posts from ${platform} as evidence for sales, onboarding, or roadmap updates.`,
      `Watch whether praise around ${theme} stays broad-based or is isolated to one channel.`,
    ];
  }
  if (sentiment === 'negative') {
    return [
      `Assign one owner to review the top ${theme} complaints on ${platform} and respond with specifics.`,
      `Turn the recurring ${theme} evidence into a fix list or public clarification, not a generic response.`,
      `Re-run the scan after the next update and check whether ${theme} remains the main negative trigger.`,
    ];
  }
  if (sentiment === 'mixed') {
    return [
      `Separate what users like from what still blocks them around ${theme}; do not message them as one story.`,
      `Use posts from ${platform} to identify which promise lands and which experience still breaks trust.`,
      `Prioritize changes that convert mixed reactions on ${theme} into clearly positive evidence.`,
    ];
  }
  return [
    `Clarify positioning around ${theme} with concrete examples, not generic copy.`,
    `Use ${platform} posts to see whether neutral mentions are awareness-only or early buying intent.`,
    `Track whether the next run shifts ${theme} mentions toward positive or negative after messaging changes.`,
  ];
}
