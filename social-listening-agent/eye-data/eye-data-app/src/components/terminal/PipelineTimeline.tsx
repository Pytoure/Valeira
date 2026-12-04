'use client';

import {
  AlertTriangle,
  BarChart3,
  FileText,
  LayoutDashboard,
  ListTree,
  Search,
  Sparkles,
  Telescope,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

export type PipelineStep =
  | 'idle'
  | 'plan'
  | 'search'
  | 'collect'
  | 'rank'
  | 'analyze_posts'
  | 'synthesize_narratives'
  | 'compose_brief'
  | 'render'
  | 'ready';

export type PlanEvent = {
  queries: string[];
  keywords?: string[];
  angles?: string[];
  usedAI: boolean;
  reason?: string;
};

export type SearchResult = {
  title: string;
  url: string;
  snippet?: string;
};

export type SearchEvent = {
  queries: string[];
  results: SearchResult[];
};

export type SocialPlatformKey = 'reddit' | 'x' | 'linkedin';

export type PlatformSearchProgress = {
  collected: number;
  target: number;
  keywordsDone: number;
  keywordsTotal: number;
  perKeywordTarget?: number;
  reason?: string;
};

type StageKey = Exclude<PipelineStep, 'idle' | 'ready'>;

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

function domainFromUrl(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

function uniqueTop(items: string[], limit: number) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const it of items) {
    const v = it.trim();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

function compactCount(n: number) {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

function socialPlatformLabel(platform: SocialPlatformKey) {
  if (platform === 'x') return 'X';
  if (platform === 'linkedin') return 'LinkedIn';
  return 'Reddit';
}

type StageStatus = 'pending' | 'active' | 'done';

export function PipelineTimeline({
  step,
  progress,
  provider,
  plan,
  search,
  evidenceSources,
  evidenceCount,
  nodesCount,
  edgesCount,
  clustersCount,
  warningsCount,
  platformSearchProgress,
  onOpenTrace,
  minimal = false,
  className,
}: {
  step: PipelineStep;
  progress: number;
  provider?: string;
  plan: PlanEvent | null;
  search: SearchEvent | null;
  evidenceSources: string[];
  evidenceCount: number;
  nodesCount: number;
  edgesCount: number;
  clustersCount: number;
  warningsCount: number;
  platformSearchProgress?: Partial<Record<SocialPlatformKey, PlatformSearchProgress>> | null;
  onOpenTrace?: () => void;
  minimal?: boolean;
  className?: string;
}) {
  const activeKey = stageKeyForStep(step);
  const activeIdx = activeKey ? stageIndex(activeKey) : -1;

  const baseStages: Array<{ key: StageKey; label: string; icon: LucideIcon; status: StageStatus }> = [
    { key: 'plan', label: 'Keyword Strategy', icon: Sparkles, status: 'pending' },
    { key: 'search', label: 'Social + Web Search', icon: Search, status: 'pending' },
    { key: 'collect', label: 'Evidence Build', icon: Telescope, status: 'pending' },
    { key: 'rank', label: 'Prioritize Posts', icon: BarChart3, status: 'pending' },
    { key: 'analyze_posts', label: 'AI Post Analysis', icon: Workflow, status: 'pending' },
    { key: 'synthesize_narratives', label: 'Build Categories', icon: Workflow, status: 'pending' },
    { key: 'compose_brief', label: 'Executive Brief', icon: FileText, status: 'pending' },
    { key: 'render', label: 'Persist + Replay', icon: LayoutDashboard, status: 'pending' },
  ];

  const stages: Array<{ key: StageKey; label: string; icon: LucideIcon; status: StageStatus }> = baseStages.map((stage) => {
    const idx = stageIndex(stage.key);
    if (activeIdx < 0) return stage;
    if (idx < activeIdx) return { ...stage, status: 'done' as const };
    if (idx === activeIdx) return { ...stage, status: 'active' as const };
    return stage;
  });

  const details = (() => {
    if (step === 'idle') {
      return (
        <div className="text-xs text-white/45">
          Ask a topic. The run will generate queries, collect social posts, analyze top evidence, synthesize narratives, then produce an executive brief.
        </div>
      );
    }

    if (step === 'plan') {
      const planKeywords = plan?.keywords?.length ? plan.keywords : plan?.queries || [];
      return (
        <div className="flex flex-col gap-1">
          <div className="text-xs text-white/55">
            <span className="text-white/55">{provider || 'ai'}</span>
            <span className="text-white/35"> · </span>
            <span className="text-white/55">{planKeywords.length ? `${planKeywords.length} keywords` : 'planning keywords'}</span>
          </div>
          {planKeywords.length ? (
            <div className="flex flex-wrap gap-2">
              {planKeywords.slice(0, 5).map((keyword) => (
                <span key={keyword} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/65">
                  {keyword}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      );
    }

    if (step === 'search') {
      const results = search?.results || [];
      const domains = uniqueTop(results.map((r) => domainFromUrl(r.url)), 6);
      const orderedPlatforms: SocialPlatformKey[] = ['reddit', 'x', 'linkedin'];
      const platformRows = orderedPlatforms
        .map((platform) => ({
          platform,
          progress: platformSearchProgress?.[platform] || null,
        }))
        .filter((row) => row.progress);
      return (
        <div className="flex flex-col gap-1">
          <div className="text-xs text-white/55">
            <span className="font-semibold text-white/75">Cross-Platform + Unstructured Discovery</span>
            <span className="text-white/35"> · </span>
            <span className="text-white/55">{search?.queries?.length ? `${search.queries.length} queries` : 'running'}</span>
            <span className="text-white/35"> · </span>
            <span className="text-white/55">{results.length ? `${results.length} results` : 'collecting'}</span>
          </div>
          {platformRows.length ? (
            <div className="flex flex-wrap gap-2 text-xs text-white/58">
              {platformRows.map((row) => (
                <span
                  key={`search_prog_${row.platform}`}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1"
                >
                  <span className="font-semibold text-[rgba(70,200,255,0.92)]">{socialPlatformLabel(row.platform)}</span>
                  <span className="text-white/35"> · </span>
                  <span>
                    {compactCount(row.progress!.collected)}/{compactCount(row.progress!.target)} posts
                  </span>
                  <span className="text-white/35"> · </span>
                  <span>
                    {row.progress!.keywordsDone}/{row.progress!.keywordsTotal} keywords
                  </span>
                </span>
              ))}
            </div>
          ) : null}
          {domains.length ? (
            <div className="flex flex-wrap gap-2 text-[11px] text-white/55">
              {domains.map((d) => (
                <span key={d} className="rounded-full bg-white/[0.04] px-2.5 py-1">
                  {d}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      );
    }

    if (step === 'collect' || step === 'rank') {
      const top = uniqueTop(evidenceSources, 8);
      return (
        <div className="flex flex-col gap-1">
          <div className="text-xs text-white/55">
            <span className="font-semibold text-white/75">Evidence Extraction + Prioritization</span>
            <span className="text-white/35"> · </span>
            <span className="text-white/55">{compactCount(evidenceCount)} posts</span>
            <span className="text-white/35"> · </span>
            <span className="text-white/55">{compactCount(top.length)} sources</span>
          </div>
          {top.length ? (
            <div className="flex flex-wrap gap-2 text-[11px] text-white/55">
              {top.map((source) => (
                <span key={source} className="rounded-full bg-white/[0.04] px-2.5 py-1">
                  {source}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      );
    }

    if (step === 'analyze_posts') {
      return (
        <div className="text-xs text-white/55">
          <span className="font-semibold text-white/75">Post Analysis</span>
          <span className="text-white/35"> · </span>
          <span className="text-white/55">streaming post cards and per-post labels</span>
        </div>
      );
    }

    if (step === 'synthesize_narratives') {
      return (
        <div className="text-xs text-white/55">
          <span className="font-semibold text-white/75">Narratives</span>
          <span className="text-white/35"> · </span>
          <span className="text-white/55">{compactCount(clustersCount)} narratives synthesized</span>
        </div>
      );
    }

    if (step === 'compose_brief') {
      return (
        <div className="text-xs text-white/55">
          <span className="font-semibold text-white/75">Executive Brief</span>
          <span className="text-white/35"> · </span>
          <span className="text-white/55">assembling risks, opportunities, actions, and confidence</span>
        </div>
      );
    }

    return (
      <div className="text-xs text-white/55">
        <span className="font-semibold text-white/75">Persist + Replay</span>
        <span className="text-white/35"> · </span>
        <span className="text-white/55">map nodes {compactCount(nodesCount)} · edges {compactCount(edgesCount)}</span>
      </div>
    );
  })();

  return (
    <div className={cn('mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
          {stages.map((stage) => {
            const Icon = stage.icon;
            const classes =
              stage.status === 'active'
                ? 'border-white/18 bg-white/[0.08] text-white/85 shadow-[0_0_0_4px_rgba(255,255,255,0.03)]'
                : stage.status === 'done'
                  ? 'border-white/14 bg-white/[0.05] text-white/70'
                  : 'border-white/10 bg-white/[0.02] text-white/45';
            return (
              <div
                key={stage.key}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition',
                  classes,
                )}
              >
                <Icon className="h-3.5 w-3.5 opacity-80" />
                <span className="whitespace-nowrap">{stage.label}</span>
              </div>
            );
          })}
        </div>

        <div className="hidden shrink-0 items-center gap-2 text-[11px] text-white/55 sm:flex">
          {onOpenTrace ? (
            <button
              type="button"
              onClick={onOpenTrace}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white/85"
              title="Open run trace"
            >
              <ListTree className="h-4 w-4 opacity-80" />
              Trace
            </button>
          ) : null}
          <span className="mono">{Math.round(progress * 100)}%</span>
        </div>
      </div>

      {!minimal ? (
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">{details}</div>
          {warningsCount ? (
            <div className="hidden shrink-0 items-center gap-2 rounded-full border border-white/10 bg-[rgba(255,170,90,0.08)] px-3 py-1 text-[11px] text-[rgba(255,200,140,0.95)] sm:flex">
              <AlertTriangle className="h-3.5 w-3.5 opacity-90" />
              <span>{warningsCount} warnings</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
