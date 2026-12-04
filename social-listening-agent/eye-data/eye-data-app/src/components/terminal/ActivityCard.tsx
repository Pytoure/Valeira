'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  FileText,
  LayoutDashboard,
  Search,
  Sparkles,
  Telescope,
  TriangleAlert,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type {
  PipelineStep,
  PlanEvent,
  SearchEvent,
  PlatformSearchProgress,
  SocialPlatformKey,
} from '@/components/terminal/PipelineTimeline';

type StageKey = Exclude<PipelineStep, 'idle' | 'ready'>;
type StageStatus = 'pending' | 'active' | 'done';

export type QueueItemState = 'queued' | 'running' | 'done' | 'failed';

export type QueryQueueItem = {
  query: string;
  state: QueueItemState;
  added?: number;
  foundTotal?: number;
};

export type ScrapeQueueItem = {
  url: string;
  state: QueueItemState;
};

function stageKeyForStep(step: PipelineStep): StageKey | null {
  if (step === 'idle') return null;
  if (step === 'ready') return 'render';
  return step;
}

function stageIndex(key: StageKey) {
  const order: StageKey[] = [
    'plan',
    'search',
    'collect',
    'rank',
    'analyze_posts',
    'synthesize_narratives',
    'compose_brief',
    'render',
  ];
  return order.indexOf(key);
}

function compactCount(n: number) {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

function domainFromUrl(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

function dotClass(status: StageStatus) {
  if (status === 'active') return 'bg-[rgba(255,255,255,0.75)]';
  if (status === 'done') return 'bg-[rgba(80,210,150,0.8)]';
  return 'bg-white/25';
}

function queueDot(state: QueueItemState) {
  if (state === 'running') return 'bg-[rgba(255,255,255,0.75)]';
  if (state === 'done') return 'bg-[rgba(80,210,150,0.75)]';
  if (state === 'failed') return 'bg-[rgba(255,170,90,0.95)]';
  return 'bg-white/25';
}

function queueMeta(item: QueryQueueItem) {
  if (item.state === 'running') return 'running';
  if (item.state === 'failed') return 'failed';
  if (typeof item.added === 'number') return `+${compactCount(item.added)} results`;
  if (typeof item.foundTotal === 'number') return `${compactCount(item.foundTotal)} total`;
  if (item.state === 'done') return 'done';
  return 'queued';
}

function socialPlatformLabel(platform: SocialPlatformKey) {
  if (platform === 'x') return 'X';
  if (platform === 'linkedin') return 'LinkedIn';
  return 'Reddit';
}

export function ActivityCard({
  step,
  progress,
  provider,
  running,
  plan,
  search,
  platformSearchProgress,
  queryQueue,
  scrapeQueue,
  evidenceSources,
  evidenceCount,
  summariesCount,
  nodesCount,
  edgesCount,
  clustersCount,
  warningsCount,
  graphVariant,
  className,
}: {
  step: PipelineStep;
  progress: number;
  provider?: string;
  running: boolean;
  plan: PlanEvent | null;
  search: SearchEvent | null;
  platformSearchProgress?: Partial<Record<SocialPlatformKey, PlatformSearchProgress>> | null;
  queryQueue: QueryQueueItem[];
  scrapeQueue: ScrapeQueueItem[];
  evidenceSources: string[];
  evidenceCount: number;
  summariesCount: number;
  nodesCount: number;
  edgesCount: number;
  clustersCount: number;
  warningsCount: number;
  graphVariant: string | null;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  const activeKey = stageKeyForStep(step);
  const activeIdx = activeKey ? stageIndex(activeKey) : -1;
  const [focus, setFocus] = useState<StageKey>(() => activeKey || 'plan');
  const [pinnedFocus, setPinnedFocus] = useState(false);

  useEffect(() => {
    if (pinnedFocus) return;
    if (!activeKey) return;
    setFocus(activeKey);
  }, [activeKey, pinnedFocus]);

  const stages = useMemo(() => {
    const base: Array<{ key: StageKey; label: string; icon: LucideIcon }> = [
      { key: 'plan', label: 'Keyword Strategy', icon: Sparkles },
      { key: 'search', label: 'Platform Search', icon: Search },
      { key: 'collect', label: 'Evidence Extraction', icon: Telescope },
      { key: 'rank', label: 'Prioritize Posts', icon: BarChart3 },
      { key: 'analyze_posts', label: 'AI Post Analysis', icon: Workflow },
      { key: 'synthesize_narratives', label: 'Build Categories', icon: Workflow },
      { key: 'compose_brief', label: 'Executive Brief', icon: FileText },
      { key: 'render', label: 'Persist + Replay', icon: LayoutDashboard },
    ];

    return base.map((s) => {
      const idx = stageIndex(s.key);
      let status: StageStatus;
      if (activeIdx < 0) status = 'pending';
      else if (idx < activeIdx) status = 'done';
      else if (idx === activeIdx) status = 'active';
      else status = 'pending';
      return { ...s, status };
    });
  }, [activeIdx]);

  const queuedCounts = useMemo(() => {
    const q = queryQueue || [];
    const total = q.length;
    const done = q.filter((x) => x.state === 'done').length;
    const failed = q.filter((x) => x.state === 'failed').length;
    return { total, done, failed };
  }, [queryQueue]);

  const collectCounts = useMemo(() => {
    const q = scrapeQueue || [];
    const total = q.length;
    const done = q.filter((x) => x.state === 'done').length;
    const failed = q.filter((x) => x.state === 'failed').length;
    return { total, done, failed };
  }, [scrapeQueue]);

  const headerLabel = useMemo(() => {
    if (step === 'idle') return 'Waiting Input';
    if (step === 'ready') return 'Complete';
    if (step === 'plan') return 'Keyword Strategy';
    if (step === 'search') return 'Platform Search';
    if (step === 'collect') return 'Evidence Extraction';
    if (step === 'rank') return 'Prioritize Posts';
    if (step === 'analyze_posts') return 'AI Post Analysis';
    if (step === 'synthesize_narratives') return 'Build Categories';
    if (step === 'compose_brief') return 'Executive Brief';
    if (step === 'render') return 'Persist + Replay';
    return step;
  }, [step]);

  const detail = useMemo(() => {
    if (!expanded) return null;

    if (focus === 'plan') {
      const planKeywords = plan?.keywords?.length ? plan.keywords : plan?.queries || [];
      return (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">PLAN</div>
          {planKeywords.length ? (
            <div className="space-y-1">
              {planKeywords.slice(0, 10).map((query) => (
                <div key={query} className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-sm text-white/78">
                  {query}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-white/60">Planning keywords...</div>
          )}
          {plan && !plan.usedAI && plan.reason ? (
            <div className="rounded-xl border border-[rgba(255,82,28,0.32)] bg-[rgba(255,82,28,0.08)] px-2.5 py-2 text-[11px] text-white/70">
              fallback: {plan.reason}
            </div>
          ) : null}
        </div>
      );
    }

    if (focus === 'search') {
      const orderedPlatforms: SocialPlatformKey[] = ['reddit', 'x', 'linkedin'];
      const platformRows = orderedPlatforms
        .map((platform) => ({ platform, progress: platformSearchProgress?.[platform] || null }))
        .filter((row) => row.progress);
      return (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">SEARCH</div>
          {platformRows.length ? (
            <div className="flex flex-wrap gap-2 text-[11px] text-white/62">
              {platformRows.map((row) => (
                <span key={`search_progress_${row.platform}`} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
                  <span className="font-semibold text-white/78">{socialPlatformLabel(row.platform)}</span>
                  <span className="text-white/35"> · </span>
                  {compactCount(row.progress!.collected)}/{compactCount(row.progress!.target)}
                  <span className="text-white/35"> · </span>
                  kw {row.progress!.keywordsDone}/{row.progress!.keywordsTotal}
                </span>
              ))}
            </div>
          ) : null}
          {queryQueue.length ? (
            <div className="space-y-2">
              {queryQueue.map((item) => (
                <div key={item.query} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', queueDot(item.state))} />
                  <div className="min-w-0">
                    <div className="text-sm text-white/78">{item.query}</div>
                    <div className="mt-0.5 text-[11px] text-white/45 mono">{queueMeta(item)}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-white/60">Waiting for search queries...</div>
          )}
          {search?.results?.length ? (
            <div className="space-y-1 pt-1">
              {search.results.slice(0, 4).map((result) => (
                <a
                  key={result.url}
                  href={result.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2 text-sm text-white/75 hover:bg-white/[0.06]"
                >
                  <div className="line-clamp-1 font-semibold text-white/82">{result.title}</div>
                  <div className="mt-0.5 text-[11px] text-white/45">{domainFromUrl(result.url)}</div>
                </a>
              ))}
            </div>
          ) : null}
        </div>
      );
    }

    if (focus === 'collect' || focus === 'rank') {
      return (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">EVIDENCE</div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-sm text-white/75">
            {compactCount(evidenceCount)} posts
            {summariesCount ? ` · ${compactCount(summariesCount)} enriched` : ''}
          </div>
          {!!collectCounts.total ? (
            <div className="text-[11px] text-white/55">
              sampled {collectCounts.done}/{collectCounts.total}
              {collectCounts.failed ? ` · ${collectCounts.failed} failed` : ''}
            </div>
          ) : null}
          {evidenceSources.length ? (
            <div className="flex flex-wrap gap-2 text-[11px] text-white/55">
              {Array.from(new Set(evidenceSources)).slice(0, 8).map((source) => (
                <span key={source} className="rounded-full bg-white/[0.04] px-2.5 py-1">
                  {source}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      );
    }

    if (focus === 'analyze_posts') {
      return (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">ANALYSIS</div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-sm text-white/75">
            Streaming rich post cards with sentiment, risk/opportunity tags, icon keys, and evidence quality.
          </div>
        </div>
      );
    }

    if (focus === 'synthesize_narratives') {
      return (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">NARRATIVES</div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-sm text-white/75">
            {compactCount(clustersCount)} narratives linked to map nodes.
          </div>
        </div>
      );
    }

    if (focus === 'compose_brief') {
      return (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">EXECUTIVE BRIEF</div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-sm text-white/75">
            Generating sentiment distribution, top risks/opportunities, and recommended actions.
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="text-[11px] font-semibold tracking-[0.18em] text-white/45">PERSIST</div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-sm text-white/75">
          map {compactCount(nodesCount)} nodes · {compactCount(edgesCount)} edges{graphVariant ? ` · ${graphVariant}` : ''}
        </div>
      </div>
    );
  }, [
    clustersCount,
    collectCounts.done,
    collectCounts.failed,
    collectCounts.total,
    edgesCount,
    evidenceCount,
    evidenceSources,
    expanded,
    focus,
    graphVariant,
    nodesCount,
    plan?.queries,
    platformSearchProgress,
    queryQueue,
    search?.results,
    summariesCount,
  ]);

  return (
    <div className={cn('rounded-2xl border border-white/10 bg-black/20 p-3', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold tracking-[0.2em] text-white/45">PIPELINE</div>
          <div className="mt-0.5 text-sm font-semibold text-white/86">{headerLabel}</div>
          <div className="mt-0.5 text-[11px] text-white/50">
            {Math.round(progress * 100)}% · {provider || 'ai'}
          </div>
        </div>

        <button
          type="button"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[11px] text-white/68 transition hover:bg-white/[0.06]"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {expanded ? 'Less' : 'More'}
        </button>
      </div>

      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {stages.map((stage) => {
          const Icon = stage.icon;
          const active = focus === stage.key;
          return (
            <button
              key={stage.key}
              type="button"
              className={cn(
                'flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition',
                active ? 'border-white/20 bg-white/[0.08]' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]',
              )}
              onClick={() => {
                setPinnedFocus(true);
                setFocus(stage.key);
              }}
              title={stage.label}
            >
              <span className={cn('h-2 w-2 shrink-0 rounded-full', dotClass(stage.status))} />
              <Icon className="h-3.5 w-3.5 shrink-0 text-white/70" />
              <span className="text-[11px] font-semibold text-white/75">{stage.label}</span>
            </button>
          );
        })}
      </div>

      {warningsCount ? (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-[rgba(255,170,90,0.08)] px-2.5 py-2 text-[11px] text-[rgba(255,200,140,0.95)]">
          <TriangleAlert className="h-3.5 w-3.5" />
          {warningsCount} warnings
        </div>
      ) : null}

      {expanded ? <div className="mt-3">{detail}</div> : null}

      <div className="mt-3 text-[11px] text-white/45">
        query {queuedCounts.done}/{queuedCounts.total}
        {queuedCounts.failed ? ` · ${queuedCounts.failed} failed` : ''}
        {running ? ' · running' : ' · waiting'}
      </div>
    </div>
  );
}
