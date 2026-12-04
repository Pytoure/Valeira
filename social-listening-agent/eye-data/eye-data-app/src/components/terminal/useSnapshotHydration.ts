import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { apiPath } from '@/lib/utils';
import type { GraphEdge, GraphNode } from '@/components/terminal/types';
import type { PlanEvent, PlatformSearchProgress, SearchEvent, SearchResult, SocialPlatformKey } from '@/components/terminal/PipelineTimeline';
import type { TimelineItem } from '@/components/terminal/EvidenceTimeline';

import type {
  EvidenceItem,
  ExecutiveBrief,
  KeywordCoverageItem,
  LiveDebugLog,
  PerfSummary,
  RunIssue,
  RunIssueLevel,
  Session,
  SessionSnapshotArtifacts,
  SessionSnapshotMeta,
  SessionsListResponse,
  SocialCard,
  SocialNarrative,
  StepDurationsMs,
  TraceResponse,
} from './terminal-types';
import {
  PLATFORM_ORDER,
  LIVE_DEBUG_LOG_LIMIT,
  RUN_ISSUE_LIMIT,
  LAST_ACTIVE_SESSION_KEY,
} from './terminal-constants';
import {
  hasObjectKeys,
  preferNonEmptyArray,
  preferNonEmptyMap,
  normalizePipelineStep,
  now,
  normalizePerfSummary,
  normalizeStepDurations,
  stepDurationsFromTraceEvents,
  buildSeries,
  isUuid,
} from './terminal-utils';
import { eventToLiveDebugLog } from './terminal-debug-log';

const SNAPSHOT_SESSION_RETRY_DELAYS_MS = [300, 600, 1200, 2400];

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/* ------------------------------------------------------------------ */
/*  Deps type – everything the hook reads from Terminal                */
/* ------------------------------------------------------------------ */

export interface SnapshotHydrationDeps {
  /* URL-derived values */
  searchParams: ReturnType<typeof import('next/navigation').useSearchParams>;
  queryTopic: string;

  /* State the hook reads */
  session: Session | null;
  running: boolean;
  snapshotMode: boolean;
  setSnapshotMode: React.Dispatch<React.SetStateAction<boolean>>;

  /* Refs the hook reads / writes */
  runInFlightRef: React.MutableRefObject<boolean>;
  runAbortRef: React.MutableRefObject<AbortController | null>;

  /* Setters the hook calls */
  setRunning: (v: boolean) => void;
  setSession: React.Dispatch<React.SetStateAction<Session | null>>;
  setTopic: (v: string) => void;
  setPlan: React.Dispatch<React.SetStateAction<PlanEvent | null>>;
  setSearch: React.Dispatch<React.SetStateAction<SearchEvent | null>>;
  setWarnings: React.Dispatch<React.SetStateAction<string[]>>;
  setRunIssues: React.Dispatch<React.SetStateAction<RunIssue[]>>;
  setRunMeta: React.Dispatch<React.SetStateAction<{ provider: string } | null>>;
  setPerfSummary: React.Dispatch<React.SetStateAction<PerfSummary | null>>;
  setStepDurationsMs: React.Dispatch<React.SetStateAction<StepDurationsMs>>;
  setCurrentStepStartedAt: React.Dispatch<React.SetStateAction<number | null>>;
  setKeywordCoverage: React.Dispatch<React.SetStateAction<KeywordCoverageItem[]>>;
  setCollectStats: React.Dispatch<React.SetStateAction<{
    collected: number;
    target: number;
    deepTarget: number;
    platformCounts: Record<string, number>;
  } | null>>;
  setPlatformSearchProgress: React.Dispatch<
    React.SetStateAction<Partial<Record<SocialPlatformKey, PlatformSearchProgress>>>
  >;
  setDiscoverySearchProgress: React.Dispatch<React.SetStateAction<{
    collected: number;
    target: number;
    keywordsDone: number;
    keywordsTotal: number;
    reason?: string;
  } | null>>;
  setDiscoveryCoverage: React.Dispatch<React.SetStateAction<{ totalFound: number; domains: string[] }>>;
  setTrace: React.Dispatch<React.SetStateAction<TraceResponse | null>>;
  setTraceOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setTraceError: React.Dispatch<React.SetStateAction<string | null>>;
  setDebugTab: React.Dispatch<React.SetStateAction<'plan' | 'search'>>;
  setAllPostsSearchText: React.Dispatch<React.SetStateAction<string>>;
  setAllPostsSourceFilter: React.Dispatch<React.SetStateAction<string>>;
  setAllPostsKeywordFilter: React.Dispatch<React.SetStateAction<string>>;
  setAllPostsGroupBy: React.Dispatch<React.SetStateAction<'none' | 'keyword' | 'platform' | 'source' | 'day'>>;
  setScrapedExplorerScope: React.Dispatch<React.SetStateAction<'included' | 'excluded'>>;
  setKeywordReviewPlatform: React.Dispatch<React.SetStateAction<'all' | 'reddit' | 'x' | 'linkedin'>>;
  setKeywordReviewSearch: React.Dispatch<React.SetStateAction<string>>;
  setKeywordReviewKeyword: React.Dispatch<React.SetStateAction<string>>;
  setChatMode: React.Dispatch<React.SetStateAction<'fetch' | 'explain'>>;
  setChatPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setFlowFocusNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setFlowFocusEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setTimelineItems: React.Dispatch<React.SetStateAction<TimelineItem[]>>;
  setLiveDebugLogs: React.Dispatch<React.SetStateAction<LiveDebugLog[]>>;
  replaceUrlWithSessionId: (sessionId: string) => void;
}

/* ------------------------------------------------------------------ */
/*  Hook                                                              */
/* ------------------------------------------------------------------ */

export function useSnapshotHydration(deps: SnapshotHydrationDeps) {
  const {
    searchParams,
    queryTopic,
    session,
    running,
    snapshotMode,
    setSnapshotMode,
    runInFlightRef,
    runAbortRef,
    setRunning,
    setSession,
    setTopic,
    setPlan,
    setSearch,
    setWarnings,
    setRunIssues,
    setRunMeta,
    setPerfSummary,
    setStepDurationsMs,
    setCurrentStepStartedAt,
    setKeywordCoverage,
    setCollectStats,
    setPlatformSearchProgress,
    setDiscoverySearchProgress,
    setDiscoveryCoverage,
    setTrace,
    setTraceOpen,
    setTraceError,
    setDebugTab,
    setAllPostsSearchText,
    setAllPostsSourceFilter,
    setAllPostsKeywordFilter,
    setAllPostsGroupBy,
    setScrapedExplorerScope,
    setKeywordReviewPlatform,
    setKeywordReviewSearch,
    setKeywordReviewKeyword,
    setChatMode,
    setChatPanelOpen,
    setSelectedNodeId,
    setSelectedEdgeId,
    setFlowFocusNodeId,
    setFlowFocusEdgeId,
    setDrawerOpen,
    setTimelineItems,
    setLiveDebugLogs,
    replaceUrlWithSessionId,
  } = deps;

  /* ---- own state ------------------------------------------------- */
  const [snapshotLoading, setSnapshotLoading] = useState(false);

  const hydratedSnapshotIdRef = useRef<string | null>(null);
  const bootstrapTriedRef = useRef(false);

  /* ---- derived --------------------------------------------------- */
  const snapshotSessionId = useMemo(() => {
    const id = searchParams.get('sessionId') || '';
    return isUuid(id) ? id : null;
  }, [searchParams]);
  const snapshotOpening = Boolean(snapshotSessionId && session?.id !== snapshotSessionId);
  const snapshotReadOnly = snapshotMode || snapshotLoading || snapshotOpening;

  /* ---- hydrateSnapshot ------------------------------------------- */
  const hydrateSnapshot = useCallback(async (sessionId: string) => {
    if (!isUuid(sessionId)) return;
    setSnapshotLoading(true);
    setSnapshotMode(true);
    setRunning(false);
    runInFlightRef.current = false;
    runAbortRef.current?.abort();
    runAbortRef.current = null;
    setTraceError(null);

    try {
      const shouldRetryMissingSession = session?.id === sessionId;
      let res: Response | null = null;
      let failureText = '';

      for (let attempt = 0; attempt <= SNAPSHOT_SESSION_RETRY_DELAYS_MS.length; attempt += 1) {
        res = await fetch(apiPath(`/api/sessions/events?sessionId=${encodeURIComponent(sessionId)}&limit=600`), {
          cache: 'no-store',
        });
        if (res.ok) break;

        failureText = await res.text().catch(() => '');
        const shouldRetry =
          shouldRetryMissingSession && res.status === 404 && attempt < SNAPSHOT_SESSION_RETRY_DELAYS_MS.length;
        if (!shouldRetry) break;
        await delay(SNAPSHOT_SESSION_RETRY_DELAYS_MS[attempt]!);
      }
      if (!res?.ok) {
        throw new Error(
          failureText
            ? `Snapshot load failed (${res?.status ?? 'unknown'}): ${failureText}`
            : `Snapshot load failed (${res?.status ?? 'unknown'})`,
        );
      }

      const data = (await res.json()) as TraceResponse;
      setTrace(data);
      setTraceOpen(false);

      const meta = ((data.session.meta || {}) as SessionSnapshotMeta) || {};
      const artifacts = (meta.artifacts || {}) as SessionSnapshotArtifacts;
      const topic = String(data.session.topic || '');
      const startedAt = Date.parse(data.session.created_at) || now();
      let normalizedResults:
        | {
            brief?: ExecutiveBrief | null;
            narratives?: SocialNarrative[];
            evidence?: EvidenceItem[];
            cards?: SocialCard[];
            map?: { nodes?: GraphNode[]; edges?: GraphEdge[] };
            coverage?: Record<string, unknown>;
          }
        | null = null;
      try {
        const resultsRes = await fetch(apiPath(`/api/sessions/results?sessionId=${encodeURIComponent(sessionId)}`), {
          cache: 'no-store',
        });
        if (resultsRes.ok) {
          const payload = (await resultsRes.json()) as any;
          normalizedResults = {
            brief: payload?.brief || null,
            narratives: Array.isArray(payload?.narratives) ? payload.narratives : [],
            evidence: Array.isArray(payload?.evidence) ? payload.evidence : [],
            cards: Array.isArray(payload?.cards) ? payload.cards : [],
            map: payload?.map && typeof payload.map === 'object' ? payload.map : undefined,
            coverage: payload?.coverage && typeof payload.coverage === 'object' ? payload.coverage : undefined,
          };
        }
      } catch {
        // Fallback to session meta artifacts when normalized results are unavailable.
      }

      const fallbackSeries = buildSeries(startedAt);
      const normalizedMap = preferNonEmptyMap(normalizedResults?.map, {
        nodes: Array.isArray(artifacts.nodes) ? (artifacts.nodes as GraphNode[]) : [],
        edges: Array.isArray(artifacts.edges) ? (artifacts.edges as GraphEdge[]) : [],
      });
      const normalizedCards = preferNonEmptyArray(
        Array.isArray(normalizedResults?.cards) ? normalizedResults.cards : undefined,
        Array.isArray(artifacts.cards) ? (artifacts.cards as SocialCard[]) : [],
      );
      const normalizedNarratives = preferNonEmptyArray(
        Array.isArray(normalizedResults?.narratives) ? normalizedResults.narratives : undefined,
        Array.isArray(artifacts.narratives) ? (artifacts.narratives as SocialNarrative[]) : [],
      );
      const normalizedCoverage =
        hasObjectKeys(normalizedResults?.coverage) || !hasObjectKeys(artifacts.coverage)
          ? ((normalizedResults?.coverage as Record<string, unknown> | undefined) || null)
          : ((artifacts.coverage as Record<string, unknown>) || null);
      const normalizedEvidence = Array.isArray(normalizedResults?.evidence) && normalizedResults.evidence.length
        ? normalizedResults.evidence
        : Array.isArray(artifacts.evidence)
          ? artifacts.evidence
          : [];

      setSession({
        id: data.session.id,
        topic,
        startedAt,
        step: normalizePipelineStep(String(data.session.step || 'ready')),
        progress: typeof data.session.progress === 'number' ? data.session.progress : 1,
        tape: Array.isArray(artifacts.tape) ? artifacts.tape : [],
        clusters: Array.isArray(artifacts.clusters) ? artifacts.clusters : [],
        nodes: normalizedMap.nodes,
        edges: normalizedMap.edges,
        evidence: normalizedEvidence,
        cards: normalizedCards,
        excludedCards: Array.isArray(artifacts.excludedCards) ? artifacts.excludedCards : [],
        narratives: normalizedNarratives,
        brief: normalizedResults?.brief || artifacts.brief || null,
        coverage: normalizedCoverage,
        series: fallbackSeries.y,
        seriesTs: fallbackSeries.t,
        snapshotMode: true,
      });

      setRunMeta({
        provider: typeof meta.provider === 'string' ? meta.provider : 'openai',
      });
      setTopic(topic);
      const planFromEvents = data.events
        .slice()
        .reverse()
        .find((ev) => ev.type === 'plan' && ev.payload && typeof ev.payload === 'object')?.payload as PlanEvent | undefined;
      const restoredPlan = meta.plan || planFromEvents || null;
      setPlan(restoredPlan);
      const keywordMap = new Map<string, KeywordCoverageItem>();
      for (const query of (restoredPlan?.queries || []).slice(0, 10)) {
        keywordMap.set(query, { query, posts: [] });
      }
      for (const ev of data.events) {
        if (ev.type !== 'search.partial' || !ev.payload || typeof ev.payload !== 'object') continue;
        const payload = ev.payload as any;
        const query = typeof payload.query === 'string' ? payload.query : '';
        if (!query) continue;
        const existing: KeywordCoverageItem = keywordMap.get(query) || { query, posts: [] };
        const posts = Array.isArray(payload.queryResults)
          ? payload.queryResults
              .map((item: any) => ({
                title: String(item?.title || item?.url || ''),
                url: String(item?.url || ''),
                snippet: typeof item?.snippet === 'string' ? item.snippet : undefined,
                platform: typeof item?.platform === 'string' ? item.platform : undefined,
                domain: typeof item?.domain === 'string' ? item.domain : undefined,
              }))
              .filter((item: SearchResult & { platform?: string; domain?: string }) => item.url)
          : existing.posts;
        keywordMap.set(query, {
          ...existing,
          added: typeof payload.added === 'number' ? payload.added : existing.added,
          rawAdded: typeof payload.rawAdded === 'number' ? payload.rawAdded : existing.rawAdded,
          found: typeof payload.found === 'number' ? payload.found : existing.found,
          foundTotal: typeof payload.foundTotal === 'number' ? payload.foundTotal : existing.foundTotal,
          platformCounts:
            payload.platformCounts && typeof payload.platformCounts === 'object'
              ? {
                  reddit: Number((payload.platformCounts as any).reddit || 0),
                  x: Number((payload.platformCounts as any).x || 0),
                  linkedin: Number((payload.platformCounts as any).linkedin || 0),
                }
              : existing.platformCounts,
          completedPlatforms:
            typeof payload.completedPlatforms === 'number' ? payload.completedPlatforms : existing.completedPlatforms,
          expectedPlatforms: typeof payload.expectedPlatforms === 'number' ? payload.expectedPlatforms : existing.expectedPlatforms,
          posts,
        });
      }
      setKeywordCoverage(Array.from(keywordMap.values()).slice(0, 10));
      const collectEvent = data.events
        .slice()
        .reverse()
        .find((ev) => ev.type === 'collect.progress' && ev.payload && typeof ev.payload === 'object')?.payload as any;
      if (collectEvent) {
        setCollectStats({
          collected: Number(collectEvent.collected || 0),
          target: Number(collectEvent.target || 0),
          deepTarget: Number(collectEvent.deepTarget || 0),
          platformCounts:
            collectEvent.platformCounts && typeof collectEvent.platformCounts === 'object'
              ? Object.fromEntries(
                  Object.entries(collectEvent.platformCounts as Record<string, unknown>).map(([k, v]) => [k, Number(v || 0)]),
                )
              : {},
        });
      } else {
        setCollectStats(null);
      }
      const restoredPlatformProgress: Partial<Record<SocialPlatformKey, PlatformSearchProgress>> = {};
      for (const ev of data.events) {
        if (ev.type !== 'search.platform.progress' || !ev.payload || typeof ev.payload !== 'object') continue;
        const payload = ev.payload as any;
        const platform = typeof payload.platform === 'string' ? (payload.platform as SocialPlatformKey) : null;
        if (!platform || !PLATFORM_ORDER.includes(platform)) continue;
        restoredPlatformProgress[platform] = {
          collected: Number(payload.collected || 0),
          target: Number(payload.target || 0),
          keywordsDone: Number(payload.keywordsDone || 0),
          keywordsTotal: Number(payload.keywordsTotal || 0),
          perKeywordTarget: Number(payload.perKeywordTarget || 0) || undefined,
          reason: typeof payload.reason === 'string' ? payload.reason : undefined,
        };
      }
      const redditProgressEvent = data.events
        .slice()
        .reverse()
        .find((ev) => ev.type === 'search.reddit.progress' && ev.payload && typeof ev.payload === 'object')
        ?.payload as any;
      if (redditProgressEvent && !restoredPlatformProgress.reddit) {
        restoredPlatformProgress.reddit = {
          collected: Number(redditProgressEvent.collected || 0),
          target: Number(redditProgressEvent.target || 0),
          keywordsDone: Number(redditProgressEvent.keywordsDone || 0),
          keywordsTotal: Number(redditProgressEvent.keywordsTotal || 0),
          perKeywordTarget: Number(redditProgressEvent.perKeywordTarget || 0) || undefined,
          reason: typeof redditProgressEvent.reason === 'string' ? redditProgressEvent.reason : undefined,
        };
      }
      setPlatformSearchProgress(restoredPlatformProgress);
      const discoveryProgressEvent = data.events
        .slice()
        .reverse()
        .find((ev) => ev.type === 'search.discovery.progress' && ev.payload && typeof ev.payload === 'object')
        ?.payload as any;
      if (discoveryProgressEvent) {
        setDiscoverySearchProgress({
          collected: Number(discoveryProgressEvent.collected || 0),
          target: Number(discoveryProgressEvent.target || 0),
          keywordsDone: Number(discoveryProgressEvent.keywordsDone || 0),
          keywordsTotal: Number(discoveryProgressEvent.keywordsTotal || 0),
          reason: typeof discoveryProgressEvent.reason === 'string' ? discoveryProgressEvent.reason : undefined,
        });
      } else {
        setDiscoverySearchProgress(null);
      }
      const searchCoverageEvent = data.events
        .slice()
        .reverse()
        .find((ev) => ev.type === 'search.coverage' && ev.payload && typeof ev.payload === 'object')
        ?.payload as any;
      if (searchCoverageEvent) {
        const domains = Array.isArray(searchCoverageEvent.discoveryDomains)
          ? (searchCoverageEvent.discoveryDomains as unknown[])
              .map((v) => String(v || '').trim())
              .filter(Boolean)
              .slice(0, 20)
          : [];
        setDiscoveryCoverage({
          totalFound: Number(searchCoverageEvent.totalFoundDiscovery || 0),
          domains,
        });
      } else {
        setDiscoveryCoverage({ totalFound: 0, domains: [] });
      }
      setDebugTab('plan');
      setAllPostsSearchText('');
      setAllPostsSourceFilter('all');
      setAllPostsKeywordFilter('all');
      setAllPostsGroupBy('keyword');
      setScrapedExplorerScope('included');
      setKeywordReviewPlatform('reddit');
      setKeywordReviewSearch('');
      setKeywordReviewKeyword((restoredPlan?.queries || [])[0] || '');
      setSearch(null);
      const summaryFromMeta = normalizePerfSummary(meta.perf);
      const summaryFromTrace = normalizePerfSummary(
        data.events
          .slice()
          .reverse()
          .find((ev) => ev.type === 'perf.summary')?.payload,
      );
      const perf = summaryFromMeta || summaryFromTrace || null;
      setPerfSummary(perf);
      const fromSummary = normalizeStepDurations(perf?.stepDurationsMs);
      const fromMarks = stepDurationsFromTraceEvents(data.events);
      setStepDurationsMs(Object.keys(fromSummary).length ? fromSummary : fromMarks);
      setCurrentStepStartedAt(null);
      const restoredIssues = data.events
        .filter((ev) => ev.type === 'warn' || ev.type === 'error')
        .map((ev) => {
          const ts = Date.parse(ev.created_at) || now();
          const level: RunIssueLevel = ev.type === 'error' ? 'error' : 'warn';
          const payload = ev.payload as Record<string, unknown>;
          const fallback = level === 'error' ? 'Unknown error' : 'Warning';
          return {
            id: `issue_hist_${ev.id}`,
            ts,
            level,
            event: level === 'error' ? 'error' : 'warn',
            message: String(payload?.message || fallback),
          } satisfies RunIssue;
        })
        .slice(-RUN_ISSUE_LIMIT);
      setRunIssues(restoredIssues);
      setWarnings(restoredIssues.map((issue) => issue.message));
      const restoredDebugLogs = data.events
        .map((ev) => {
          const ts = Date.parse(ev.created_at) || now();
          const formatted = eventToLiveDebugLog(ev.type, ev.payload);
          if (!formatted) return null;
          return {
            id: `dbg_hist_${ev.id}`,
            ts,
            event: ev.type,
            level: formatted.level,
            message: formatted.message,
          } satisfies LiveDebugLog;
        })
        .filter((item): item is LiveDebugLog => Boolean(item))
        .slice(-LIVE_DEBUG_LOG_LIMIT);
      setLiveDebugLogs(restoredDebugLogs);
      setChatMode('explain');
      setChatPanelOpen(false);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setFlowFocusNodeId(null);
      setFlowFocusEdgeId(null);
      setDrawerOpen(false);

      const nextTimeline: TimelineItem[] = [];
      for (const ev of data.events) {
        const ts = Date.parse(ev.created_at) || now();
        if (ev.type === 'warn') {
          const payload = ev.payload as Record<string, unknown>;
          nextTimeline.push({
            id: `tl_hist_warn_${ev.id}`,
            ts,
            kind: 'note',
            title: 'Warning',
            subtitle: String(payload.message || ''),
            tags: ['warn'],
          });
        }
      }

      for (const ev of normalizedEvidence) {
        nextTimeline.push({
          id: `tl_hist_ev_${ev.id}`,
          ts: typeof ev.publishedAt === 'number' ? ev.publishedAt : startedAt,
          kind: 'evidence',
          title: ev.title,
          subtitle: ev.source,
          evidenceIds: [ev.id],
          tags: [...(ev.aiSummary?.catalysts || []).slice(0, 4), ...(ev.aiSummary?.entities || []).slice(0, 2)],
        });
      }
      setTimelineItems(nextTimeline.sort((a, b) => a.ts - b.ts).slice(-280));
      replaceUrlWithSessionId(data.session.id);
    } catch (e) {
      if (hydratedSnapshotIdRef.current === sessionId) {
        hydratedSnapshotIdRef.current = null;
      }
      const message = e instanceof Error ? e.message : 'Failed to load snapshot';
      setTraceError(message);
      setSnapshotMode(false);
    } finally {
      setSnapshotLoading(false);
    }
  }, [replaceUrlWithSessionId, session?.id]);

  /* ---- hydrateLatestSession -------------------------------------- */
  const hydrateLatestSession = useCallback(async () => {
    if (bootstrapTriedRef.current) return;
    bootstrapTriedRef.current = true;
    try {
      const res = await fetch(apiPath('/api/sessions?limit=1'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as SessionsListResponse;
      const first = Array.isArray(data?.sessions) ? data.sessions[0] : null;
      const id = typeof first?.id === 'string' ? first.id : '';
      if (!isUuid(id)) return;
      if (hydratedSnapshotIdRef.current === id) return;
      hydratedSnapshotIdRef.current = id;
      await hydrateSnapshot(id);
    } catch {
      // Bootstrap fallback is best effort.
    }
  }, [hydrateSnapshot]);

  /* ---- hydration effects ----------------------------------------- */

  // Effect 1: hydrate from URL ?sessionId= param
  useEffect(() => {
    if (!snapshotSessionId) {
      hydratedSnapshotIdRef.current = null;
      return;
    }
    if (running || runInFlightRef.current) return;
    if (hydratedSnapshotIdRef.current === snapshotSessionId) return;
    hydratedSnapshotIdRef.current = snapshotSessionId;
    void hydrateSnapshot(snapshotSessionId);
  }, [hydrateSnapshot, running, snapshotSessionId]);

  // Effect 2: hydrate current session if it has no artifacts loaded
  useEffect(() => {
    const id = session?.id;
    if (!id || !isUuid(id)) return;
    if (snapshotSessionId === id) return;
    if (running || runInFlightRef.current) return;
    if (snapshotLoading || snapshotMode) return;

    const hasLoadedArtifacts = Boolean(
      session?.brief ||
        session?.evidence?.length ||
        session?.cards?.length ||
        session?.narratives?.length ||
        session?.nodes?.length ||
        session?.edges?.length ||
        session?.clusters?.length ||
        session?.tape?.length,
    );
    if (hasLoadedArtifacts) return;

    if (hydratedSnapshotIdRef.current === id) return;
    hydratedSnapshotIdRef.current = id;
    void hydrateSnapshot(id);
  }, [
    hydrateSnapshot,
    running,
    session?.brief,
    session?.cards?.length,
    session?.clusters?.length,
    session?.edges?.length,
    session?.evidence?.length,
    session?.id,
    session?.narratives?.length,
    session?.nodes?.length,
    session?.tape?.length,
    snapshotLoading,
    snapshotMode,
    snapshotSessionId,
  ]);

  // Effect 3: bootstrap from localStorage or latest session
  useEffect(() => {
    if (snapshotSessionId) return;
    if (queryTopic) return;
    if (session) return;
    if (snapshotLoading || running || runInFlightRef.current) return;
    if (typeof window === 'undefined') return;

    const stored = window.localStorage.getItem(LAST_ACTIVE_SESSION_KEY) || '';
    if (isUuid(stored)) {
      if (hydratedSnapshotIdRef.current === stored) return;
      hydratedSnapshotIdRef.current = stored;
      void hydrateSnapshot(stored);
      return;
    }
    void hydrateLatestSession();
  }, [hydrateLatestSession, hydrateSnapshot, queryTopic, running, session, snapshotLoading, snapshotSessionId]);

  // Effect 4: persist active session id to localStorage
  useEffect(() => {
    const id = session?.id;
    if (!id || !isUuid(id)) return;
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LAST_ACTIVE_SESSION_KEY, id);
  }, [session?.id]);

  return {
    hydrateSnapshot,
    hydrateLatestSession,
    snapshotLoading,
    snapshotSessionId,
    snapshotOpening,
    snapshotReadOnly,
    setSnapshotLoading,
    hydratedSnapshotIdRef,
    bootstrapTriedRef,
  };
}
