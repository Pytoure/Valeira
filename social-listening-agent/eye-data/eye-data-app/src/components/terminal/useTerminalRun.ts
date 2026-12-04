'use client';

import { useCallback, useRef, useState } from 'react';

import { streamPipelineRun } from '@/lib/run-transport';
import type { TimelineItem } from '@/components/terminal/EvidenceTimeline';
import type { QueryQueueItem, ScrapeQueueItem } from '@/components/terminal/ActivityCard';
import type { GraphEdge, GraphNode } from '@/components/terminal/types';
import type {
  PlanEvent,
  PlatformSearchProgress,
  SearchEvent,
  SearchResult,
  SocialPlatformKey,
} from '@/components/terminal/PipelineTimeline';
import type {
  ChatMessage,
  EvidenceItem,
  ExecutiveBrief,
  KeywordCoverageItem,
  PerfSummary,
  RunIssueLevel,
  Session,
  SocialCard,
  SocialNarrative,
  StepDurationsMs,
  StoryCluster,
  TapeItem,
} from './terminal-types';
import { PLATFORM_ORDER } from './terminal-constants';
import {
  normalizePipelineStep,
  asFiniteNumber,
  normalizePerfSummary,
  normalizeStepDurations,
  buildSeries,
  now,
  isUuid,
} from './terminal-utils';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface UseTerminalRunDeps {
  /* Stable setter/callback refs from the parent component */
  setTopic: React.Dispatch<React.SetStateAction<string>>;
  setSession: React.Dispatch<React.SetStateAction<Session | null>>;
  setPlan: React.Dispatch<React.SetStateAction<PlanEvent | null>>;
  setSearch: React.Dispatch<React.SetStateAction<SearchEvent | null>>;
  setWarnings: React.Dispatch<React.SetStateAction<string[]>>;
  setRunIssues: React.Dispatch<React.SetStateAction<import('./terminal-types').RunIssue[]>>;
  setRunMeta: React.Dispatch<React.SetStateAction<{ provider: string } | null>>;
  setPerfSummary: React.Dispatch<React.SetStateAction<PerfSummary | null>>;
  setStepDurationsMs: React.Dispatch<React.SetStateAction<StepDurationsMs>>;
  setCurrentStepStartedAt: React.Dispatch<React.SetStateAction<number | null>>;
  setLiveNowMs: React.Dispatch<React.SetStateAction<number>>;
  setLastQuestion: React.Dispatch<React.SetStateAction<string | null>>;
  setQueryQueue: React.Dispatch<React.SetStateAction<QueryQueueItem[]>>;
  setKeywordCoverage: React.Dispatch<React.SetStateAction<KeywordCoverageItem[]>>;
  setScrapeQueue: React.Dispatch<React.SetStateAction<ScrapeQueueItem[]>>;
  setSummariesCount: React.Dispatch<React.SetStateAction<number>>;
  setGraphVariant: React.Dispatch<React.SetStateAction<string | null>>;
  setTrace: React.Dispatch<React.SetStateAction<import('./terminal-types').TraceResponse | null>>;
  setTraceError: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setFlowFocusNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setFlowFocusEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDrawerEvidence: React.Dispatch<React.SetStateAction<EvidenceItem[]>>;
  setDrawerTitle: React.Dispatch<React.SetStateAction<string>>;
  setDrawerNote: React.Dispatch<React.SetStateAction<string | null>>;
  setGraphFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  setChatPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSnapshotMode: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedTag: React.Dispatch<React.SetStateAction<string | null>>;
  setCardPlatformFilter: React.Dispatch<React.SetStateAction<'all' | 'reddit' | 'x' | 'linkedin' | 'other'>>;
  setCardSentimentFilter: React.Dispatch<React.SetStateAction<'all' | import('./terminal-types').SentimentLabel>>;
  setCardNarrativeFilter: React.Dispatch<React.SetStateAction<string>>;
  setCardTagFilter: React.Dispatch<React.SetStateAction<import('./terminal-types').IconKey | 'all'>>;
  setCardDepthFilter: React.Dispatch<React.SetStateAction<'all' | 'rich' | 'compact'>>;
  setCardTimeRange: React.Dispatch<React.SetStateAction<'all' | '24h' | '7d' | '30d'>>;
  setBriefSentimentFocus: React.Dispatch<React.SetStateAction<import('./terminal-types').SentimentLabel>>;
  setCardFeedView: React.Dispatch<React.SetStateAction<'analyzed' | 'all_posts'>>;
  setAllPostsSearchText: React.Dispatch<React.SetStateAction<string>>;
  setAllPostsSourceFilter: React.Dispatch<React.SetStateAction<string>>;
  setAllPostsKeywordFilter: React.Dispatch<React.SetStateAction<string>>;
  setAllPostsGroupBy: React.Dispatch<React.SetStateAction<'none' | 'keyword' | 'platform' | 'source' | 'day'>>;
  setScrapedExplorerScope: React.Dispatch<React.SetStateAction<'included' | 'excluded'>>;
  setKeywordReviewKeyword: React.Dispatch<React.SetStateAction<string>>;
  setKeywordReviewPlatform: React.Dispatch<React.SetStateAction<'all' | 'reddit' | 'x' | 'linkedin'>>;
  setKeywordReviewSearch: React.Dispatch<React.SetStateAction<string>>;
  setDebugTab: React.Dispatch<React.SetStateAction<'plan' | 'search'>>;
  setCollectStats: React.Dispatch<React.SetStateAction<{
    collected: number;
    target: number;
    deepTarget: number;
    platformCounts: Record<string, number>;
  } | null>>;
  setPlatformSearchProgress: React.Dispatch<React.SetStateAction<Partial<Record<SocialPlatformKey, PlatformSearchProgress>>>>;
  setDiscoverySearchProgress: React.Dispatch<React.SetStateAction<{
    collected: number;
    target: number;
    keywordsDone: number;
    keywordsTotal: number;
    reason?: string;
  } | null>>;
  setDiscoveryCoverage: React.Dispatch<React.SetStateAction<{ totalFound: number; domains: string[] }>>;
  setTimelineItems: React.Dispatch<React.SetStateAction<TimelineItem[]>>;
  setLiveDebugLogs: React.Dispatch<React.SetStateAction<import('./terminal-types').LiveDebugLog[]>>;
  setGraphFitSignal: React.Dispatch<React.SetStateAction<number>>;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;

  /* Mutable refs */
  consoleSessionIdRef: React.MutableRefObject<string | null>;
  latestSearchResultsRef: React.MutableRefObject<string[]>;

  /* Callbacks */
  appendLiveDebugLog: (event: string, payload: unknown, ts?: number) => void;
  appendRunIssue: (level: RunIssueLevel, message: string, ts?: number) => void;
  appendTimeline: (item: TimelineItem) => void;
  replaceUrlWithSessionId: (sessionId: string) => void;

  /* Reactive values read inside the callback */
  debugBrowserLogs: boolean;
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useTerminalRun(deps: UseTerminalRunDeps) {
  const {
    setTopic,
    setSession,
    setPlan,
    setSearch,
    setWarnings,
    setRunIssues,
    setRunMeta,
    setPerfSummary,
    setStepDurationsMs,
    setCurrentStepStartedAt,
    setLiveNowMs,
    setLastQuestion,
    setQueryQueue,
    setKeywordCoverage,
    setScrapeQueue,
    setSummariesCount,
    setGraphVariant,
    setTrace,
    setTraceError,
    setSelectedNodeId,
    setSelectedEdgeId,
    setFlowFocusNodeId,
    setFlowFocusEdgeId,
    setDrawerOpen,
    setDrawerEvidence,
    setDrawerTitle,
    setDrawerNote,
    setGraphFullscreen,
    setChatPanelOpen,
    setSnapshotMode,
    setSelectedTag,
    setCardPlatformFilter,
    setCardSentimentFilter,
    setCardNarrativeFilter,
    setCardTagFilter,
    setCardDepthFilter,
    setCardTimeRange,
    setBriefSentimentFocus,
    setCardFeedView,
    setAllPostsSearchText,
    setAllPostsSourceFilter,
    setAllPostsKeywordFilter,
    setAllPostsGroupBy,
    setScrapedExplorerScope,
    setKeywordReviewKeyword,
    setKeywordReviewPlatform,
    setKeywordReviewSearch,
    setDebugTab,
    setCollectStats,
    setPlatformSearchProgress,
    setDiscoverySearchProgress,
    setDiscoveryCoverage,
    setTimelineItems,
    setLiveDebugLogs,
    setGraphFitSignal,
    setMessages,
    consoleSessionIdRef,
    latestSearchResultsRef,
    appendLiveDebugLog,
    appendRunIssue,
    appendTimeline,
    replaceUrlWithSessionId,
    debugBrowserLogs,
  } = deps;

  const [running, setRunning] = useState(false);
  const runSeqRef = useRef(0);
  const runInFlightRef = useRef(false);
  const runAbortRef = useRef<AbortController | null>(null);

  const start = useCallback(
    async (rawTopic: string, question?: string) => {
      const cleaned = rawTopic.trim() || 'Bright Data';
      const cleanedQ = typeof question === 'string' ? question.trim() : '';

      runAbortRef.current?.abort();
      const abort = new AbortController();
      runAbortRef.current = abort;
      const runSeq = (runSeqRef.current += 1);
      runInFlightRef.current = true;

      setRunning(true);
      setLastQuestion(cleanedQ ? cleanedQ : null);
      setPlan(null);
      setSearch(null);
      setWarnings([]);
      setRunIssues([]);
      setRunMeta({ provider: 'openai' });
      setPerfSummary(null);
      setStepDurationsMs({});
      setCurrentStepStartedAt(null);
      setLiveNowMs(now());
      consoleSessionIdRef.current = null;
      setQueryQueue([]);
      setKeywordCoverage([]);
      setScrapeQueue([]);
      setSummariesCount(0);
      setGraphVariant(null);
      latestSearchResultsRef.current = [];
      setTrace(null);
      setTraceError(null);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setFlowFocusNodeId(null);
      setFlowFocusEdgeId(null);
      setDrawerOpen(false);
      setDrawerEvidence([]);
      setDrawerTitle('Inspector');
      setDrawerNote(null);
      setGraphFullscreen(false);
      setChatPanelOpen(false);
      setSnapshotMode(false);
      setSelectedTag(null);
      setCardPlatformFilter('all');
      setCardSentimentFilter('all');
      setCardNarrativeFilter('all');
      setCardTagFilter('all');
      setCardDepthFilter('all');
      setCardTimeRange('all');
      setBriefSentimentFocus('neutral');
      setCardFeedView('all_posts');
      setAllPostsSearchText('');
      setAllPostsSourceFilter('all');
      setAllPostsKeywordFilter('all');
      setAllPostsGroupBy('keyword');
      setScrapedExplorerScope('included');
      setKeywordReviewKeyword('');
      setKeywordReviewPlatform('reddit');
      setKeywordReviewSearch('');
      setDebugTab('plan');
      setCollectStats(null);
      setPlatformSearchProgress({});
      setDiscoverySearchProgress(null);
      setDiscoveryCoverage({ totalFound: 0, domains: [] });
      setTimelineItems([]);
      setLiveDebugLogs([]);
      setGraphFitSignal((v) => v + 1);

      const startedAtLocal = now();
      const localId = `local_${Math.random().toString(16).slice(2)}`;
      const { y, t } = buildSeries(startedAtLocal);
      setCurrentStepStartedAt(startedAtLocal);

      setSession({
        id: localId,
        topic: cleaned,
        startedAt: startedAtLocal,
        step: 'plan',
        progress: 0.06,
        tape: [],
        clusters: [],
        nodes: [],
        edges: [],
        evidence: [],
        cards: [],
        excludedCards: [],
        narratives: [],
        brief: null,
        coverage: null,
        series: y,
        seriesTs: t,
      });

      try {
        await streamPipelineRun({
          request: {
            topic: cleaned,
            ...(cleanedQ ? { question: cleanedQ } : null),
            serpFormat: 'light',
            narrativeCount: 10,
          },
          signal: abort.signal,
          onEvent: (event, data) => {
            if (abort.signal.aborted) return;
            if (runSeq !== runSeqRef.current) return;

            if (debugBrowserLogs) {
              // eslint-disable-next-line no-console
              console.info('[signal-terminal]', event, data);
            }

            if (
              event === 'session' ||
              event === 'step' ||
              event === 'diag' ||
              event === 'perf.mark' ||
              event === 'perf.summary' ||
              event === 'search.reddit.progress' ||
              event === 'search.platform.progress' ||
              event === 'search.discovery.progress' ||
              event === 'search.partial' ||
              event === 'search.coverage' ||
              event === 'collect.progress' ||
              event === 'ai.categorize.progress' ||
              event === 'ai.final.progress' ||
              event === 'run.summary' ||
              event === 'warn' ||
              event === 'error' ||
              event === 'done'
            ) {
              appendLiveDebugLog(event, data);
            }

            if (event === 'session' && data && typeof data === 'object') {
              const d = data as any;
              const provider = typeof d.provider === 'string' ? d.provider : 'openai';
              const sessionId = typeof d.sessionId === 'string' ? d.sessionId : localId;
              const serverTopic = typeof d.topic === 'string' ? d.topic : cleaned;
              const serverStartedAt = typeof d.startedAt === 'number' ? d.startedAt : startedAtLocal;
              const { y, t } = buildSeries(serverStartedAt);

              setRunMeta({ provider });
              setTopic(serverTopic);
              setPerfSummary(null);
              setStepDurationsMs({});
              setGraphVariant(null);
              setSummariesCount(0);
              setSession((prev) =>
                prev
                  ? {
                      ...prev,
                      id: sessionId,
                      topic: serverTopic,
                      startedAt: serverStartedAt,
                      series: y,
                      seriesTs: t,
                    }
                  : {
                      id: sessionId,
                      topic: serverTopic,
                      startedAt: serverStartedAt,
                      step: 'plan',
                      progress: 0.06,
                      tape: [],
                      clusters: [],
                      nodes: [],
                      edges: [],
                      evidence: [],
                      cards: [],
                      excludedCards: [],
                      narratives: [],
                      brief: null,
                      coverage: null,
                      series: y,
                      seriesTs: t,
                  },
              );
              if (isUuid(sessionId)) replaceUrlWithSessionId(sessionId);
              consoleSessionIdRef.current = sessionId;
              // eslint-disable-next-line no-console
              console.info(`[eye-data][${sessionId.slice(0, 8)}] session started`, {
                topic: serverTopic,
                provider,
              });
              return;
            }

            if (event === 'step' && data && typeof data === 'object') {
              const d = data as any;
              const step = normalizePipelineStep(typeof d.step === 'string' ? d.step : '');
              const p = typeof d.progress === 'number' ? d.progress : undefined;

              setSession((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  step,
                  progress: typeof p === 'number' ? Math.max(prev.progress, Math.min(1, p)) : prev.progress,
                };
              });
              setCurrentStepStartedAt(now());
              const logSession = consoleSessionIdRef.current || localId;
              // eslint-disable-next-line no-console
              console.info(
                `[eye-data][${String(logSession).slice(0, 8)}] step -> ${step || 'unknown'} (${typeof p === 'number' ? `${Math.round(p * 100)}%` : 'n/a'})`,
              );

              if (step === 'search') {
                setQueryQueue((prev) => {
                  if (!prev.length) return prev;
                  if (prev.some((it) => it.state === 'running')) return prev;
                  const next = [...prev];
                  const firstIdx = next.findIndex((it) => it.state === 'queued');
                  if (firstIdx >= 0) next[firstIdx] = { ...next[firstIdx], state: 'running' };
                  return next;
                });
              }

              if (step === 'collect') {
                setScrapeQueue((prev) => {
                  if (prev.length) return prev;
                  const top = latestSearchResultsRef.current.slice(0, 4).filter(Boolean);
                  return top.map((url) => ({ url, state: 'queued' }));
                });
              }
              return;
            }

            if (event === 'perf.summary') {
              const summary = normalizePerfSummary(data);
              if (summary) {
                setPerfSummary(summary);
                setStepDurationsMs(normalizeStepDurations(summary.stepDurationsMs));
                setCurrentStepStartedAt(null);
                const logSession = consoleSessionIdRef.current || localId;
                // eslint-disable-next-line no-console
                console.info(`[eye-data][${String(logSession).slice(0, 8)}] perf summary`, {
                  totalMs: summary.totalMs,
                  marksStored: summary.marksStored,
                  topApi: summary.api[0]?.name || null,
                  topApiMs: summary.api[0]?.totalMs || 0,
                });
              }
              return;
            }

            if (event === 'perf.mark' && data && typeof data === 'object') {
              const payload = data as Record<string, unknown>;
              if (String(payload.phase || '') !== 'step') return;
              const step = normalizePipelineStep(String(payload.name || ''));
              if (step === 'idle') return;
              const ms = asFiniteNumber(payload.ms);
              if (ms <= 0) return;
              setStepDurationsMs((prev) => ({
                ...prev,
                [step]: (prev[step] || 0) + ms,
              }));
              return;
            }

            if (event === 'run.summary' && data && typeof data === 'object') {
              const logSession = consoleSessionIdRef.current || localId;
              // eslint-disable-next-line no-console
              console.info(`[eye-data][${String(logSession).slice(0, 8)}] run summary`, data);
              return;
            }

            if (event === 'plan') {
              const p = data as PlanEvent;
              const planKeywords = (p.keywords?.length ? p.keywords : p.queries || []).slice(0, 10);
              setPlan(p);
              setSearch((prev) => prev || { queries: planKeywords, results: [] });
              setKeywordCoverage(planKeywords.map((query) => ({ query, posts: [] })));
              const cap = 6;
              setQueryQueue(planKeywords.slice(0, cap).map((q) => ({ query: q, state: 'queued' })));
              setKeywordReviewKeyword(planKeywords[0] || '');
              setKeywordReviewPlatform('reddit');
              setKeywordReviewSearch('');
              setDebugTab('plan');
              return;
            }

            if (event === 'search.partial' && data && typeof data === 'object') {
              const d = data as any;
              const picked = d?.picked;
              if (!Array.isArray(picked)) return;
              latestSearchResultsRef.current = picked
                .map((r: any) => String(r?.url || ''))
                .filter(Boolean)
                .slice(0, 20);
              setSearch((prev) => ({
                queries: prev?.queries?.length ? prev.queries : [],
                results: picked,
              }));

              const q = typeof d?.query === 'string' ? d.query : '';
              const added = typeof d?.added === 'number' ? d.added : undefined;
              const rawAdded = typeof d?.rawAdded === 'number' ? d.rawAdded : undefined;
              const foundForKeyword = typeof d?.found === 'number' ? d.found : undefined;
              const foundTotal = typeof d?.foundTotal === 'number' ? d.foundTotal : undefined;
              const completedPlatforms = typeof d?.completedPlatforms === 'number' ? d.completedPlatforms : undefined;
              const expectedPlatforms = typeof d?.expectedPlatforms === 'number' ? d.expectedPlatforms : undefined;
              const platformCounts =
                d?.platformCounts && typeof d.platformCounts === 'object'
                  ? {
                      reddit: Number((d.platformCounts as any).reddit || 0),
                      x: Number((d.platformCounts as any).x || 0),
                      linkedin: Number((d.platformCounts as any).linkedin || 0),
                    }
                  : undefined;
              const queryResults = Array.isArray(d?.queryResults)
                ? d.queryResults
                    .map((item: any) => ({
                      title: String(item?.title || item?.url || ''),
                      url: String(item?.url || ''),
                      snippet: typeof item?.snippet === 'string' ? item.snippet : undefined,
                      platform: typeof item?.platform === 'string' ? item.platform : undefined,
                      domain: typeof item?.domain === 'string' ? item.domain : undefined,
                    }))
                    .filter((item: SearchResult & { platform?: string; domain?: string }) => item.url)
                : [];
              if (q) {
                setKeywordCoverage((prev) => {
                  const next: KeywordCoverageItem[] = prev.length ? [...prev] : [{ query: q, posts: [] }];
                  const idx = next.findIndex((item) => item.query === q);
                  if (idx < 0) {
                    next.push({
                      query: q,
                      added,
                      rawAdded,
                      found: foundForKeyword,
                      foundTotal,
                      platformCounts,
                      completedPlatforms,
                      expectedPlatforms,
                      posts: queryResults,
                    });
                    return next.slice(0, 10);
                  }
                  const existing = next[idx]!;
                  next[idx] = {
                    ...existing,
                    added,
                    rawAdded: rawAdded ?? existing.rawAdded,
                    found: foundForKeyword,
                    foundTotal: foundTotal ?? existing.foundTotal,
                    platformCounts: platformCounts ?? existing.platformCounts,
                    completedPlatforms: completedPlatforms ?? existing.completedPlatforms,
                    expectedPlatforms: expectedPlatforms ?? existing.expectedPlatforms,
                    posts: queryResults.length ? queryResults : existing.posts,
                  };
                  return next;
                });
                setQueryQueue((prev) => {
                  if (!prev.length) return prev;
                  const next = [...prev];
                  const idx = next.findIndex((it) => it.query === q);
                  const done = typeof completedPlatforms === 'number' && typeof expectedPlatforms === 'number'
                    ? completedPlatforms >= expectedPlatforms
                    : true;
                  if (idx >= 0) next[idx] = { ...next[idx], state: done ? 'done' : 'running', added, foundTotal };

                  const runningIdx = next.findIndex((it) => it.state === 'running');
                  if (runningIdx >= 0 && next[runningIdx]?.query !== q && done) {
                    next[runningIdx] = { ...next[runningIdx], state: 'done' };
                  }

                  const nextIdx = next.findIndex((it) => it.state === 'queued');
                  if (nextIdx >= 0 && done) next[nextIdx] = { ...next[nextIdx], state: 'running' };
                  return next;
                });
              }
              return;
            }

            if (event === 'search.coverage' && data && typeof data === 'object') {
              const items = Array.isArray((data as any).items) ? (data as any).items : [];
              const totalFoundDiscovery = Number((data as any)?.totalFoundDiscovery || 0);
              const discoveryDomains = Array.isArray((data as any)?.discoveryDomains)
                ? ((data as any).discoveryDomains as unknown[])
                    .map((v) => String(v || '').trim())
                    .filter(Boolean)
                    .slice(0, 20)
                : [];
              setDiscoveryCoverage({
                totalFound: totalFoundDiscovery,
                domains: discoveryDomains,
              });
              if (!items.length) return;
              setKeywordCoverage((prev) => {
                const next = prev.length ? [...prev] : [];
                for (const item of items) {
                  const query = typeof item?.query === 'string' ? item.query : '';
                  if (!query) continue;
                  const idx = next.findIndex((row) => row.query === query);
                  const patch: Partial<KeywordCoverageItem> = {
                    found: typeof item?.found === 'number' ? item.found : undefined,
                    discoveryFound: typeof item?.discoveryFound === 'number' ? item.discoveryFound : undefined,
                    platformCounts:
                      item?.byPlatform && typeof item.byPlatform === 'object'
                        ? {
                            reddit: Number((item.byPlatform as any).reddit || 0),
                            x: Number((item.byPlatform as any).x || 0),
                            linkedin: Number((item.byPlatform as any).linkedin || 0),
                          }
                        : undefined,
                    completedPlatforms: typeof item?.completedPlatforms === 'number' ? item.completedPlatforms : undefined,
                    expectedPlatforms: 3,
                  };
                  if (idx < 0) next.push({ query, posts: [], ...patch });
                  else next[idx] = { ...next[idx], ...patch };
                }
                return next.slice(0, 10);
              });
              return;
            }

            if (event === 'search.discovery.progress' && data && typeof data === 'object') {
              const d = data as any;
              setDiscoverySearchProgress({
                collected: Number(d.collected || 0),
                target: Number(d.target || 0),
                keywordsDone: Number(d.keywordsDone || 0),
                keywordsTotal: Number(d.keywordsTotal || 0),
                reason: typeof d.reason === 'string' ? d.reason : undefined,
              });
              return;
            }

            if (event === 'search.platform.progress' && data && typeof data === 'object') {
              const d = data as any;
              const platform = typeof d.platform === 'string' ? (d.platform as SocialPlatformKey) : null;
              if (!platform || !PLATFORM_ORDER.includes(platform)) return;
              const nextProgress: PlatformSearchProgress = {
                collected: Number(d.collected || 0),
                target: Number(d.target || 0),
                keywordsDone: Number(d.keywordsDone || 0),
                keywordsTotal: Number(d.keywordsTotal || 0),
                perKeywordTarget: Number(d.perKeywordTarget || 0) || undefined,
                reason: typeof d.reason === 'string' ? d.reason : undefined,
              };
              setPlatformSearchProgress((prev) => ({ ...prev, [platform]: nextProgress }));
              return;
            }

            if (event === 'search.reddit.progress' && data && typeof data === 'object') {
              const d = data as any;
              const redditProgress: PlatformSearchProgress = {
                collected: Number(d.collected || 0),
                target: Number(d.target || 0),
                keywordsDone: Number(d.keywordsDone || 0),
                keywordsTotal: Number(d.keywordsTotal || 0),
                perKeywordTarget: Number(d.perKeywordTarget || 0) || undefined,
                reason: typeof d.reason === 'string' ? d.reason : undefined,
              };
              setPlatformSearchProgress((prev) => ({ ...prev, reddit: redditProgress }));
              return;
            }

            if (event === 'search') {
              try {
                const results = (data as any)?.results;
                if (Array.isArray(results)) {
                  latestSearchResultsRef.current = results
                    .map((r: any) => String(r?.url || ''))
                    .filter(Boolean)
                    .slice(0, 20);
                }
              } catch {
                // ignore
              }
              setSearch(data as SearchEvent);
              setQueryQueue((prev) => prev.map((it) => (it.state === 'queued' || it.state === 'running' ? { ...it, state: 'done' } : it)));
              return;
            }

            if (event === 'scrape.page' && data && typeof data === 'object') {
              const d = data as any;
              const url = typeof d?.url === 'string' ? d.url : '';
              const status = typeof d?.status === 'string' ? d.status : '';
              if (!url) return;
              setScrapeQueue((prev) => {
                const next = [...prev];
                const idx = next.findIndex((it) => it.url === url);
                const state = status === 'start' ? 'running' : status === 'done' ? 'done' : status === 'fail' ? 'failed' : 'queued';
                if (idx >= 0) next[idx] = { ...next[idx], state };
                else next.push({ url, state });
                return next;
              });
              return;
            }

            if (event === 'evidence' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (Array.isArray(items)) {
                setSession((prev) => (prev ? { ...prev, evidence: items as EvidenceItem[] } : prev));
                for (const ev of (items as EvidenceItem[]).slice(0, 16)) {
                  appendTimeline({
                    id: `tl_ev_${ev.id}`,
                    ts: typeof ev.publishedAt === 'number' ? ev.publishedAt : now(),
                    kind: 'evidence',
                    title: ev.title,
                    subtitle: ev.source,
                    evidenceIds: [ev.id],
                    tags: [
                      ...(ev.aiSummary?.catalysts || []).slice(0, 4),
                      ...(ev.aiSummary?.entities || []).slice(0, 2),
                    ],
                  });
                }
              }
              return;
            }

            if (event === 'summaries' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (!Array.isArray(items)) return;
              setSummariesCount(items.length);
              const byId = new Map<string, any>();
              for (const it of items) {
                const id = typeof it?.id === 'string' ? it.id : '';
                if (!id) continue;
                byId.set(id, it);
              }
              setSession((prev) => {
                if (!prev || !prev.evidence?.length) return prev;
                const nextEvidence = prev.evidence.map((e) => {
                  const s = byId.get(e.id);
                  if (!s) return e;
                  return {
                    ...e,
                    aiSummary: {
                      bullets: Array.isArray(s.bullets) ? s.bullets.slice(0, 5) : [],
                      entities: Array.isArray(s.entities) ? s.entities.slice(0, 12) : undefined,
                      catalysts: Array.isArray(s.catalysts) ? s.catalysts.slice(0, 10) : undefined,
                      sentiment: typeof s.sentiment === 'string' ? s.sentiment : undefined,
                      confidence: typeof s.confidence === 'number' ? s.confidence : undefined,
                    },
                  } as EvidenceItem;
                });
                return { ...prev, evidence: nextEvidence };
              });
              return;
            }

            if (event === 'collect.progress' && data && typeof data === 'object') {
              const d = data as any;
              const collected = typeof d.collected === 'number' ? d.collected : 0;
              const target = typeof d.target === 'number' ? d.target : 0;
              setCollectStats({
                collected,
                target,
                deepTarget: typeof d.deepTarget === 'number' ? d.deepTarget : 0,
                platformCounts:
                  d.platformCounts && typeof d.platformCounts === 'object'
                    ? Object.fromEntries(
                        Object.entries(d.platformCounts as Record<string, unknown>).map(([k, v]) => [k, Number(v || 0)]),
                      )
                    : {},
              });
              if (target > 0) {
                const p = Math.min(0.55, 0.22 + (collected / target) * 0.3);
                setSession((prev) => (prev ? { ...prev, progress: Math.max(prev.progress, p) } : prev));
              }
              return;
            }

            if (event === 'post.card.partial' && data && typeof data === 'object') {
              const d = data as any;
              if (typeof d.url === 'string' && d.url) {
                setScrapeQueue((prev) => {
                  const idx = prev.findIndex((item) => item.url === d.url);
                  if (idx >= 0) {
                    const next = [...prev];
                    next[idx] = { ...next[idx], state: 'running' };
                    return next;
                  }
                  return [...prev, { url: d.url, state: 'running' }];
                });
              }
              return;
            }

            if (event === 'post.card.final' && data && typeof data === 'object') {
              const card = data as SocialCard;
              if (!card?.postId) return;
              setSession((prev) => {
                if (!prev) return prev;
                const existing = prev.cards || [];
                const without = existing.filter((item) => item.postId !== card.postId);
                return {
                  ...prev,
                  cards: [...without, card].sort((a, b) => {
                    if (a.cardType !== b.cardType) return a.cardType === 'rich' ? -1 : 1;
                    return b.evidenceQuality - a.evidenceQuality;
                  }),
                  progress: Math.max(prev.progress, 0.62),
                };
              });
              return;
            }

            if (event === 'social.cards' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (!Array.isArray(items)) return;
              setSession((prev) => (prev ? { ...prev, cards: items as SocialCard[] } : prev));
              return;
            }

            if (event === 'social.excluded' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (!Array.isArray(items)) return;
              setSession((prev) => (prev ? { ...prev, excludedCards: items as SocialCard[] } : prev));
              return;
            }

            if (event === 'narratives.partial' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (!Array.isArray(items)) return;
              setSession((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  narratives: items as SocialNarrative[],
                  clusters: (items as SocialNarrative[]).map((item, idx) => ({
                    id: `c${idx + 1}`,
                    title: item.title,
                    summary: item.summary,
                    momentum: item.momentum,
                    evidenceIds: item.topPostIds,
                    related: [item.iconKey],
                  })),
                  progress: Math.max(prev.progress, 0.84),
                };
              });
              return;
            }

            if (event === 'map.delta' && data && typeof data === 'object') {
              const nodes = (data as any).nodes;
              const edges = (data as any).edges;
              if (!Array.isArray(nodes) || !Array.isArray(edges)) return;
              setSession((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  nodes: nodes as GraphNode[],
                  edges: edges as GraphEdge[],
                  progress: Math.max(prev.progress, 0.88),
                };
              });
              setGraphFitSignal((v) => v + 1);
              return;
            }

            if ((event === 'brief.partial' || event === 'brief.final') && data && typeof data === 'object') {
              const brief = data as ExecutiveBrief;
              setSession((prev) => (prev ? { ...prev, brief, coverage: brief.coverage || null, progress: Math.max(prev.progress, 0.92) } : prev));
              return;
            }

            if (event === 'tape' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (Array.isArray(items)) setSession((prev) => (prev ? { ...prev, tape: items as TapeItem[] } : prev));
              return;
            }

            if (event === 'graph' && data && typeof data === 'object') {
              const nodes = (data as any).nodes;
              const edges = (data as any).edges;
              const variant = typeof (data as any).variant === 'string' ? String((data as any).variant) : null;
              if (!Array.isArray(nodes) || !Array.isArray(edges)) return;
              setSession((prev) =>
                prev
                  ? {
                      ...prev,
                      nodes: nodes as GraphNode[],
                      edges: edges as GraphEdge[],
                      progress: Math.max(prev.progress, 0.78),
                    }
                  : prev,
              );
              if (variant) setGraphVariant(variant);
              setGraphFitSignal((v) => v + 1);
              return;
            }

            if (event === 'clusters' && data && typeof data === 'object') {
              const items = (data as any).items;
              if (!Array.isArray(items)) return;
              setSession((prev) =>
                prev
                  ? {
                      ...prev,
                      clusters: items as StoryCluster[],
                      progress: Math.max(prev.progress, 0.9),
                    }
                  : prev,
              );
              return;
            }

            if (event === 'message' && data && typeof data === 'object') {
              const content = typeof (data as any).content === 'string' ? ((data as any).content as string).trim() : '';
              if (!content) return;
              setMessages((prev) => [
                ...prev,
                { id: `m_${Math.random().toString(16).slice(2)}`, role: 'assistant', content, createdAt: now() },
              ]);
              return;
            }

            if (event === 'warn' && data && typeof data === 'object') {
              const message = String((data as any).message || 'Warning');
              appendRunIssue('warn', message);
              setWarnings((prev) => [...prev, message]);
              const logSession = consoleSessionIdRef.current || localId;
              // eslint-disable-next-line no-console
              console.warn(`[eye-data][${String(logSession).slice(0, 8)}] warning`, message);
              appendTimeline({
                id: `tl_warn_${now()}`,
                ts: now(),
                kind: 'note',
                title: 'Warning',
                subtitle: message,
                tags: ['warn'],
              });
              const q = typeof (data as any).query === 'string' ? String((data as any).query) : '';
              if (q) {
                setQueryQueue((prev) => {
                  if (!prev.length) return prev;
                  const next = [...prev];
                  const idx = next.findIndex((it) => it.query === q);
                  if (idx >= 0) next[idx] = { ...next[idx], state: 'failed' };
                  const nextIdx = next.findIndex((it) => it.state === 'queued');
                  if (nextIdx >= 0 && !next.some((it) => it.state === 'running')) next[nextIdx] = { ...next[nextIdx], state: 'running' };
                  return next;
                });
              }
              return;
            }

            if (event === 'error' && data && typeof data === 'object') {
              const message = String((data as any).message || 'Unknown error');
              appendRunIssue('error', message);
              setWarnings((prev) => [...prev, message]);
              const logSession = consoleSessionIdRef.current || localId;
              // eslint-disable-next-line no-console
              console.error(`[eye-data][${String(logSession).slice(0, 8)}] error`, message);
              setMessages((prev) => [
                ...prev,
                {
                  id: `m_${Math.random().toString(16).slice(2)}`,
                  role: 'assistant',
                  content: `Error: ${message}`,
                  createdAt: now(),
                },
              ]);
              setSession((prev) => (prev ? { ...prev, step: 'ready', progress: 1 } : prev));
              appendTimeline({
                id: `tl_error_${now()}`,
                ts: now(),
                kind: 'note',
                title: 'Run error',
                subtitle: message,
                tags: ['error'],
              });
              return;
            }

            if (event === 'done') {
              const logSession = consoleSessionIdRef.current || localId;
              // eslint-disable-next-line no-console
              console.info(`[eye-data][${String(logSession).slice(0, 8)}] done`);
              setCurrentStepStartedAt(null);
              setSession((prev) => (prev ? { ...prev, step: 'ready', progress: 1 } : prev));
            }
          },
        });
      } catch (e) {
        if (abort.signal.aborted) return;
        if (runSeq !== runSeqRef.current) return;
        const message = e instanceof Error ? e.message : 'Run failed';
        appendLiveDebugLog('error', { message });
        appendRunIssue('error', message);
        const logSession = consoleSessionIdRef.current || localId;
        // eslint-disable-next-line no-console
        console.error(`[eye-data][${String(logSession).slice(0, 8)}] run failed`, message);
        setWarnings((prev) => [...prev, message]);
        setMessages((prev) => [
          ...prev,
          { id: `m_${Math.random().toString(16).slice(2)}`, role: 'assistant', content: `Error: ${message}`, createdAt: now() },
        ]);
        setCurrentStepStartedAt(null);
        setSession((prev) => (prev ? { ...prev, step: 'ready', progress: 1 } : prev));
      } finally {
        if (runSeq === runSeqRef.current && !abort.signal.aborted) {
          runInFlightRef.current = false;
          setRunning(false);
        }
      }
    },
    [appendLiveDebugLog, appendRunIssue, appendTimeline, debugBrowserLogs, replaceUrlWithSessionId],
  );

  return { start, running, setRunning, runAbortRef, runInFlightRef };
}
