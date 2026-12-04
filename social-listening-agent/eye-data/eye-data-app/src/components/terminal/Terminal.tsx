'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileCheck,
  Gauge,
  Globe,
  Info,
  Maximize2,
  Network,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

import { cn, apiPath } from '@/lib/utils';
import { streamPipelineRun } from '@/lib/run-transport';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LoadRipple } from '@/components/ui/load-ripple';
import { Modal } from '@/components/ui/Modal';
import { Panel } from '@/components/ui/Panel';
import { EvidenceGraph } from '@/components/terminal/EvidenceGraph';
import { EvidenceFlow } from '@/components/terminal/EvidenceFlow';
import { EvidenceMindMap } from '@/components/terminal/EvidenceMindMap';
import { EvidenceTimeline, type TimelineItem } from '@/components/terminal/EvidenceTimeline';
import { EvidenceViewToggle, type EvidenceView } from '@/components/terminal/EvidenceViewToggle';
import type { GraphEdge, GraphNode } from '@/components/terminal/types';
import {
  PipelineTimeline,
  type PipelineStep,
  type PlanEvent,
  type PlatformSearchProgress,
  type SearchEvent,
  type SearchResult,
  type SocialPlatformKey,
} from '@/components/terminal/PipelineTimeline';
import { ActivityCard, type QueryQueueItem, type ScrapeQueueItem } from '@/components/terminal/ActivityCard';

import type {
  ChatMessage,
  DebugLogLevel,
  EvidenceItem,
  ExecutiveBrief,
  IconKey,
  KeywordCoverageItem,
  LiveDebugLog,
  PerfSummary,
  RunIssue,
  RunIssueLevel,
  SentimentLabel,
  Session,
  SessionSnapshotArtifacts,
  SessionSnapshotMeta,
  SessionsListResponse,
  SocialCard,
  SocialNarrative,
  StepDurationsMs,
  StoryCluster,
  TapeItem,
  TraceEventRow,
  TraceResponse,
} from './terminal-types';
import { SENTIMENT_ORDER } from './terminal-types';
import {
  STEP_LABEL,
  TIMED_PIPELINE_STEPS,
  PLATFORM_ORDER,
  LIVE_DEBUG_LOG_LIMIT,
  RUN_ISSUE_LIMIT,
  CHAT_SUGGESTIONS,
  TOPIC_TYPED_EXAMPLES,
  TOPIC_QUICK_STARTS,
  LAST_ACTIVE_SESSION_KEY,
} from './terminal-constants';
import {
  hasObjectKeys,
  preferNonEmptyArray,
  preferNonEmptyMap,
  socialPlatformLabel,
  isLowSignalNarrativeLabel,
  pruneLowSignalNarrativesFromMap,
  normalizePipelineStep,
  compactPlatformCounts,
  elapsedLabelFromPayload,
  now,
  formatTime,
  domainFromUrl,
  platformFromUrl,
  shortenText,
  normalizeKeywordLabel,
  asFiniteNumber,
  formatElapsedMs,
  normalizePerfSummary,
  normalizeStepDurations,
  stepDurationsFromTraceEvents,
  toneForTag,
  sanitizeExcerpt,
  normalizeToken,
  normalizeSlugToken,
  topicSlugCandidates,
  inferSelfPostHandle,
  isLikelySelfPost,
  parseReferenceTokens,
  copyToClipboard,
  uniqueTagsFromSession,
  buildSeries,
  guessTopicFromQuery,
  isUuid,
  socialPlatformDisplay,
  buildSentimentReadout,
  buildSentimentActions,
} from './terminal-utils';
import { formatIconKeyLabel, iconKeyDescription, iconKeyGlyph, sentimentVisual } from './terminal-icon-helpers';
import { eventToLiveDebugLog } from './terminal-debug-log';
import { EmptyCard, WorkspaceLoading, Drawer } from './terminal-sub-components';
import { useTerminalRun } from './useTerminalRun';
import { useSnapshotHydration } from './useSnapshotHydration';
import { useCardFiltering } from './useCardFiltering';
import { ExecutiveBriefPanel } from './ExecutiveBriefPanel';
import { ScrapedPostsExplorerPanel } from './ScrapedPostsExplorerPanel';
import { FullscreenGraphModal } from './FullscreenGraphModal';
import { ChatPanel } from './ChatPanel';

export function Terminal() {
  const searchParams = useSearchParams();
  const [topic, setTopic] = useState('');
  const [typedTopicHint, setTypedTopicHint] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [plan, setPlan] = useState<PlanEvent | null>(null);
  const [search, setSearch] = useState<SearchEvent | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [runIssues, setRunIssues] = useState<RunIssue[]>([]);
  const [runMeta, setRunMeta] = useState<{ provider: string } | null>(null);
  const [perfSummary, setPerfSummary] = useState<PerfSummary | null>(null);
  const [stepDurationsMs, setStepDurationsMs] = useState<StepDurationsMs>({});
  const [currentStepStartedAt, setCurrentStepStartedAt] = useState<number | null>(null);
  const [liveNowMs, setLiveNowMs] = useState(now());

  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const [queryQueue, setQueryQueue] = useState<QueryQueueItem[]>([]);
  const [keywordCoverage, setKeywordCoverage] = useState<KeywordCoverageItem[]>([]);
  const [scrapeQueue, setScrapeQueue] = useState<ScrapeQueueItem[]>([]);
  const [summariesCount, setSummariesCount] = useState(0);
  const [graphVariant, setGraphVariant] = useState<string | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const [debugDrawerOpen, setDebugDrawerOpen] = useState(false);
  const [timingsDrawerOpen, setTimingsDrawerOpen] = useState(false);
  const [issuesDrawerOpen, setIssuesDrawerOpen] = useState(false);
  const [traceLoading, setTraceLoading] = useState(false);
  const [traceError, setTraceError] = useState<string | null>(null);
  const [trace, setTrace] = useState<TraceResponse | null>(null);
  const traceInFlightRef = useRef(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [chatPanelOpen, setChatPanelOpen] = useState(false);
  const [snapshotMode, setSnapshotMode] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [liveDebugLogs, setLiveDebugLogs] = useState<LiveDebugLog[]>([]);
  const [panelOpen, setPanelOpen] = useState({
    tape: false,
    sources: false,
    narratives: false,
  });
  const [cardPlatformFilter, setCardPlatformFilter] = useState<'all' | 'reddit' | 'x' | 'linkedin' | 'other'>('all');
  const [cardSentimentFilter, setCardSentimentFilter] = useState<'all' | SentimentLabel>('all');
  const [cardNarrativeFilter, setCardNarrativeFilter] = useState<string>('all');
  const [cardTagFilter, setCardTagFilter] = useState<IconKey | 'all'>('all');
  const [cardDepthFilter, setCardDepthFilter] = useState<'all' | 'rich' | 'compact'>('all');
  const [cardTimeRange, setCardTimeRange] = useState<'all' | '24h' | '7d' | '30d'>('all');
  const [briefSentimentFocus, setBriefSentimentFocus] = useState<SentimentLabel>('neutral');
  const [hideSelfPosts, setHideSelfPosts] = useState(false);
  const [cardFeedView, setCardFeedView] = useState<'analyzed' | 'all_posts'>('all_posts');
  const [allPostsSearchText, setAllPostsSearchText] = useState('');
  const [allPostsSourceFilter, setAllPostsSourceFilter] = useState<string>('all');
  const [allPostsKeywordFilter, setAllPostsKeywordFilter] = useState<string>('all');
  const [allPostsGroupBy, setAllPostsGroupBy] = useState<'none' | 'keyword' | 'platform' | 'source' | 'day'>('keyword');
  const [scrapedExplorerScope, setScrapedExplorerScope] = useState<'included' | 'excluded'>('included');
  const [scrapedCardsView, setScrapedCardsView] = useState<'split' | 'post' | 'ai'>('split');
  const [insightSort, setInsightSort] = useState<'quality' | 'recent' | 'confidence'>('quality');
  const [insightFlipped, setInsightFlipped] = useState<Record<string, boolean>>({});
  const [keywordReviewKeyword, setKeywordReviewKeyword] = useState<string>('');
  const [keywordReviewPlatform, setKeywordReviewPlatform] = useState<'all' | 'reddit' | 'x' | 'linkedin'>('reddit');
  const [keywordReviewSearch, setKeywordReviewSearch] = useState('');
  const [debugTab, setDebugTab] = useState<'plan' | 'search'>('plan');
  const [collectStats, setCollectStats] = useState<{
    collected: number;
    target: number;
    deepTarget: number;
    platformCounts: Record<string, number>;
  } | null>(null);
  const [platformSearchProgress, setPlatformSearchProgress] = useState<
    Partial<Record<SocialPlatformKey, PlatformSearchProgress>>
  >({});
  const [discoverySearchProgress, setDiscoverySearchProgress] = useState<{
    collected: number;
    target: number;
    keywordsDone: number;
    keywordsTotal: number;
    reason?: string;
  } | null>(null);
  const [discoveryCoverage, setDiscoveryCoverage] = useState<{ totalFound: number; domains: string[] }>({
    totalFound: 0,
    domains: [],
  });

  const [debugBrowserLogs, setDebugBrowserLogs] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [chatMode, setChatMode] = useState<'fetch' | 'explain'>('fetch');
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'm0',
      role: 'assistant',
      content:
        'Start empty, then build: ask a topic and I will stream sources, a graph map, and narrative clusters.',
      createdAt: now(),
    },
  ]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [flowFocusNodeId, setFlowFocusNodeId] = useState<string | null>(null);
  const [flowFocusEdgeId, setFlowFocusEdgeId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTitle, setDrawerTitle] = useState('Inspector');
  const [drawerNote, setDrawerNote] = useState<string | null>(null);
  const [drawerEvidence, setDrawerEvidence] = useState<EvidenceItem[]>([]);

  const autoBriefSentRef = useRef<string | null>(null);
  const autoBriefInFlightRef = useRef(false);

  const [evidenceView, setEvidenceView] = useState<EvidenceView>('flow');
  const [graphFullscreen, setGraphFullscreen] = useState(false);
  const [graphFitSignal, setGraphFitSignal] = useState(0);


  const autoRunTopicRef = useRef<string | null>(null);
  const latestSearchResultsRef = useRef<string[]>([]);
  const consoleSessionIdRef = useRef<string | null>(null);

  const queryTopic = useMemo(() => {
    const raw = searchParams.get('q') || searchParams.get('topic') || '';
    return raw.trim();
  }, [searchParams]);
  const queryRunAt = useMemo(() => searchParams.get('runAt') || '', [searchParams]);
  const autoRunKey = useMemo(() => `${queryTopic}::${queryRunAt}`, [queryRunAt, queryTopic]);

  const replaceUrlWithSessionId = useCallback((sessionId: string) => {
    if (typeof window === 'undefined') return;
    if (!isUuid(sessionId)) return;
    const params = new URLSearchParams(window.location.search);
    const sameSession = params.get('sessionId') === sessionId;
    const hasAutoRunParams = params.has('q') || params.has('topic') || params.has('runAt');
    if (sameSession && !hasAutoRunParams) return;
    params.set('sessionId', sessionId);
    params.delete('q');
    params.delete('topic');
    params.delete('runAt');
    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, []);


  useEffect(() => {
    if (!copiedKey) return;
    const t = window.setTimeout(() => setCopiedKey(null), 1200);
    return () => window.clearTimeout(t);
  }, [copiedKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qp = new URLSearchParams(window.location.search);
    const enabled = qp.get('debug') === '1';
    setDebugBrowserLogs(enabled);
  }, []);

  const appendTimeline = useCallback((item: TimelineItem) => {
    setTimelineItems((prev) => {
      const next = [...prev.filter((x) => x.id !== item.id), item];
      next.sort((a, b) => a.ts - b.ts);
      return next.slice(-260);
    });
  }, []);

  const appendLiveDebugLog = useCallback((event: string, payload: unknown, ts?: number) => {
    const formatted = eventToLiveDebugLog(event, payload);
    if (!formatted) return;
    const stamp = typeof ts === 'number' ? ts : now();
    setLiveDebugLogs((prev) => {
      const entry: LiveDebugLog = {
        id: `dbg_${stamp}_${Math.random().toString(16).slice(2, 8)}`,
        ts: stamp,
        event,
        level: formatted.level,
        message: formatted.message,
      };
      return [...prev, entry].slice(-LIVE_DEBUG_LOG_LIMIT);
    });
  }, []);

  const appendRunIssue = useCallback((level: RunIssueLevel, message: string, ts?: number) => {
    const trimmed = String(message || '').trim();
    if (!trimmed) return;
    const stamp = typeof ts === 'number' ? ts : now();
    setRunIssues((prev) => {
      const next: RunIssue = {
        id: `issue_${level}_${stamp}_${Math.random().toString(16).slice(2, 8)}`,
        ts: stamp,
        level,
        event: level === 'error' ? 'error' : 'warn',
        message: trimmed,
      };
      return [...prev, next].slice(-RUN_ISSUE_LIMIT);
    });
  }, []);

  const { start, running, setRunning, runAbortRef, runInFlightRef } = useTerminalRun({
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
  });

  const {
    hydrateSnapshot,
    hydrateLatestSession,
    snapshotLoading,
    snapshotSessionId,
    snapshotOpening,
    snapshotReadOnly,
    setSnapshotLoading,
    hydratedSnapshotIdRef,
    bootstrapTriedRef,
  } = useSnapshotHydration({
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
  });

  useEffect(() => {
    const heartbeatEnabled = debugBrowserLogs || process.env.NODE_ENV !== 'production';
    if (!heartbeatEnabled) return;
    if (!running || !session) return;
    // Only log on step changes — no per-second spam.
    const sessionShort = String(session.id || '').slice(0, 8) || 'local';
    const rp = platformSearchProgress.reddit;
    const xp = platformSearchProgress.x;
    const lp = platformSearchProgress.linkedin;
    const counts = [
      rp ? `r:${rp.collected}/${rp.target}` : 'r:-',
      xp ? `x:${xp.collected}/${xp.target}` : 'x:-',
      lp ? `li:${lp.collected}/${lp.target}` : 'li:-',
    ].join(' | ');
    const collectLabel = collectStats ? `${collectStats.collected}/${collectStats.target}` : 'n/a';
    const cards = Array.isArray(session.cards) ? session.cards.length : 0;
    const stepMs = currentStepStartedAt ? Math.max(0, now() - currentStepStartedAt) : 0;
    console.info(
      `[eye-data][${sessionShort}] step=${session.step} (${formatElapsedMs(stepMs)}) · search[${counts}] · collect=${collectLabel} · cards=${cards} · summaries=${summariesCount}`,
    );
    return () => {};
  }, [
    collectStats,
    currentStepStartedAt,
    debugBrowserLogs,
    perfSummary?.api,
    platformSearchProgress,
    running,
    session,
    summariesCount,
  ]);

  useEffect(() => {
    if (!running && !currentStepStartedAt) return;
    const tick = window.setInterval(() => setLiveNowMs(now()), 1000);
    return () => window.clearInterval(tick);
  }, [currentStepStartedAt, running]);

  useEffect(() => {
    if (topic.trim()) {
      setTypedTopicHint('');
      return;
    }

    let stopped = false;
    let timer: number | null = null;
    let phraseIndex = 0;
    let charIndex = 0;
    let deleting = false;

    const schedule = (ms: number) => {
      timer = window.setTimeout(tick, ms);
    };

    const tick = () => {
      if (stopped) return;
      const phrase = TOPIC_TYPED_EXAMPLES[phraseIndex % TOPIC_TYPED_EXAMPLES.length];

      if (!deleting) {
        charIndex = Math.min(phrase.length, charIndex + 1);
        setTypedTopicHint(phrase.slice(0, charIndex));
        if (charIndex === phrase.length) {
          deleting = true;
          schedule(1200);
          return;
        }
        schedule(30);
        return;
      }

      charIndex = Math.max(0, charIndex - 1);
      setTypedTopicHint(phrase.slice(0, charIndex));
      if (charIndex === 0) {
        deleting = false;
        phraseIndex += 1;
        schedule(240);
        return;
      }
      schedule(18);
    };

    schedule(300);
    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [topic]);

  const evidenceById = useMemo(() => {
    const map = new Map<string, EvidenceItem>();
    (session?.evidence ?? []).forEach((e) => map.set(e.id, e));
    return map;
  }, [session?.evidence]);

  const tapeTagsByEvidenceId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const t of session?.tape ?? []) {
      const key = String(t.evidenceId || '');
      if (!key) continue;
      const prev = map.get(key) || [];
      prev.push(...(t.tags || []));
      map.set(key, prev);
    }
    for (const [k, arr] of map.entries()) {
      const uniq = Array.from(new Set(arr.map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 8);
      map.set(k, uniq);
    }
    return map;
  }, [session?.tape]);

  const sourceStats = useMemo(() => {
    const map = new Map<string, { source: string; count: number; latestAt: number; latestKind: EvidenceItem['timeKind'] }>();
    for (const ev of session?.evidence ?? []) {
      const key = String(ev.source || 'unknown');
      const prev = map.get(key);
      const ts = typeof ev.publishedAt === 'number' ? ev.publishedAt : 0;
      const kind = ev.timeKind;
      if (!prev) {
        map.set(key, { source: key, count: 1, latestAt: ts, latestKind: kind });
      } else {
        prev.count += 1;
        if (ts > prev.latestAt) {
          prev.latestAt = ts;
          prev.latestKind = kind;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.latestAt - a.latestAt);
  }, [session?.evidence]);

  const tapeStats = useMemo(() => {
    const tape = session?.tape ?? [];
    const uniqueSources = new Set<string>();
    const tagCounts = new Map<string, number>();
    let pub = 0;
    let seen = 0;

    for (const t of tape) {
      if (t?.source) uniqueSources.add(String(t.source));
      for (const raw of t?.tags ?? []) {
        const tag = String(raw || '').trim();
        if (!tag) continue;
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    for (const ev of session?.evidence ?? []) {
      if (ev.timeKind === 'published') pub += 1;
      else seen += 1;
    }

    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    return {
      headlineCount: tape.length,
      uniqueSourceCount: uniqueSources.size,
      topTags,
      evidenceCount: session?.evidence?.length ?? 0,
      publishedCount: pub,
      seenCount: seen,
    };
  }, [session?.evidence, session?.tape]);

  const narrativeStats = useMemo(() => {
    const clusters =
      session?.narratives?.length
        ? session.narratives.map((narrative, idx) => ({
            id: `tmp_${idx}`,
            title: narrative.title,
            summary: narrative.summary,
            momentum: narrative.momentum,
            evidenceIds: narrative.topPostIds,
            related: [narrative.iconKey],
          }))
        : session?.clusters ?? [];
    const counts = { rising: 0, steady: 0, fading: 0 };
    for (const c of clusters) counts[c.momentum] += 1;
    return { count: clusters.length, ...counts };
  }, [session?.clusters, session?.narratives]);

  const narrativeOptions = useMemo(() => {
    return (session?.narratives || []).map((narrative) => ({
      id: narrative.narrativeId,
      title: narrative.title,
    }));
  }, [session?.narratives]);

  const narrativeTitleById = useMemo(() => {
    return new Map((session?.narratives || []).map((narrative) => [narrative.narrativeId, narrative.title]));
  }, [session?.narratives]);

  const cardFilterResult = useCardFiltering(
    {
      cardPlatformFilter,
      cardSentimentFilter,
      cardNarrativeFilter,
      cardTagFilter,
      cardDepthFilter,
      cardTimeRange,
      hideSelfPosts,
      allPostsSearchText,
      allPostsSourceFilter,
      allPostsKeywordFilter,
      allPostsGroupBy,
      scrapedExplorerScope,
      insightSort,
      keywordReviewKeyword,
      keywordReviewPlatform,
      keywordReviewSearch,
      briefSentimentFocus,
      cardPlatformFilterForBrief: cardPlatformFilter,
    },
    { session, plan, topic, keywordCoverage },
  );

  const {
    planKeywords,
    keywordRows,
    selfPostTopicSlugs,
    selfPostCount,
    filteredCards,
    briefSentimentExplorer,
    briefSentimentDetails,
    briefReasonFocus,
    briefFocusPosts,
    briefFocusHighlights,
    allPostCards,
    scrapedExplorerSourceCards,
    scrapedExplorerCards,
    allPostSourceOptions,
    allPostsKeywordOptions,
    keywordReviewOptions,
    keywordReviewCards,
    keywordReviewSearchRows,
    groupedAllPostCards,
    postInsightCards,
    postInsightSummary,
  } = cardFilterResult;

  const debugSearchStats = useMemo(() => {
    const byPlatform = { reddit: 0, x: 0, linkedin: 0 };
    let found = 0;
    let discoveryFound = 0;
    for (const row of keywordRows) {
      found += Number(row.found || 0);
      discoveryFound += Number(row.discoveryFound || 0);
      byPlatform.reddit += Number(row.platformCounts?.reddit || 0);
      byPlatform.x += Number(row.platformCounts?.x || 0);
      byPlatform.linkedin += Number(row.platformCounts?.linkedin || 0);
    }
    const discoveryTotal = Math.max(discoveryFound, Number(discoveryCoverage.totalFound || 0));
    return { found, discoveryFound: discoveryTotal, byPlatform };
  }, [discoveryCoverage.totalFound, keywordRows]);

  const orderedPlatformProgress = useMemo(() => {
    return PLATFORM_ORDER.map((platform) => ({
      platform,
      progress: platformSearchProgress[platform] || null,
    })).filter((row) => row.progress);
  }, [platformSearchProgress]);

  const hasBriefDrilldown = cardTagFilter !== 'all';
  const briefLeadTheme = briefSentimentDetails.reasons[0] || null;
  const briefPrimaryTheme = briefReasonFocus || briefLeadTheme;
  const briefPlatformMix = (Object.entries(briefSentimentDetails.platformCounts || {}) as Array<
    [SocialCard['platform'], number]
  >)
    .filter(([, count]) => Number(count) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  const briefReadout = buildSentimentReadout({
    sentiment: briefSentimentFocus,
    count: briefSentimentDetails.count,
    percent: briefSentimentDetails.percent,
    themeLabel: briefPrimaryTheme?.label || null,
    platformLabel: briefSentimentDetails.topPlatform ? socialPlatformDisplay(briefSentimentDetails.topPlatform) : null,
  });
  const briefSuggestedActions = buildSentimentActions({
    sentiment: briefSentimentFocus,
    themeLabel: briefPrimaryTheme?.label || null,
    platformLabel: briefSentimentDetails.topPlatform ? socialPlatformDisplay(briefSentimentDetails.topPlatform) : null,
  });

  useEffect(() => {
    if (!briefSentimentExplorer.total) return;
    if (briefSentimentDetails?.count) return;
    const next = SENTIMENT_ORDER
      .map((sentiment) => ({ sentiment, count: briefSentimentExplorer.bySentiment[sentiment].count }))
      .sort((a, b) => b.count - a.count)
      .find((item) => item.count > 0)?.sentiment;
    if (next && next !== briefSentimentFocus) setBriefSentimentFocus(next);
  }, [briefSentimentDetails?.count, briefSentimentExplorer, briefSentimentFocus]);

  useEffect(() => {
    if (!keywordReviewOptions.length) {
      if (keywordReviewKeyword) setKeywordReviewKeyword('');
      return;
    }
    if (!keywordReviewKeyword) {
      setKeywordReviewKeyword(keywordReviewOptions[0]!);
      return;
    }
    const selected = keywordReviewKeyword.toLowerCase();
    const hasMatch = keywordReviewOptions.some((option) => option.toLowerCase() === selected);
    if (!hasMatch) setKeywordReviewKeyword(keywordReviewOptions[0]!);
  }, [keywordReviewKeyword, keywordReviewOptions]);

  const keywordReviewCount = keywordReviewCards.length || keywordReviewSearchRows.length;
  const keywordReviewIndex = keywordReviewOptions.findIndex((option) => option === keywordReviewKeyword);

  useEffect(() => {
    if (!postInsightCards.length) {
      if (Object.keys(insightFlipped).length) setInsightFlipped({});
      return;
    }
    const valid = new Set(postInsightCards.map((card) => card.postId));
    const currentKeys = Object.keys(insightFlipped);
    if (!currentKeys.length) return;
    const next: Record<string, boolean> = {};
    let changed = false;
    for (const key of currentKeys) {
      if (valid.has(key)) next[key] = insightFlipped[key] ?? false;
      else changed = true;
    }
    if (changed) setInsightFlipped(next);
  }, [insightFlipped, postInsightCards]);

  const visibleCards = cardFeedView === 'all_posts' ? allPostCards : filteredCards;

  const topNarrativeFocus = useMemo(() => {
    return (session?.narratives || []).slice(0, 3).map((narrative) => narrative.narrativeId);
  }, [session?.narratives]);

  const openEvidence = useCallback(
    (title: string, evidenceIds: string[], note?: string | null) => {
      const items = evidenceIds
        .map((id) => evidenceById.get(id))
        .filter((v): v is EvidenceItem => Boolean(v));
      setDrawerTitle(title);
      setDrawerNote(note ? note : null);
      setDrawerEvidence(items);
      if (!graphFullscreen) setDrawerOpen(true);
    },
    [evidenceById, graphFullscreen],
  );

  const fetchTrace = useCallback(async (sessionId: string) => {
    if (!isUuid(sessionId)) return;
    if (traceInFlightRef.current) return;
    traceInFlightRef.current = true;
    setTraceLoading(true);
    setTraceError(null);
    try {
      const res = await fetch(apiPath(`/api/sessions/events?sessionId=${encodeURIComponent(sessionId)}&limit=400`), {
        cache: 'no-store',
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text ? `Trace fetch failed (${res.status}): ${text}` : `Trace fetch failed (${res.status})`);
      }
      const data = (await res.json()) as TraceResponse;
      setTrace(data);
      const perfFromMeta = normalizePerfSummary((data.session.meta as Record<string, unknown> | undefined)?.perf);
      const perfFromEvents = normalizePerfSummary(
        data.events
          .slice()
          .reverse()
          .find((ev) => ev.type === 'perf.summary')?.payload,
      );
      const perf = perfFromMeta || perfFromEvents || null;
      setPerfSummary(perf);
      const fromSummary = normalizeStepDurations(perf?.stepDurationsMs);
      const fromMarks = stepDurationsFromTraceEvents(data.events);
      setStepDurationsMs(Object.keys(fromSummary).length ? fromSummary : fromMarks);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Trace fetch failed';
      setTraceError(message);
      setTrace(null);
    } finally {
      traceInFlightRef.current = false;
      setTraceLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    runAbortRef.current?.abort();
    runAbortRef.current = null;
    runInFlightRef.current = false;
    setRunning(false);
    setSession(null);
    setPlan(null);
    setSearch(null);
    setWarnings([]);
    setRunIssues([]);
    setRunMeta(null);
    setPerfSummary(null);
    setStepDurationsMs({});
    setCurrentStepStartedAt(null);
    setLiveNowMs(now());
    consoleSessionIdRef.current = null;
    setLastQuestion(null);
    setQueryQueue([]);
    setKeywordCoverage([]);
    setScrapeQueue([]);
    setSummariesCount(0);
    setGraphVariant(null);
    setTraceOpen(false);
    setIssuesDrawerOpen(false);
    setTraceLoading(false);
    setTraceError(null);
    setTrace(null);
    traceInFlightRef.current = false;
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
    setSnapshotLoading(false);
    setSelectedTag(null);
    setTimelineItems([]);
    setLiveDebugLogs([]);
    setPanelOpen({
      tape: false,
      sources: false,
      narratives: false,
    });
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
    setMessages([
      {
        id: 'm0',
        role: 'assistant',
        content:
          'Start empty, then build: ask a topic and I will stream sources, a graph map, and narrative clusters.',
        createdAt: now(),
      },
    ]);
    setChatInput('');
    setChatMode('fetch');
  }, []);

  // NOTE: `start` callback extracted to useTerminalRun hook

  useEffect(() => {
    if (!traceOpen) return;
    const id = session?.id;
    if (!id || !isUuid(id)) return;
    void fetchTrace(id);
  }, [fetchTrace, session?.id, traceOpen]);

  useEffect(() => {
    if (snapshotSessionId) return;
    if (!queryTopic) {
      autoRunTopicRef.current = null;
      return;
    }
    if (autoRunTopicRef.current === autoRunKey) return;
    if (running || runInFlightRef.current) return;
    autoRunTopicRef.current = autoRunKey;
    setTopic(queryTopic);
    void start(queryTopic).catch(() => undefined);
  }, [autoRunKey, queryTopic, running, snapshotSessionId, start]);

  const runChat = useCallback(
    (q: string) => {
      const cleaned = q.trim();
      if (!cleaned) return;

      const inferred = guessTopicFromQuery(cleaned);
      const topicForRun = inferred || (session ? topic : cleaned);

      setMessages((prev) => [
        ...prev,
        { id: `m_${Math.random().toString(16).slice(2)}`, role: 'user', content: cleaned, createdAt: now() },
      ]);
      setChatInput('');
      setTopic(topicForRun);
      setLastQuestion(cleaned);
      void start(topicForRun, cleaned).catch(() => undefined);
    },
    [session, start, topic],
  );

  const askWithContext = useCallback(
    async (q: string, opts?: { focusEvidenceIds?: string[] }) => {
      const cleaned = q.trim();
      if (!cleaned) return;
      if (!session || !isUuid(session.id)) {
        // No server session to load artifacts from; fall back to a fetch run.
        runChat(cleaned);
        return;
      }

      setMessages((prev) => [
        ...prev,
        { id: `m_${Math.random().toString(16).slice(2)}`, role: 'user', content: cleaned, createdAt: now() },
      ]);
      setChatInput('');

      const mentions = Array.from(new Set((cleaned.match(/@([a-zA-Z0-9_-]+)/g) || []).map((m) => m.slice(1))));
      const mentionEvidence = mentions.filter((m) => /^ev_[a-z0-9_:-]+$/i.test(m));
      const mentionNodes = mentions.filter((m) => /^n_[a-z0-9_:-]+$/i.test(m));
      const mentionTags = mentions.filter((m) => !/^ev_[a-z0-9_:-]+$/i.test(m) && !/^n_[a-z0-9_:-]+$/i.test(m));

      const mentionNodeEvidence = mentionNodes.flatMap((nodeId) =>
        (session?.edges || [])
          .filter((e) => e.from === nodeId || e.to === nodeId)
          .flatMap((e) => e.evidenceIds || []),
      );
      const mentionTagEvidence = mentionTags.flatMap((tag) =>
        (session?.evidence || [])
          .filter((ev) => {
            const tags = [
              ...(tapeTagsByEvidenceId.get(ev.id) || []),
              ...(ev.aiSummary?.catalysts || []),
              ...(ev.aiSummary?.entities || []),
            ].map((t) => String(t || '').toLowerCase());
            return tags.includes(tag.toLowerCase());
          })
          .map((ev) => ev.id),
      );
      const effectiveFocus = Array.from(
        new Set([...(opts?.focusEvidenceIds || []), ...mentionEvidence, ...mentionNodeEvidence, ...mentionTagEvidence]),
      ).slice(0, 24);

      try {
        const res = await fetch(apiPath('/api/chat'), {
          method: 'POST',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sessionId: session.id,
            message: cleaned,
            ...(effectiveFocus.length ? { focusEvidenceIds: effectiveFocus } : null),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `Chat failed (${res.status})`);
        const content = typeof data?.content === 'string' ? data.content.trim() : '';
        setMessages((prev) => [
          ...prev,
          {
            id: `m_${Math.random().toString(16).slice(2)}`,
            role: 'assistant',
            content: content || 'No response.',
            createdAt: now(),
          },
        ]);
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Chat failed';
        setMessages((prev) => [
          ...prev,
          { id: `m_${Math.random().toString(16).slice(2)}`, role: 'assistant', content: `Error: ${message}`, createdAt: now() },
        ]);
      }
    },
    [runChat, session, tapeTagsByEvidenceId],
  );

  const fetchAutoBrief = useCallback(
    async (opts: { sessionId: string; topic: string; focusEvidenceIds: string[] }) => {
      if (!isUuid(opts.sessionId)) return;
      if (autoBriefInFlightRef.current) return;
      autoBriefInFlightRef.current = true;

      try {
        const res = await fetch(apiPath('/api/chat'), {
          method: 'POST',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sessionId: opts.sessionId,
            message: `Give a short paragraph (3-5 sentences, no bullets) explaining what is happening with ${opts.topic} right now. Cite evidence IDs like [ev_3].`,
            ...(opts.focusEvidenceIds.length ? { focusEvidenceIds: opts.focusEvidenceIds.slice(0, 24) } : null),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `Brief failed (${res.status})`);
        const content = typeof data?.content === 'string' ? data.content.trim() : '';
        if (!content) return;
        setMessages((prev) => [
          ...prev,
          {
            id: `m_${Math.random().toString(16).slice(2)}`,
            role: 'assistant',
            content: `Brief: ${content}`,
            createdAt: now(),
          },
        ]);
      } catch {
        // Silent failure: the run results are still usable.
      } finally {
        autoBriefInFlightRef.current = false;
      }
    },
    [],
  );

  const rerun = useCallback(() => {
    const t = session?.topic || topic;
    if (!t.trim()) return;
    void start(t, lastQuestion || undefined).catch(() => undefined);
  }, [lastQuestion, session?.topic, start, topic]);

  useEffect(() => {
    if (!session) return;
    // After a run exists, default chat to "explain" so users can ask follow-ups without re-running.
    setChatMode('explain');
  }, [session?.id]);

  useEffect(() => {
    if (!session || !isUuid(session.id)) return;
    if (snapshotReadOnly) return;
    if (running) return;
    if (session.step !== 'ready') return;
    if (!session.evidence.length) return;
    if (autoBriefSentRef.current === session.id) return;

    autoBriefSentRef.current = session.id;
    const focusEvidenceIds = Array.from(new Set((session.tape || []).map((t) => String(t.evidenceId || '')).filter(Boolean))).slice(0, 24);
    void fetchAutoBrief({ sessionId: session.id, topic: session.topic, focusEvidenceIds });
  }, [fetchAutoBrief, running, session, snapshotReadOnly]);

  useEffect(() => {
    if (!session) return;
    if (selectedNodeId) {
      const node = session.nodes.find((n) => n.id === selectedNodeId);
      if (!node) return;
      const edges = session.edges.filter((e) => e.from === node.id || e.to === node.id);
      const ids = Array.from(new Set(edges.flatMap((e) => e.evidenceIds)));
      if (ids.length) openEvidence(`Node: ${node.label}`, ids);
    }
  }, [openEvidence, selectedNodeId, session]);

  useEffect(() => {
    if (!session) return;
    if (selectedEdgeId) {
      const edge = session.edges.find((e) => e.id === selectedEdgeId);
      if (!edge) return;
      openEvidence(
        `Edge: ${edge.type.replace(/_/g, ' ')} (${Math.round(edge.confidence * 100)}%)`,
        edge.evidenceIds,
        edge.rationale || null,
      );
    }
  }, [openEvidence, selectedEdgeId, session]);

  const isEmpty = session === null;
  const stepLabel = session ? STEP_LABEL[session.step] : STEP_LABEL.idle;
  const progress = session?.progress ?? 0;
  const liveTotalMs = session ? Math.max(0, liveNowMs - session.startedAt) : 0;
  const totalElapsedMs = perfSummary?.totalMs || liveTotalMs;
  const activeStepMs = currentStepStartedAt ? Math.max(0, liveNowMs - currentStepStartedAt) : 0;
  const currentStepSpentMs = (() => {
    if (!session) return 0;
    if (running && currentStepStartedAt) return activeStepMs;
    const fromSummary = perfSummary?.stepDurationsMs?.[session.step];
    return typeof fromSummary === 'number' ? fromSummary : 0;
  })();
  const effectiveStepDurationsMs = useMemo(() => {
    const out: StepDurationsMs = { ...stepDurationsMs };
    const fromSummary = normalizeStepDurations(perfSummary?.stepDurationsMs);
    for (const [step, ms] of Object.entries(fromSummary)) {
      const key = normalizePipelineStep(step);
      if (key === 'idle') continue;
      out[key] = Math.max(out[key] || 0, ms);
    }
    if (session?.step && running && currentStepStartedAt) {
      out[session.step] = Math.max(out[session.step] || 0, activeStepMs);
    }
    return out;
  }, [activeStepMs, currentStepStartedAt, perfSummary?.stepDurationsMs, running, session?.step, stepDurationsMs]);
  const stageTimingRows = useMemo(
    () =>
      TIMED_PIPELINE_STEPS.map((step) => ({
        step,
        label: STEP_LABEL[step],
        ms: Math.max(0, Math.round(effectiveStepDurationsMs[step] || 0)),
      })),
    [effectiveStepDurationsMs],
  );
  const slowestStageRows = useMemo(
    () => [...stageTimingRows].filter((row) => row.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 3),
    [stageTimingRows],
  );

  const debugLogStats = useMemo(() => {
    const out = { info: 0, warn: 0, error: 0, ok: 0 };
    for (const item of liveDebugLogs) {
      out[item.level] += 1;
    }
    return out;
  }, [liveDebugLogs]);

  const debugLogRows = useMemo(() => {
    return [...liveDebugLogs].sort((a, b) => b.ts - a.ts).slice(0, 180);
  }, [liveDebugLogs]);
  const issueStats = useMemo(() => {
    let warn = 0;
    let error = 0;
    for (const issue of runIssues) {
      if (issue.level === 'error') error += 1;
      else warn += 1;
    }
    return { total: runIssues.length, warn, error };
  }, [runIssues]);
  const issueRows = useMemo(() => [...runIssues].sort((a, b) => b.ts - a.ts), [runIssues]);
  const topPerfApi = perfSummary?.api?.[0] || null;
  const topPerfApis = useMemo(() => (perfSummary?.api || []).slice(0, 6), [perfSummary?.api]);
  const hasUserMessage = useMemo(() => messages.some((m) => m.role === 'user'), [messages]);
  const showChatSuggestions = !running && !hasUserMessage;
  const togglePanel = useCallback((k: keyof typeof panelOpen) => {
    setPanelOpen((prev) => ({ ...prev, [k]: !prev[k] }));
  }, []);

  const tagOptions = useMemo(() => uniqueTagsFromSession(session), [session]);

  const workspaceGraph = useMemo(() => {
    if (!session) return { nodes: [] as GraphNode[], edges: [] as GraphEdge[] };

    const allNodes = session.nodes || [];
    const allEdges = session.edges || [];
    if (!selectedTag) {
      return pruneLowSignalNarrativesFromMap(allNodes, allEdges);
    }

    const matchEvidenceIds = new Set<string>();
    for (const ev of session.evidence || []) {
      const tags = [
        ...(tapeTagsByEvidenceId.get(ev.id) || []),
        ...(ev.aiSummary?.catalysts || []),
        ...(ev.aiSummary?.entities || []),
      ];
      if (tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())) {
        matchEvidenceIds.add(ev.id);
      }
    }

    const keptEdges = allEdges.filter((e) => e.evidenceIds.some((id) => matchEvidenceIds.has(id)));
    const keepNodeIds = new Set<string>();
    for (const e of keptEdges) {
      keepNodeIds.add(e.from);
      keepNodeIds.add(e.to);
    }
    const keptNodes = allNodes.filter((n) => keepNodeIds.has(n.id));
    return pruneLowSignalNarrativesFromMap(keptNodes, keptEdges);
  }, [selectedTag, session, tapeTagsByEvidenceId]);
  const hasWorkspaceGraph = workspaceGraph.nodes.length > 0;

  const timelineData = useMemo(() => {
    const cardsByEvidenceId = new Map<string, SocialCard[]>();
    for (const card of session?.cards || []) {
      const key = String(card.evidenceId || '').trim();
      if (!key) continue;
      const list = cardsByEvidenceId.get(key) || [];
      list.push(card);
      cardsByEvidenceId.set(key, list);
    }

    const out = timelineItems
      .filter((it) => it.kind !== 'step')
      .map((it) => {
        const evIds = Array.isArray(it.evidenceIds) ? it.evidenceIds : [];
        if (!evIds.length) return it;
        const linkedCards = evIds.flatMap((id) => cardsByEvidenceId.get(String(id)) || []);
        if (!linkedCards.length) return it;

        const sentimentCounts: Record<SentimentLabel, number> = { positive: 0, negative: 0, mixed: 0, neutral: 0 };
        const groupCounts = new Map<string, number>();
        const classifierTags = new Set<string>();

        for (const card of linkedCards) {
          sentimentCounts[card.sentimentLabel] += 1;
          for (const narrativeId of card.narrativeIds || []) {
            const label = narrativeTitleById.get(narrativeId);
            if (!label) continue;
            groupCounts.set(label, (groupCounts.get(label) || 0) + 1);
          }
          if (!card.narrativeIds?.length) {
            const fallbackGroup = formatIconKeyLabel(card.iconKey);
            groupCounts.set(fallbackGroup, (groupCounts.get(fallbackGroup) || 0) + 1);
          }
          for (const tag of [card.iconKey, ...card.riskTags, ...card.opportunityTags]) {
            classifierTags.add(`clf:${formatIconKeyLabel(tag)}`);
          }
        }

        const dominantSentiment =
          [...SENTIMENT_ORDER]
            .sort((a, b) => sentimentCounts[b] - sentimentCounts[a])[0] || null;
        const dominantGroup =
          [...groupCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || undefined;

        const mergedTags = Array.from(
          new Set([
            ...(it.tags || []),
            ...(dominantGroup ? [`group:${dominantGroup}`] : []),
            ...(dominantSentiment ? [`sentiment:${dominantSentiment}`] : []),
            ...Array.from(classifierTags).slice(0, 4),
          ]),
        ).slice(0, 10);

        return {
          ...it,
          tags: mergedTags,
          sentiment: dominantSentiment || undefined,
          group: dominantGroup,
        };
      });
    return out;
  }, [narrativeTitleById, session?.cards, timelineItems]);

  const mentionState = useMemo(() => {
    const m = chatInput.match(/@([a-zA-Z0-9_-]*)$/);
    if (!m) return { active: false, query: '', items: [] as string[] };
    const query = (m[1] || '').toLowerCase();
    const nodeIds = (workspaceGraph.nodes || []).map((n) => n.id);
    const evidenceIds = (session?.evidence || []).map((e) => e.id);
    const items = Array.from(new Set([...nodeIds, ...evidenceIds, ...tagOptions]))
      .filter((v) => v.toLowerCase().includes(query))
      .slice(0, 12);
    return { active: true, query, items };
  }, [chatInput, session?.evidence, tagOptions, workspaceGraph.nodes]);

  const renderMessageContent = useCallback(
    (content: string) => {
      const parts = content.split(/(\[[^\]]{1,64}\])/g).filter(Boolean);
      return parts.map((part, idx) => {
        const m = part.match(/^\[([^\]]{1,64})\]$/);
        if (!m) return <span key={`txt_${idx}`}>{part}</span>;
        const token = m[1] || '';
        if (/^ev_[a-z0-9_:-]+$/i.test(token)) {
          return (
            <button
              key={`tok_${idx}`}
              type="button"
              className="mx-0.5 inline-flex rounded-full border border-[rgba(20,184,166,0.4)] bg-[rgba(20,184,166,0.14)] px-2 py-0.5 text-[11px] text-[rgba(170,250,238,0.96)]"
              onClick={() => openEvidence(`Evidence: ${token}`, [token])}
            >
              [{token}]
            </button>
          );
        }
        if (/^n_[a-z0-9_:-]+$/i.test(token)) {
          return (
            <button
              key={`tok_${idx}`}
              type="button"
              className="mx-0.5 inline-flex rounded-full border border-[rgba(0,102,255,0.45)] bg-[rgba(0,102,255,0.14)] px-2 py-0.5 text-[11px] text-[rgba(170,209,255,0.96)]"
              onClick={() => {
                setSelectedNodeId(token);
                setSelectedEdgeId(null);
              }}
            >
              [{token}]
            </button>
          );
        }
        return (
          <button
            key={`tok_${idx}`}
            type="button"
            className="mx-0.5 inline-flex rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] text-white/72"
            onClick={() => setSelectedTag(token)}
          >
            [{token}]
          </button>
        );
      });
    },
    [openEvidence],
  );

  return (
    <div className="min-h-screen">
      <div className="bg-terminal fixed inset-0 -z-10" />

      <header className="relative z-10">
        <div className="mx-auto max-w-[1520px] px-4 py-3">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-2xl">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[rgba(0,102,255,0.2)] via-[rgba(37,126,255,0.08)] to-[rgba(116,188,255,0.15)] opacity-75" />
            <div className="relative space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/"
                    className="inline-flex h-8 items-center rounded-full border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-white/68 transition hover:bg-white/[0.06]"
                  >
                    Home
                  </Link>
                  <Link
                    href="/terminal"
                    className="inline-flex h-8 items-center rounded-full border border-[rgba(0,102,255,0.38)] bg-[rgba(0,102,255,0.14)] px-3 text-[11px] font-semibold text-[rgba(174,212,255,0.96)]"
                  >
                    Terminal
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-8 items-center rounded-full border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-white/68 transition hover:bg-white/[0.06]"
                    title="View stored sessions"
                  >
                    Dashboard
                  </Link>
                  <Link
                    href="/how-it-works"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-white/68 transition hover:bg-white/[0.06]"
                    title="Architecture and docs"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Architecture
                  </Link>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIssuesDrawerOpen(true)}
                    className={cn(
                      'h-8 border-white/12 bg-white/[0.03] px-3 text-[11px]',
                      issueStats.error > 0
                        ? 'border-[rgba(255,82,28,0.35)] bg-[rgba(255,82,28,0.1)] text-[rgba(255,212,198,0.95)]'
                        : issueStats.warn > 0
                          ? 'border-[rgba(255,190,125,0.35)] bg-[rgba(255,190,125,0.1)] text-[rgba(255,224,182,0.95)]'
                          : '',
                    )}
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Issues
                    {issueStats.total > 0 ? (
                      <span className="mono rounded-full border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] leading-none">
                        {issueStats.total}
                      </span>
                    ) : null}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTimingsDrawerOpen(true)}
                    disabled={!session}
                    className="h-8 border-white/12 bg-white/[0.03] px-3 text-[11px]"
                  >
                    <Gauge className="h-4 w-4" />
                    Timings
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDebugDrawerOpen(true)}
                    className="h-8 border-white/12 bg-white/[0.03] px-3 text-[11px]"
                  >
                    <Activity className="h-4 w-4" />
                    Debug
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={rerun}
                    disabled={!session || running}
                    className="h-8 border-white/12 bg-white/[0.03] px-3 text-[11px]"
                  >
                    <RefreshCw className={cn('h-4 w-4', running ? 'animate-spin' : '')} />
                    Re-run
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/10 bg-white/5">
                    <Network className="h-5 w-5 text-white/80" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold tracking-[0.22em] text-white/50">BRIGHT DATA</div>
                    <div className="text-lg font-semibold text-white/90">Eye Data Social Terminal</div>
                  </div>
                  <div className="hidden items-center gap-2 lg:flex">
                    <div className="h-2 w-2 rounded-full bg-[var(--teal)] shadow-[0_0_0_5px_rgba(20,184,166,0.12)]" />
                    <div className="text-xs text-white/55">Session: {stepLabel}</div>
                  </div>
                </div>

                <div className="w-full space-y-2 lg:w-[min(900px,62vw)]">
                  <form
                    className="flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.035] px-2 py-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (running || !topic.trim()) return;
                      void start(topic).catch(() => undefined);
                    }}
                  >
                    <Input
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="h-10 flex-1 border-0 bg-transparent text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
                      placeholder={typedTopicHint || 'Ask a social question... sentiment, complaints, alternatives'}
                      aria-label="Topic prompt"
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      size="icon"
                      disabled={running || !topic.trim()}
                      className="h-9 w-9 border-white/12 bg-[rgba(0,102,255,0.12)] hover:bg-[rgba(0,102,255,0.18)]"
                      title={running ? 'Running...' : 'Generate'}
                      aria-label={running ? 'Running' : 'Generate'}
                    >
                      {running ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    </Button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TOPIC_QUICK_STARTS.map((example) => (
                        <button
                          key={example}
                          type="button"
                          className="inline-flex h-7 items-center rounded-full border border-white/12 bg-white/[0.03] px-3 text-[11px] text-white/62 transition hover:bg-white/[0.07] hover:text-white/85"
                          onClick={() => setTopic(example)}
                          disabled={running}
                        >
                          {example}
                        </button>
                      ))}
                    </div>

                  </div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-3">
                <PipelineTimeline
                  step={session?.step ?? 'idle'}
                  progress={progress}
                  provider={runMeta?.provider}
                  plan={plan}
                  search={search}
                  evidenceSources={(session?.evidence ?? []).map((e) => e.source)}
                  evidenceCount={session?.evidence.length ?? 0}
                  nodesCount={workspaceGraph.nodes.length}
                  edgesCount={workspaceGraph.edges.length}
                  clustersCount={session?.narratives?.length || session?.clusters.length || 0}
                  warningsCount={warnings.length}
                  platformSearchProgress={platformSearchProgress}
                  minimal
                  className="mt-0 border-0 bg-transparent px-0 py-0"
                />

                <div className="relative mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-1.5 rounded-full bg-gradient-to-r from-[rgba(0,102,255,0.95)] via-[rgba(58,142,255,0.9)] to-[rgba(151,214,255,0.86)] transition-[width] duration-500"
                      style={{ width: `${Math.round(progress * 100)}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-white/50">{Math.round(progress * 100)}%</div>
                </div>

                {snapshotMode ? (
                  <div className="mt-1">
                    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-[rgba(173,212,255,0.9)]">
                      Snapshot mode
                    </span>
                  </div>
                ) : null}
                {session ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Badge className="mono">elapsed {formatElapsedMs(totalElapsedMs)}</Badge>
                    <Badge className="mono">
                      {stepLabel} {formatElapsedMs(currentStepSpentMs)}
                    </Badge>
                    {orderedPlatformProgress.map((row) => (
                      <Badge key={`top_platform_${row.platform}`} tone="teal" className="mono">
                        {socialPlatformLabel(row.platform).toLowerCase()} {row.progress!.collected}/{row.progress!.target}
                      </Badge>
                    ))}
                    {warnings.length ? <Badge tone="orange">{warnings.length} warning{warnings.length === 1 ? '' : 's'}</Badge> : null}
                  </div>
                ) : null}
                {session ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-white/52">
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5">
                      Stage timings moved to Timings panel
                    </span>
                    {slowestStageRows.map((row) => (
                      <Badge key={`stage_timing_top_${row.step}`} className="mono">
                        {row.label} {formatElapsedMs(row.ms)}
                      </Badge>
                    ))}
                    {topPerfApi ? (
                      <Badge className="mono">
                        api {topPerfApi.name} {formatElapsedMs(topPerfApi.totalMs)}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1520px] px-4 pb-12">
        <div className={cn('grid gap-5', chatPanelOpen ? 'xl:grid-cols-[minmax(0,1fr)_400px]' : 'grid-cols-1')}>
          <div className="min-w-0 space-y-5">
          <Panel
            title="Keyword Planner"
            icon={<Search className="h-4 w-4" />}
          >
            <details className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2">
              <summary className="cursor-pointer list-none rounded-xl px-1 py-1 transition hover:bg-white/[0.04]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-white/84">Keywords</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Badge className="mono">keywords {planKeywords.length || keywordRows.length}</Badge>
                    {plan ? <Badge className="mono">{plan.usedAI ? 'ai' : 'fallback'}</Badge> : null}
                    <Badge className="mono">social {debugSearchStats.found}</Badge>
                    <Badge className="mono">web {debugSearchStats.discoveryFound}</Badge>
                    {discoverySearchProgress?.target ? (
                      <Badge className="mono">
                        web kw {discoverySearchProgress.keywordsDone}/{discoverySearchProgress.keywordsTotal}
                      </Badge>
                    ) : null}
                    {collectStats ? <Badge className="mono">collect {collectStats.collected}/{collectStats.target}</Badge> : null}
                    <span className="inline-flex items-center gap-1 rounded-full border border-[rgba(0,102,255,0.35)] bg-[rgba(0,102,255,0.14)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[rgba(170,209,255,0.95)]">
                      <ChevronDown className="h-3 w-3" />
                      Open
                    </span>
                  </div>
                </div>
              </summary>

              {!planKeywords.length ? (
                <div className="mt-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/60">
                  No keywords yet.
                </div>
              ) : (
                <>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {planKeywords.map((keyword) => {
                      const copyKey = `planner.kw.${keyword}`;
                      return (
                        <button
                          key={`plan_kw_simple_${keyword}`}
                          type="button"
                          title={`Copy keyword: ${keyword}`}
                          className="rounded-full border border-[rgba(0,102,255,0.38)] bg-[rgba(0,102,255,0.12)] px-3 py-1.5 text-xs text-[rgba(170,209,255,0.95)] transition hover:bg-[rgba(0,102,255,0.2)]"
                          onClick={async () => {
                            const ok = await copyToClipboard(keyword);
                            if (ok) setCopiedKey(copyKey);
                          }}
                        >
                          {normalizeKeywordLabel(keyword)}
                          {copiedKey === copyKey ? ' · copied' : ''}
                        </button>
                      );
                    })}
                  </div>
                  {discoveryCoverage.totalFound > 0 ? (
                    <div className="mt-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-white/68">
                      Web discovery captured {discoveryCoverage.totalFound} unstructured sources
                      {discoveryCoverage.domains.length
                        ? ` across ${discoveryCoverage.domains.slice(0, 4).join(', ')}`
                        : ''}
                      .
                    </div>
                  ) : null}
                </>
              )}
            </details>
          </Panel>

          {false ? (
          <Panel
            title="Live Debug Stream"
            hint="Runtime SSE events so you can verify exactly what the backend is doing"
            icon={<Activity className="h-4 w-4" />}
            actions={
              <button
                type="button"
                className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/65 transition hover:text-white/85"
                onClick={() => setLiveDebugLogs([])}
                disabled={!liveDebugLogs.length}
              >
                Clear
              </button>
            }
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Badge className="mono">logs {liveDebugLogs.length}</Badge>
                <Badge className="mono">info {debugLogStats.info}</Badge>
                <Badge tone="teal" className="mono">
                  ok {debugLogStats.ok}
                </Badge>
                <Badge tone="orange" className="mono">
                  warn {debugLogStats.warn}
                </Badge>
                <Badge tone="blue" className="mono">
                  error {debugLogStats.error}
                </Badge>
              </div>
              {!debugLogRows.length ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  No runtime logs yet. Start a run to stream step-by-step debug output.
                </div>
              ) : (
                <div className="max-h-[300px] overflow-auto rounded-2xl border border-white/10 bg-black/10 p-2">
                  <div className="space-y-1.5">
                    {debugLogRows.map((row) => (
                      <div
                        key={row.id}
                        className={cn(
                          'rounded-xl border px-2.5 py-2 text-xs',
                          row.level === 'error'
                            ? 'border-[rgba(255,82,28,0.35)] bg-[rgba(255,82,28,0.08)] text-[rgba(255,212,198,0.95)]'
                            : row.level === 'warn'
                              ? 'border-[rgba(255,190,125,0.32)] bg-[rgba(255,190,125,0.08)] text-[rgba(255,224,182,0.95)]'
                              : row.level === 'ok'
                                ? 'border-[rgba(45,212,191,0.28)] bg-[rgba(45,212,191,0.08)] text-[rgba(199,250,241,0.95)]'
                                : 'border-white/10 bg-white/[0.03] text-white/78',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="mono text-[10px] uppercase tracking-[0.12em] text-white/55">{row.event}</div>
                            <div className="mt-0.5 whitespace-pre-wrap break-words">{row.message}</div>
                          </div>
                          <div className="shrink-0 mono text-[10px] text-white/45">{formatTime(row.ts)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Panel>
          ) : null}

          {false ? (
          <Panel
            title="Keyword Review Artifact"
            hint="Navigate keyword-by-keyword and inspect scraped posts (default: Reddit)"
            icon={<Search className="h-4 w-4" />}
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Badge className="mono">keywords {keywordReviewOptions.length}</Badge>
                <Badge className="mono">platform {keywordReviewPlatform}</Badge>
                <Badge className="mono">visible {keywordReviewCount}</Badge>
                <Badge className="mono">{keywordReviewCards.length ? 'from collected cards' : 'from search stream'}</Badge>
                {keywordReviewKeyword ? <Badge className="mono">selected {normalizeKeywordLabel(keywordReviewKeyword)}</Badge> : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] px-1 py-1 text-xs text-white/75">
                  <button
                    type="button"
                    className="rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-[11px] disabled:opacity-35"
                    disabled={keywordReviewIndex <= 0}
                    onClick={() => {
                      if (keywordReviewIndex <= 0) return;
                      setKeywordReviewKeyword(keywordReviewOptions[keywordReviewIndex - 1] || '');
                    }}
                  >
                    Prev
                  </button>
                  <select
                    className="h-8 min-w-[240px] rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-white/80"
                    value={keywordReviewKeyword}
                    onChange={(e) => setKeywordReviewKeyword(e.target.value)}
                  >
                    <option value="" disabled>
                      Keyword: select
                    </option>
                    {keywordReviewOptions.map((keyword) => (
                      <option key={`review_kw_${keyword}`} value={keyword}>
                        {normalizeKeywordLabel(keyword)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-[11px] disabled:opacity-35"
                    disabled={keywordReviewIndex < 0 || keywordReviewIndex >= keywordReviewOptions.length - 1}
                    onClick={() => {
                      if (keywordReviewIndex < 0 || keywordReviewIndex >= keywordReviewOptions.length - 1) return;
                      setKeywordReviewKeyword(keywordReviewOptions[keywordReviewIndex + 1] || '');
                    }}
                  >
                    Next
                  </button>
                </div>

                <select
                  className="h-8 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-white/75"
                  value={keywordReviewPlatform}
                  onChange={(e) => setKeywordReviewPlatform(e.target.value as typeof keywordReviewPlatform)}
                >
                  <option value="reddit">Platform: reddit</option>
                  <option value="x">Platform: x</option>
                  <option value="linkedin">Platform: linkedin</option>
                  <option value="all">Platform: all</option>
                </select>

                <Input
                  value={keywordReviewSearch}
                  onChange={(e) => setKeywordReviewSearch(e.target.value)}
                  placeholder="Search inside selected keyword posts..."
                  className="h-8 min-w-[280px] max-w-[520px] border-white/10 bg-white/[0.03] text-xs"
                />
                {keywordReviewSearch ? (
                  <button
                    type="button"
                    className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/65 transition hover:text-white/85"
                    onClick={() => setKeywordReviewSearch('')}
                  >
                    Clear
                  </button>
                ) : null}
              </div>

              {!keywordReviewCount ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  {running ? 'Waiting for keyword rows and collected cards...' : 'No posts found for this keyword/platform yet.'}
                </div>
              ) : (
                <div className="max-h-[560px] overflow-auto pr-1">
                  <div className="space-y-2">
                    {keywordReviewCards.length
                      ? keywordReviewCards.map((card) => (
                          <a
                            key={`review_card_${card.postId}`}
                            href={card.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2 transition hover:bg-white/[0.06]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge className="mono">{card.platform}</Badge>
                                <Badge className="mono">{card.cardType}</Badge>
                                <Badge className="mono">{card.sentimentLabel}</Badge>
                                {card.queryKeyword ? (
                                  <Badge tone="blue" className="mono">
                                    kw: {shortenText(card.queryKeyword, 24)}
                                  </Badge>
                                ) : null}
                                <Badge className="mono">{domainFromUrl(card.url)}</Badge>
                              </div>
                              <div className="text-[11px] text-white/45 mono">{formatTime(card.timestamp)}</div>
                            </div>
                            <div className="mt-1 text-sm font-semibold text-white/84">{shortenText(card.keyTakeaway || card.excerpt, 130)}</div>
                            <div className="mt-1 text-xs text-white/62">{shortenText(card.excerpt, 170)}</div>
                            {card.queryKeywords?.length ? (
                              <div className="mt-1 text-[11px] text-white/52 mono">
                                matched: {card.queryKeywords.slice(0, 5).join(' · ')}
                              </div>
                            ) : null}
                            <div className="mt-1 text-[11px] text-[rgba(153,197,255,0.9)] underline underline-offset-4">
                              {shortenText(card.url, 120)}
                            </div>
                          </a>
                        ))
                      : keywordReviewSearchRows.map((post, idx) => (
                          <a
                            key={`review_search_${post.url}_${idx}`}
                            href={post.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2 transition hover:bg-white/[0.06]"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge className="mono">{post.platform || platformFromUrl(post.url)}</Badge>
                              <Badge tone="blue" className="mono">
                                kw: {normalizeKeywordLabel(post.keyword)}
                              </Badge>
                              <Badge className="mono">{post.domain}</Badge>
                            </div>
                            <div className="mt-1 text-sm font-semibold text-white/84">{shortenText(post.title || post.url, 130)}</div>
                            <div className="mt-1 text-xs text-white/62">{shortenText(post.snippet || post.title, 170)}</div>
                            <div className="mt-1 text-[11px] text-[rgba(153,197,255,0.9)] underline underline-offset-4">
                              {shortenText(post.url, 120)}
                            </div>
                          </a>
                        ))}
                  </div>
                </div>
              )}
            </div>
          </Panel>
          ) : null}

          <div className="flex flex-col gap-5">
          <ScrapedPostsExplorerPanel
            planKeywordsCount={planKeywords.length}
            keywordRows={keywordRows}
            sessionCardsCount={session?.cards?.length || 0}
            excludedCardsCount={session?.excludedCards?.length || 0}
            scrapedExplorerCards={scrapedExplorerCards}
            groupedAllPostCards={groupedAllPostCards}
            collectStats={collectStats}
            hideSelfPosts={hideSelfPosts}
            setHideSelfPosts={setHideSelfPosts}
            selfPostCount={selfPostCount}
            running={running}
            scrapedExplorerScope={scrapedExplorerScope}
            setScrapedExplorerScope={setScrapedExplorerScope}
            scrapedCardsView={scrapedCardsView}
            setScrapedCardsView={setScrapedCardsView}
            cardPlatformFilter={cardPlatformFilter}
            setCardPlatformFilter={setCardPlatformFilter}
            cardSentimentFilter={cardSentimentFilter}
            setCardSentimentFilter={setCardSentimentFilter}
            cardNarrativeFilter={cardNarrativeFilter}
            setCardNarrativeFilter={setCardNarrativeFilter}
            cardTagFilter={cardTagFilter}
            setCardTagFilter={setCardTagFilter}
            cardTimeRange={cardTimeRange}
            setCardTimeRange={setCardTimeRange}
            narrativeOptions={narrativeOptions}
            allPostSourceOptions={allPostSourceOptions}
            allPostsSourceFilter={allPostsSourceFilter}
            setAllPostsSourceFilter={setAllPostsSourceFilter}
            allPostsKeywordOptions={allPostsKeywordOptions}
            allPostsKeywordFilter={allPostsKeywordFilter}
            setAllPostsKeywordFilter={setAllPostsKeywordFilter}
            allPostsGroupBy={allPostsGroupBy}
            setAllPostsGroupBy={setAllPostsGroupBy}
            allPostsSearchText={allPostsSearchText}
            setAllPostsSearchText={setAllPostsSearchText}
            narrativeTitleById={narrativeTitleById}
          />


          <Panel
            className="order-3"
            title="Interactive Post Insight Cards"
            hint="Scroll the deck and click any card to flip between post context and AI analysis"
            icon={<FileCheck className="h-4 w-4" />}
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Badge className="mono">cards {postInsightSummary.total}</Badge>
                <Badge className="mono">avg quality {postInsightSummary.qualityAvg}%</Badge>
                <Badge className="mono">avg confidence {postInsightSummary.confidenceAvg}%</Badge>
                {SENTIMENT_ORDER.map((sentiment) => {
                  const count = postInsightSummary.sentimentCounts[sentiment] || 0;
                  if (!count) return null;
                  return (
                    <Badge key={`insight_sent_${sentiment}`} className="mono">
                      {sentiment} {count}
                    </Badge>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <select
                  className="h-8 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-white/75"
                  value={insightSort}
                  onChange={(e) => setInsightSort(e.target.value as typeof insightSort)}
                >
                  <option value="quality">Sort: highest evidence quality</option>
                  <option value="confidence">Sort: highest sentiment confidence</option>
                  <option value="recent">Sort: most recent</option>
                </select>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-[11px] text-white/70 transition hover:text-white/88"
                  onClick={() => setInsightFlipped({})}
                >
                  <RefreshCw className="h-3 w-3" />
                  Reset flipped cards
                </button>
              </div>

              {!postInsightCards.length ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  {running ? 'Building insight cards...' : 'No cards match the current filters.'}
                </div>
              ) : (
                <div className="max-h-[720px] overflow-y-auto pr-1 scroll-smooth">
                  <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {postInsightCards.map((card) => {
                      const flipped = Boolean(insightFlipped[card.postId]);
                      const sentimentPct = Math.max(0, Math.min(100, Math.round((card.sentimentConfidence || 0) * 100)));
                      const evidencePct = Math.max(0, Math.min(100, Math.round((card.evidenceQuality || 0) * 100)));
                      const narrativeLabels = (card.narrativeIds || [])
                        .map((id) => narrativeTitleById.get(id))
                        .filter((label): label is string => Boolean(label))
                        .slice(0, 2);
                      const theme = sentimentVisual(card.sentimentLabel);
                      return (
                        <article
                          key={`insight_${card.postId}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => setInsightFlipped((prev) => ({ ...prev, [card.postId]: !prev[card.postId] }))}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setInsightFlipped((prev) => ({ ...prev, [card.postId]: !prev[card.postId] }));
                            }
                          }}
                          className="group relative h-[256px] cursor-pointer [perspective:1200px]"
                        >
                          <div
                            className={cn(
                              'relative h-full w-full rounded-2xl transition-transform duration-500 [transform-style:preserve-3d]',
                              flipped ? '[transform:rotateY(180deg)]' : '',
                            )}
                          >
                            <div
                              className={cn(
                                'absolute inset-0 flex h-full flex-col rounded-2xl border px-3 py-2.5 [backface-visibility:hidden]',
                                theme.idle,
                              )}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge className="mono">{card.platform}</Badge>
                                  <Badge className="mono">{card.sentimentLabel}</Badge>
                                  <Badge className="mono">{evidencePct}% quality</Badge>
                                </div>
                                <div className="mono text-[10px] text-white/45">{formatTime(card.timestamp)}</div>
                              </div>
                              <div className="mt-2 text-sm font-semibold text-white/88">
                                {shortenText(card.excerpt || card.keyTakeaway, 108)}
                              </div>
                              <div className="mt-2 text-xs text-white/62">
                                {card.author ? `@${card.author}` : 'unknown author'} · {domainFromUrl(card.url)}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <Badge className="mono">sentiment {sentimentPct}%</Badge>
                                <Badge className="mono">{formatIconKeyLabel(card.iconKey)}</Badge>
                                {card.queryKeyword ? (
                                  <Badge tone="blue" className="mono">
                                    kw: {shortenText(card.queryKeyword, 20)}
                                  </Badge>
                                ) : null}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {narrativeLabels.length ? (
                                  narrativeLabels.map((label, idx) => (
                                    <Badge key={`${card.postId}_insight_front_narrative_${idx}`} className="mono">
                                      {shortenText(label, 26)}
                                    </Badge>
                                  ))
                                ) : (
                                  <Badge className="mono">no linked category</Badge>
                                )}
                              </div>
                              <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[11px]">
                                <span className="text-white/45">Click to flip to AI view</span>
                                <a
                                  href={card.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(event) => event.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-[rgba(153,197,255,0.92)] underline underline-offset-4"
                                >
                                  Open source
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>

                            <div className="absolute inset-0 flex h-full flex-col rounded-2xl border border-[rgba(0,102,255,0.34)] bg-[rgba(0,102,255,0.1)] px-3 py-2.5 [backface-visibility:hidden] [transform:rotateY(180deg)]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <Badge tone="blue" className="mono">
                                  AI analysis
                                </Badge>
                                <div className="mono text-[10px] text-white/45">{formatTime(card.timestamp)}</div>
                              </div>
                              <div className="mt-2 text-sm font-semibold text-white/88">
                                {shortenText(card.keyTakeaway || 'No AI takeaway.', 126)}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <Badge className="mono">
                                  sentiment {card.sentimentLabel} {sentimentPct}%
                                </Badge>
                                <Badge className="mono">evidence {evidencePct}%</Badge>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                                {Array.from(new Set(card.riskTags)).slice(0, 2).map((tag) => (
                                  <Badge key={`${card.postId}_insight_risk_${tag}`} tone="orange" className="mono">
                                    risk: {formatIconKeyLabel(tag)}
                                  </Badge>
                                ))}
                                {Array.from(new Set(card.opportunityTags)).slice(0, 2).map((tag) => (
                                  <Badge key={`${card.postId}_insight_opp_${tag}`} tone="teal" className="mono">
                                    opp: {formatIconKeyLabel(tag)}
                                  </Badge>
                                ))}
                                {!card.riskTags.length && !card.opportunityTags.length ? (
                                  <Badge className="mono">no risk/opportunity tags</Badge>
                                ) : null}
                              </div>
                              <div className="mt-2 text-xs text-white/62">{iconKeyDescription(card.iconKey)}</div>
                              {card.queryKeywords?.length ? (
                                <div className="mt-2 text-[11px] text-white/55 mono">
                                  matched: {card.queryKeywords.slice(0, 5).join(' · ')}
                                </div>
                              ) : null}
                              <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[11px]">
                                <span className="text-white/45">Click to return to post view</span>
                                <a
                                  href={card.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(event) => event.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-[rgba(153,197,255,0.92)] underline underline-offset-4"
                                >
                                  Open source
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </Panel>

          <ExecutiveBriefPanel
            brief={session?.brief}
            briefSentimentExplorer={briefSentimentExplorer}
            briefSentimentFocus={briefSentimentFocus}
            setBriefSentimentFocus={setBriefSentimentFocus}
            briefSentimentDetails={briefSentimentDetails}
            briefReasonFocus={briefReasonFocus ?? null}
            hasBriefDrilldown={hasBriefDrilldown}
            briefPrimaryTheme={briefPrimaryTheme}
            briefFocusPosts={briefFocusPosts}
            briefFocusHighlights={briefFocusHighlights}
            briefSuggestedActions={briefSuggestedActions}
            briefReadout={briefReadout}
            briefPlatformMix={briefPlatformMix}
            cardPlatformFilter={cardPlatformFilter}
            setCardPlatformFilter={setCardPlatformFilter}
            cardTagFilter={cardTagFilter}
            setCardTagFilter={setCardTagFilter}
            setCardSentimentFilter={setCardSentimentFilter}
            setCardFeedView={setCardFeedView}
            setAllPostsSearchText={setAllPostsSearchText}
            setAllPostsSourceFilter={setAllPostsSourceFilter}
            setAllPostsKeywordFilter={setAllPostsKeywordFilter}
          />

          </div>

          {false ? (
          <Panel
            title="Keyword Coverage"
            hint="10 generated scrape keywords and the posts found for each query"
            icon={<Search className="h-4 w-4" />}
          >
            {!keywordRows.length ? (
              <div className="space-y-3">
                <EmptyCard label="Keyword stream" />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/55">
                  <Badge className="mono">keywords {keywordRows.length}</Badge>
                  <Badge className="mono">
                    completed {keywordRows.filter((item) => (item.posts?.length || 0) > 0).length}
                  </Badge>
                </div>
                <div className="space-y-2">
                  {keywordRows.map((row, idx) => (
                    <details
                      key={`keyword_${row.query}_${idx}`}
                      open={idx < 2}
                      className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2"
                    >
                      <summary className="cursor-pointer list-none">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-white/86" title={row.query}>
                            {normalizeKeywordLabel(row.query)}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <Badge className="mono">kept {row.added ?? 0}</Badge>
                            {typeof row.rawAdded === 'number' ? <Badge className="mono">raw {row.rawAdded}</Badge> : null}
                            <Badge className="mono">found {row.found ?? 0}</Badge>
                            {typeof row.completedPlatforms === 'number' ? (
                              <Badge className="mono">
                                platforms {row.completedPlatforms}/{row.expectedPlatforms || 3}
                              </Badge>
                            ) : null}
                            {row.platformCounts ? (
                              <>
                                <Badge className="mono">reddit {Number(row.platformCounts.reddit || 0)}</Badge>
                                <Badge className="mono">x {Number(row.platformCounts.x || 0)}</Badge>
                                <Badge className="mono">linkedin {Number(row.platformCounts.linkedin || 0)}</Badge>
                              </>
                            ) : null}
                            <Badge className="mono">showing {row.posts.length}</Badge>
                          </div>
                        </div>
                      </summary>
                      <div className="mt-2 space-y-1.5">
                        {!row.posts.length ? (
                          <div className="text-xs text-white/52">
                            {running ? 'Searching this keyword...' : 'No posts stored for this keyword yet.'}
                          </div>
                        ) : (
                          row.posts.map((post, postIdx) => (
                            <a
                              key={`${row.query}_${post.url}_${postIdx}`}
                              href={post.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-xl border border-white/10 bg-black/20 px-2.5 py-2 transition hover:bg-white/[0.06]"
                            >
                              <div className="text-xs font-semibold text-white/84">{shortenText(post.title, 130)}</div>
                              <div className="mt-1 text-xs text-white/60">
                                {shortenText(post.snippet || post.title, 170)}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                                {post.platform ? <Badge className="mono">{post.platform}</Badge> : null}
                                {post.domain ? <Badge className="mono">{post.domain}</Badge> : null}
                              </div>
                            </a>
                          ))
                        )}
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            )}
          </Panel>
          ) : null}

          <Panel
            title="Narrative Map"
            hint={
              isEmpty
                ? 'Run a topic, then explore linked narratives and evidence'
                : hasWorkspaceGraph || evidenceView === 'timeline'
                  ? 'Posts linked to synthesized narratives with evidence drill-down'
                  : 'Generating narrative map...'
            }
            icon={<Network className="h-4 w-4" />}
            className="lg:min-h-[68vh]"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setGraphFullscreen(true);
                    setGraphFitSignal((v) => v + 1);
                  }}
                  className="border-white/12 bg-white/[0.03]"
                  disabled={!hasWorkspaceGraph && evidenceView !== 'timeline'}
                >
                  <Maximize2 className="h-4 w-4" />
                  Full
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setChatPanelOpen((prev) => !prev)}
                  className="border-white/12 bg-white/[0.03]"
                >
                  {chatPanelOpen ? 'Hide chat' : 'Chat'}
                </Button>
              </div>
            }
          >
            {isEmpty ? (
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black/25 p-4">
                <div className="pointer-events-none absolute inset-0 opacity-80 [background-image:radial-gradient(circle_at_20%_20%,rgba(0,102,255,0.18),transparent_55%),radial-gradient(circle_at_80%_60%,rgba(80,166,255,0.14),transparent_55%)]" />
                <div className="pointer-events-none absolute inset-0 opacity-70 [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:54px_54px]" />
                <div className="relative grid h-[56vh] min-h-[340px] place-items-center">
                  <div className="max-w-sm text-center">
                    <div className="text-sm font-semibold text-white/85">Empty workspace</div>
                    <div className="mt-1 text-xs leading-relaxed text-white/55">
                      Run a topic and the map will include evidence, media links, and timeline points.
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EvidenceViewToggle
                    value={evidenceView}
                    disabled={!hasWorkspaceGraph && evidenceView !== 'timeline'}
                    onChange={(v) => {
                      setEvidenceView(v);
                      if (v === 'graph') setGraphFitSignal((x) => x + 1);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/55">
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      nodes <span className="mono text-white/75">{workspaceGraph.nodes.length}</span>
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      edges <span className="mono text-white/75">{workspaceGraph.edges.length}</span>
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      evidence <span className="mono text-white/75">{session.evidence.length}</span>
                    </span>
                  </div>
                </div>

                {tagOptions.length ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px] transition',
                        selectedTag ? 'border-white/10 bg-white/[0.03] text-white/65 hover:text-white/85' : 'border-white/15 bg-white/[0.08] text-white/85',
                      )}
                      onClick={() => setSelectedTag(null)}
                    >
                      all
                    </button>
                    {tagOptions.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px] transition',
                          selectedTag?.toLowerCase() === tag.toLowerCase()
                            ? 'border-[rgba(0,102,255,0.45)] bg-[rgba(0,102,255,0.16)] text-[rgba(170,209,255,0.95)]'
                            : 'border-white/10 bg-white/[0.03] text-white/65 hover:text-white/85',
                        )}
                        onClick={() => setSelectedTag(tag)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                ) : null}

                {snapshotLoading ? (
                  <WorkspaceLoading
                    title="Opening Snapshot"
                    subtitle="Restoring your saved evidence map and timeline exactly as captured."
                  />
                ) : evidenceView === 'timeline' ? (
                  <EvidenceTimeline
                    items={timelineData}
                    selectedTag={selectedTag}
                    onSelectTag={setSelectedTag}
                    onSelectNode={(id) => {
                      setSelectedNodeId(id);
                      setSelectedEdgeId(null);
                    }}
                    onOpenEvidence={(title, evidenceIds) => openEvidence(title, evidenceIds)}
                    viewportClassName="h-[56vh] min-h-[340px]"
                  />
                ) : !hasWorkspaceGraph ? (
                  <WorkspaceLoading
                    title="Building Evidence Map"
                    subtitle="Linking sources, events, assets, and media into a single map workspace."
                    stage={stepLabel}
                  />
                ) : evidenceView === 'graph' ? (
                  <EvidenceGraph
                    nodes={workspaceGraph.nodes}
                    edges={workspaceGraph.edges}
                    selected={{ nodeId: selectedNodeId, edgeId: selectedEdgeId }}
                    onSelectNode={setSelectedNodeId}
                    onSelectEdge={setSelectedEdgeId}
                    fitSignal={graphFitSignal}
                    viewportClassName="h-[56vh] min-h-[340px]"
                  />
                ) : evidenceView === 'mind' ? (
                  <EvidenceMindMap
                    topic={session.topic}
                    nodes={workspaceGraph.nodes}
                    edges={workspaceGraph.edges}
                    selected={{ nodeId: selectedNodeId, edgeId: selectedEdgeId }}
                    onSelectNode={setSelectedNodeId}
                    onSelectEdge={setSelectedEdgeId}
                    viewportClassName="h-[56vh] min-h-[340px]"
                  />
                ) : (
                  <EvidenceFlow
                    nodes={workspaceGraph.nodes}
                    edges={workspaceGraph.edges}
                    selected={{ nodeId: flowFocusNodeId, edgeId: flowFocusEdgeId }}
                    onSelectNode={(id) => {
                      setFlowFocusNodeId(id);
                      setFlowFocusEdgeId(null);
                    }}
                    onSelectEdge={(id) => {
                      setFlowFocusEdgeId(id);
                      if (id) setFlowFocusNodeId(null);
                    }}
                    onInspectNode={(id) => {
                      setSelectedNodeId(id);
                      setSelectedEdgeId(null);
                    }}
                    viewportClassName="h-[56vh] min-h-[340px]"
                  />
                )}
              </div>
            )}
          </Panel>

          {false ? (
          <Panel
            title="Category Intelligence"
            hint="AI categories with sentiment lean, momentum, confidence, and linked posts"
            icon={<BookOpen className="h-4 w-4" />}
          >
            {!session?.narratives?.length ? (
              <div className="space-y-3">
                <EmptyCard label="Narrative stream" />
              </div>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {(session?.narratives ?? []).slice(0, 10).map((narrative) => (
                  <button
                    key={narrative.narrativeId}
                    type="button"
                    className={cn(
                      'rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-left transition hover:bg-white/[0.06]',
                      cardNarrativeFilter === narrative.narrativeId ? 'ring-1 ring-[rgba(0,102,255,0.32)]' : '',
                    )}
                    onClick={() =>
                      setCardNarrativeFilter((prev) => (prev === narrative.narrativeId ? 'all' : narrative.narrativeId))
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-white/86">{narrative.title}</div>
                      <Badge
                        tone={narrative.momentum === 'rising' ? 'teal' : narrative.momentum === 'fading' ? 'orange' : 'neutral'}
                        className="capitalize"
                      >
                        {narrative.momentum}
                      </Badge>
                    </div>
                    <div className="mt-1 text-sm text-white/66">{narrative.summary}</div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                      <Badge className="mono">{narrative.sentimentLean}</Badge>
                      <Badge tone="blue" className="mono">
                        ai narrative
                      </Badge>
                      <Badge className="mono">posts {narrative.postCount}</Badge>
                      <Badge className="mono">{formatIconKeyLabel(narrative.iconKey)}</Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Panel>
          ) : null}

          {false ? (
          <Panel
            title="Streaming Cards Feed"
            hint="Rich cards for deep analysis + compact cards for remaining collected posts"
            icon={<Activity className="h-4 w-4" />}
          >
            <div className="space-y-3">
              <div className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] p-1 text-[11px] text-white/60">
                <button
                  type="button"
                  className={cn(
                    'rounded-full px-3 py-1 transition',
                    cardFeedView === 'analyzed' ? 'bg-white/10 text-white/85' : 'text-white/55 hover:text-white/75',
                  )}
                  onClick={() => setCardFeedView('analyzed')}
                >
                  Analyzed Feed
                </button>
                <button
                  type="button"
                  className={cn(
                    'rounded-full px-3 py-1 transition',
                    cardFeedView === 'all_posts' ? 'bg-white/10 text-white/85' : 'text-white/55 hover:text-white/75',
                  )}
                  onClick={() => setCardFeedView('all_posts')}
                >
                  All Posts (Short)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <select
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
                  value={cardPlatformFilter}
                  onChange={(e) => setCardPlatformFilter(e.target.value as typeof cardPlatformFilter)}
                >
                  <option value="all">Platform: all</option>
                  <option value="reddit">Reddit</option>
                  <option value="x">X</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="other">Other</option>
                </select>
                <select
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
                  value={cardSentimentFilter}
                  onChange={(e) => setCardSentimentFilter(e.target.value as typeof cardSentimentFilter)}
                >
                  <option value="all">Sentiment: all</option>
                  <option value="positive">Positive</option>
                  <option value="negative">Negative</option>
                  <option value="mixed">Mixed</option>
                  <option value="neutral">Neutral</option>
                </select>
                <select
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
                  value={cardNarrativeFilter}
                  onChange={(e) => setCardNarrativeFilter(e.target.value)}
                >
                  <option value="all">Category: all</option>
                  {narrativeOptions.map((narrative) => (
                    <option key={narrative.id} value={narrative.id}>
                      {narrative.title}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
                  value={cardTagFilter}
                  onChange={(e) => setCardTagFilter(e.target.value as typeof cardTagFilter)}
                >
                  <option value="all">Tag: all</option>
                  <option value="pricing">pricing</option>
                  <option value="performance">performance</option>
                  <option value="reliability">reliability</option>
                  <option value="support">support</option>
                  <option value="feature_gap">feature_gap</option>
                  <option value="feature_request">feature_request</option>
                  <option value="integration">integration</option>
                  <option value="compliance">compliance</option>
                  <option value="trust">trust</option>
                  <option value="community_love">community_love</option>
                  <option value="switching_intent">switching_intent</option>
                  <option value="noise">noise</option>
                </select>
                {cardFeedView === 'analyzed' ? (
                  <select
                    className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
                    value={cardDepthFilter}
                    onChange={(e) => setCardDepthFilter(e.target.value as typeof cardDepthFilter)}
                  >
                    <option value="all">Depth: all</option>
                    <option value="rich">Rich only</option>
                    <option value="compact">Compact only</option>
                  </select>
                ) : null}
                <select
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
                  value={cardTimeRange}
                  onChange={(e) => setCardTimeRange(e.target.value as typeof cardTimeRange)}
                >
                  <option value="all">Time: all</option>
                  <option value="24h">24h</option>
                  <option value="7d">7d</option>
                  <option value="30d">30d</option>
                </select>
                <label className="inline-flex h-[30px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/75">
                  <input
                    type="checkbox"
                    checked={hideSelfPosts}
                    onChange={(e) => setHideSelfPosts(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[rgba(0,128,255,0.85)]"
                  />
                  Hide self-posts
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Badge className="mono">total collected {session?.cards?.length || 0}</Badge>
                <Badge className="mono">visible {visibleCards.length}</Badge>
                {collectStats ? <Badge className="mono">target {collectStats?.target ?? 0}</Badge> : null}
                {collectStats?.deepTarget ? <Badge className="mono">deep {collectStats?.deepTarget ?? 0}</Badge> : null}
                {hideSelfPosts ? <Badge className="mono">self hidden {selfPostCount}</Badge> : null}
              </div>

              {cardFeedView === 'all_posts' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={allPostsSearchText}
                      onChange={(e) => setAllPostsSearchText(e.target.value)}
                      placeholder="Search posts text or URL..."
                      className="h-8 min-w-[260px] max-w-[440px] border-white/10 bg-white/[0.03] text-xs"
                    />
                    <select
                      className="h-8 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-white/75"
                      value={allPostsSourceFilter}
                      onChange={(e) => setAllPostsSourceFilter(e.target.value)}
                    >
                      <option value="all">Source: all</option>
                      {allPostSourceOptions.map((source) => (
                        <option key={source} value={source}>
                          {source}
                        </option>
                      ))}
                    </select>
                    <select
                      className="h-8 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-white/75"
                      value={allPostsKeywordFilter}
                      onChange={(e) => setAllPostsKeywordFilter(e.target.value)}
                    >
                      <option value="all">Keyword: all</option>
                      {allPostsKeywordOptions.map((keyword) => (
                        <option key={keyword} value={keyword}>
                          {normalizeKeywordLabel(keyword)}
                        </option>
                      ))}
                    </select>
                    {(allPostsSearchText || allPostsSourceFilter !== 'all' || allPostsKeywordFilter !== 'all') ? (
                      <button
                        type="button"
                        className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/65 transition hover:text-white/85"
                        onClick={() => {
                          setAllPostsSearchText('');
                          setAllPostsSourceFilter('all');
                          setAllPostsKeywordFilter('all');
                        }}
                      >
                        Clear post filters
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : topNarrativeFocus.length ? (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-white/45">Top categories:</span>
                  {topNarrativeFocus.map((id) => {
                    const narrative = session?.narratives?.find((item) => item.narrativeId === id);
                    if (!narrative) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        className={cn(
                          'rounded-full border px-2.5 py-1 transition',
                          cardNarrativeFilter === id
                            ? 'border-[rgba(0,102,255,0.45)] bg-[rgba(0,102,255,0.16)] text-[rgba(170,209,255,0.95)]'
                            : 'border-white/10 bg-white/[0.03] text-white/65 hover:text-white/85',
                        )}
                        onClick={() => setCardNarrativeFilter((prev) => (prev === id ? 'all' : id))}
                      >
                        {narrative.title}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {!visibleCards.length ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  {running
                    ? cardFeedView === 'all_posts'
                      ? 'Collecting posts...'
                      : 'Waiting for analyzed cards...'
                    : 'No cards match the current filters.'}
                </div>
              ) : (
                <div className="max-h-[540px] overflow-auto pr-1">
                  <div className="space-y-2">
                    {cardFeedView === 'all_posts'
                      ? visibleCards.map((card) => (
                          <a
                            key={card.postId}
                            href={card.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2 transition hover:bg-white/[0.06]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge className="mono">{card.platform}</Badge>
                                <Badge className="mono">{card.sentimentLabel}</Badge>
                                <Badge className="mono">{formatIconKeyLabel(card.iconKey)}</Badge>
                                {card.queryKeyword ? (
                                  <Badge tone="blue" className="mono">
                                    kw: {shortenText(card.queryKeyword, 24)}
                                  </Badge>
                                ) : null}
                                <Badge className="mono">{domainFromUrl(card.url)}</Badge>
                              </div>
                              <div className="text-[11px] text-white/45 mono">{formatTime(card.timestamp)}</div>
                            </div>
                            <div className="mt-1 text-sm font-semibold text-white/84">
                              {shortenText(card.keyTakeaway || card.excerpt, 130)}
                            </div>
                            <div className="mt-1 text-xs text-white/62">{shortenText(card.excerpt, 170)}</div>
                            {card.queryKeywords?.length ? (
                              <div className="mt-1 text-[11px] text-white/52 mono">
                                matched: {card.queryKeywords.slice(0, 3).join(' · ')}
                              </div>
                            ) : null}
                            <div className="mt-1 text-[11px] text-[rgba(153,197,255,0.9)] underline underline-offset-4">
                              {shortenText(card.url, 120)}
                            </div>
                          </a>
                        ))
                      : visibleCards.map((card, idx) => (
                          <a
                            key={card.postId}
                            href={card.url}
                            target="_blank"
                            rel="noreferrer"
                            className={cn(
                              'block rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 transition hover:bg-white/[0.06]',
                              card.cardType === 'rich' && idx < 10 ? 'ring-1 ring-[rgba(0,102,255,0.25)]' : '',
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge className="mono">{card.platform}</Badge>
                                <Badge tone={card.cardType === 'rich' ? 'blue' : 'neutral'} className="mono">
                                  {card.cardType}
                                </Badge>
                                <Badge className="mono">{card.sentimentLabel}</Badge>
                                <Badge tone="blue" className="mono">
                                  ai
                                </Badge>
                              </div>
                              <div className="text-[11px] text-white/45 mono">{formatTime(card.timestamp)}</div>
                            </div>
                            <div className="mt-2 text-sm font-semibold text-white/86">{card.keyTakeaway || card.excerpt}</div>
                            <div className="mt-1 text-sm text-white/68">{card.excerpt}</div>
                            {card.queryKeywords?.length ? (
                              <div className="mt-1 text-[11px] text-white/52 mono">
                                matched: {card.queryKeywords.slice(0, 3).join(' · ')}
                              </div>
                            ) : null}
                            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                              <Badge className="mono">{formatIconKeyLabel(card.iconKey)}</Badge>
                              {card.queryKeyword ? (
                                <Badge tone="blue" className="mono">
                                  kw: {shortenText(card.queryKeyword, 28)}
                                </Badge>
                              ) : null}
                              {Array.from(new Set(card.riskTags)).slice(0, 2).map((tag) => (
                                <Badge key={`${card.postId}_risk_${tag}`} tone="orange" className="mono">
                                  {formatIconKeyLabel(tag)}
                                </Badge>
                              ))}
                              {Array.from(new Set(card.opportunityTags)).slice(0, 2).map((tag) => (
                                <Badge key={`${card.postId}_opp_${tag}`} tone="teal" className="mono">
                                  {formatIconKeyLabel(tag)}
                                </Badge>
                              ))}
                            </div>
                          </a>
                        ))}
                  </div>
                </div>
              )}
            </div>
          </Panel>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/[0.06]"
              onClick={() => togglePanel('tape')}
            >
              {panelOpen.tape ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              Live Highlights
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/[0.06]"
              onClick={() => togglePanel('sources')}
            >
              {panelOpen.sources ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              Source Coverage
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/[0.06]"
              onClick={() => togglePanel('narratives')}
            >
              {panelOpen.narratives ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              Narratives
            </button>
          </div>

          {panelOpen.tape ? (
            <Panel title="Live Highlights" hint="High-signal deep-analyzed posts" icon={<Activity className="h-4 w-4" />}>
              {isEmpty ? (
                <div className="space-y-3">
                  <EmptyCard label="Tape feed" />
                  <EmptyCard label="Catalyst tags" />
                </div>
              ) : session.tape.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  No live highlights yet.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge tone="teal" className="mono">headlines {tapeStats.headlineCount}</Badge>
                    <Badge className="mono">sources {tapeStats.uniqueSourceCount}</Badge>
                    <Badge className="mono">evidence {tapeStats.evidenceCount}</Badge>
                  </div>
                  <div className="max-h-[320px] overflow-auto pr-1">
                    <div className="space-y-2">
                      {session.tape.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className="w-full rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2 text-left transition hover:bg-white/[0.06]"
                          onClick={() => openEvidence(`Tape: ${t.title}`, [t.evidenceId])}
                        >
                          <div className="text-sm font-semibold text-white/86">{t.title}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-white/55">
                            <Badge className="mono">{t.source}</Badge>
                            {t.tags.slice(0, 4).map((tag) => (
                              <Badge key={`${t.id}_${tag}`} tone={toneForTag(tag)} className="mono">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          ) : null}

          {panelOpen.sources ? (
            <Panel title="Source Coverage" hint="Platform/domain mix used in this run" icon={<Globe className="h-4 w-4" />}>
              {isEmpty ? (
                <div className="space-y-3">
                  <EmptyCard label="Domains" />
                </div>
              ) : sourceStats.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  No source coverage data yet.
                </div>
              ) : (
                <div className="max-h-[320px] overflow-auto pr-1">
                  <div className="space-y-2">
                    {sourceStats.map((s) => (
                      <button
                        key={s.source}
                        type="button"
                        className="w-full rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2 text-left transition hover:bg-white/[0.06]"
                        onClick={() => {
                          const ids = (session?.evidence ?? []).filter((e) => e.source === s.source).map((e) => e.id);
                          openEvidence(`Source: ${s.source}`, ids);
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm font-semibold text-white/86">{s.source}</div>
                          <div className="text-[11px] text-white/45 mono">{s.count}</div>
                        </div>
                        <div className="mt-1 text-[11px] text-white/55">
                          {s.latestKind === 'published' ? 'Published' : 'Observed'} {formatTime(s.latestAt)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          ) : null}

          {panelOpen.narratives ? (
            <Panel title="Narratives" hint="Story clusters and momentum" icon={<BookOpen className="h-4 w-4" />}>
              {isEmpty ? (
                <div className="space-y-3">
                  <EmptyCard label="Cluster map" />
                </div>
              ) : (session.narratives?.length || session.clusters.length) === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                  No synthesized narratives yet.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge tone="orange" className="mono">clusters {narrativeStats.count}</Badge>
                    {narrativeStats.rising ? <Badge tone="teal" className="mono">rising {narrativeStats.rising}</Badge> : null}
                    {narrativeStats.steady ? <Badge tone="orange" className="mono">steady {narrativeStats.steady}</Badge> : null}
                    {narrativeStats.fading ? <Badge className="mono">fading {narrativeStats.fading}</Badge> : null}
                  </div>
                  <div className="max-h-[320px] overflow-auto pr-1">
                    <div className="space-y-2">
                      {(session.narratives?.length
                        ? session.narratives.map((narrative, idx) => ({
                            id: narrative.narrativeId || `narr_${idx}`,
                            title: narrative.title,
                            summary: narrative.summary,
                            momentum: narrative.momentum,
                            evidenceIds: narrative.topPostIds,
                            confidence: narrative.confidence,
                            iconKey: narrative.iconKey,
                          }))
                        : session.clusters.map((cluster) => ({
                            id: cluster.id,
                            title: cluster.title,
                            summary: cluster.summary,
                            momentum: cluster.momentum,
                            evidenceIds: cluster.evidenceIds,
                            confidence: undefined,
                            iconKey: cluster.related?.[0] || 'noise',
                          }))).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="w-full rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2 text-left transition hover:bg-white/[0.06]"
                          onClick={() => openEvidence(`Narrative: ${item.title}`, item.evidenceIds)}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-semibold text-white/86">{item.title}</div>
                            <Badge
                              tone={item.momentum === 'rising' ? 'teal' : item.momentum === 'steady' ? 'orange' : 'neutral'}
                              className="capitalize"
                            >
                              {item.momentum}
                            </Badge>
                          </div>
                          <div className="mt-1 text-sm text-white/65">{item.summary}</div>
                          <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                            <Badge className="mono">{item.iconKey}</Badge>
                            {typeof item.confidence === 'number' ? (
                              <Badge className="mono">conf {Math.round(item.confidence * 100)}%</Badge>
                            ) : null}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          ) : null}

          </div>

          {chatPanelOpen ? (
            <ChatPanel
              chatMode={chatMode}
              setChatMode={setChatMode}
              setChatPanelOpen={setChatPanelOpen}
              running={running}
              session={session}
              runMeta={runMeta}
              plan={plan}
              search={search}
              platformSearchProgress={platformSearchProgress}
              queryQueue={queryQueue}
              scrapeQueue={scrapeQueue}
              summariesCount={summariesCount}
              workspaceNodesCount={workspaceGraph.nodes.length}
              workspaceEdgesCount={workspaceGraph.edges.length}
              graphVariant={graphVariant}
              warnings={warnings}
              messages={messages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              showChatSuggestions={showChatSuggestions}
              runChat={runChat}
              askWithContext={askWithContext}
              mentionState={mentionState}
              renderMessageContent={renderMessageContent}
            />
          ) : null}
        </div>
      </main>

      <Drawer
        open={drawerOpen}
        title={drawerTitle}
        onClose={() => setDrawerOpen(false)}
      >
        {drawerEvidence.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
            No evidence selected yet.
          </div>
        ) : (
          <div className="space-y-3">
            {drawerNote ? (
              <div className="rounded-2xl border border-white/10 bg-black/10 px-3 py-3 text-sm text-white/70">
                <div className="text-[11px] font-semibold tracking-[0.18em] text-white/50">WHY THIS LINK</div>
                <div className="mt-1 leading-relaxed">{drawerNote}</div>
              </div>
            ) : null}
            {drawerEvidence.map((ev) => (
              <div key={ev.id} className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm font-semibold text-white/86">{ev.title}</div>
                  <div className="text-[11px] text-white/45 mono">
                    {ev.timeKind === 'published' ? 'Published' : 'Seen'} {formatTime(ev.publishedAt)}
                  </div>
                </div>
                <div className="mt-1 text-[11px] text-white/50">
                  {ev.source}
                  {ev.language ? ` · ${ev.language.toUpperCase()}` : ''}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-white/55">
                  <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5">ARTICLE</span>
                  <span className="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-white/50">
                    {ev.excerptSource === 'markdown' ? 'Bright Data markdown' : 'SERP snippet'}
                  </span>
                </div>
                {(() => {
                  const tapeTags = tapeTagsByEvidenceId.get(ev.id) || [];
                  const catalysts = (ev.aiSummary?.catalysts || []).slice(0, 3);
                  const entities = (ev.aiSummary?.entities || []).slice(0, 2);
                  const tags = tapeTags.slice(0, 4);
                  if (!tags.length && !catalysts.length && !entities.length) return null;
                  return (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {tags.map((tag) => (
                        <Badge key={`${ev.id}_t_${tag}`} tone={toneForTag(tag)} className="mono">
                          {tag}
                        </Badge>
                      ))}
                      {catalysts.map((c) => (
                        <Badge key={`${ev.id}_c_${c}`} tone="teal" className="mono">
                          {c}
                        </Badge>
                      ))}
                      {entities.map((c) => (
                        <Badge key={`${ev.id}_e_${c}`} tone="neutral" className="mono text-white/70">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  );
                })()}
                {(() => {
                  const excerpt = ev.excerpt ? sanitizeExcerpt(ev.excerpt) : '';
                  return excerpt ? <div className="mt-2 text-sm leading-relaxed text-white/72">{excerpt}</div> : null;
                })()}

                {ev.aiSummary?.bullets?.length ? (
                  <div className="mt-3 rounded-2xl border border-white/10 bg-black/10 px-3 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-semibold tracking-[0.18em] text-white/55">AI SUMMARY</div>
                      {typeof ev.aiSummary.confidence === 'number' ? (
                        <div className="text-[11px] text-white/45 mono">
                          conf {Math.round(ev.aiSummary.confidence * 100)}%
                        </div>
                      ) : null}
                    </div>
                    <div className="mt-2 space-y-1 text-sm text-white/75">
                      {ev.aiSummary.bullets.slice(0, 5).map((b, idx) => (
                        <div key={`${ev.id}_b_${idx}`} className="flex gap-2">
                          <span className="text-white/35">-</span>
                          <span>{b}</span>
                        </div>
                      ))}
                    </div>
                    {(ev.aiSummary.catalysts?.length || ev.aiSummary.entities?.length) ? (
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-white/55">
                        {(ev.aiSummary.catalysts || []).slice(0, 6).map((c) => (
                          <span key={`${ev.id}_c_${c}`} className="rounded-full bg-white/[0.04] px-2.5 py-1">
                            {c}
                          </span>
                        ))}
                        {(ev.aiSummary.entities || []).slice(0, 6).map((c) => (
                          <span key={`${ev.id}_e_${c}`} className="rounded-full bg-white/[0.03] px-2.5 py-1 text-white/50">
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="mt-2 flex items-center gap-2">
                  <a
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs text-[rgba(153,197,255,0.9)] hover:text-white underline underline-offset-4"
                  >
                    Open source
                  </a>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label="Copy source link"
                    onClick={async () => {
                      const ok = await copyToClipboard(ev.url);
                      if (ok) setCopiedKey(`ev.url.${ev.id}`);
                    }}
                  >
                    <Copy className={cn('h-3.5 w-3.5', copiedKey === `ev.url.${ev.id}` ? 'text-white/85' : 'text-white/55')} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Drawer>

      <Drawer
        open={issuesDrawerOpen}
        title="Warnings & Errors"
        subtitle="Run issues from live SSE and session replay"
        onClose={() => setIssuesDrawerOpen(false)}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <Badge className="mono">issues {issueStats.total}</Badge>
            <Badge tone="orange" className="mono">
              warn {issueStats.warn}
            </Badge>
            <Badge tone="blue" className="mono">
              error {issueStats.error}
            </Badge>
          </div>

          {!issueRows.length ? (
            <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
              No warnings or errors captured for this session.
            </div>
          ) : (
            <div className="max-h-[62vh] overflow-auto rounded-2xl border border-white/10 bg-black/10 p-2">
              <div className="space-y-1.5">
                {issueRows.map((issue) => (
                  <div
                    key={issue.id}
                    className={cn(
                      'rounded-xl border px-2.5 py-2 text-xs',
                      issue.level === 'error'
                        ? 'border-[rgba(255,82,28,0.35)] bg-[rgba(255,82,28,0.08)] text-[rgba(255,212,198,0.95)]'
                        : 'border-[rgba(255,190,125,0.32)] bg-[rgba(255,190,125,0.08)] text-[rgba(255,224,182,0.95)]',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="mono text-[10px] uppercase tracking-[0.12em] text-white/55">
                          {issue.event}
                        </div>
                        <div className="mt-0.5 whitespace-pre-wrap break-words">{issue.message}</div>
                      </div>
                      <div className="shrink-0 mono text-[10px] text-white/45">{formatTime(issue.ts)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        open={timingsDrawerOpen}
        title="Stage Timings"
        subtitle="Per-stage runtime and top API time usage"
        onClose={() => setTimingsDrawerOpen(false)}
      >
        {!session ? (
          <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
            Start a run to capture timings.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <Badge className="mono">elapsed {formatElapsedMs(totalElapsedMs)}</Badge>
              <Badge className="mono">
                {stepLabel} {formatElapsedMs(currentStepSpentMs)}
              </Badge>
              {slowestStageRows.map((row) => (
                <Badge key={`drawer_stage_top_${row.step}`} className="mono">
                  {row.label} {formatElapsedMs(row.ms)}
                </Badge>
              ))}
              {topPerfApi ? (
                <Badge className="mono">
                  api {topPerfApi.name} {formatElapsedMs(topPerfApi.totalMs)}
                </Badge>
              ) : null}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] p-2.5">
              <div className="text-[10px] font-semibold tracking-[0.14em] text-white/45">STAGE TIMINGS</div>
              <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
                {stageTimingRows.map((row) => (
                  <div
                    key={`drawer_stage_timing_${row.step}`}
                    className={cn(
                      'flex items-center justify-between rounded-lg border px-2 py-1 text-[11px]',
                      session.step === row.step && running
                        ? 'border-white/20 bg-white/[0.08] text-white/88'
                        : row.ms > 0
                          ? 'border-white/12 bg-white/[0.04] text-white/74'
                          : 'border-white/8 bg-white/[0.02] text-white/45',
                    )}
                  >
                    <span className="truncate pr-2">{row.label}</span>
                    <span className="mono">{row.ms > 0 ? formatElapsedMs(row.ms) : '—'}</span>
                  </div>
                ))}
              </div>
            </div>

            {topPerfApis.length ? (
              <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] p-2.5">
                <div className="text-[10px] font-semibold tracking-[0.14em] text-white/45">TOP API TIMINGS</div>
                <div className="mt-1.5 space-y-1">
                  {topPerfApis.map((api) => (
                    <div
                      key={`drawer_api_timing_${api.name}`}
                      className="flex items-center justify-between rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1 text-[11px] text-white/74"
                    >
                      <span className="truncate pr-2">
                        {api.name}
                        <span className="text-white/40"> · {api.calls} calls</span>
                      </span>
                      <span className="mono">{formatElapsedMs(api.totalMs)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </Drawer>

      <Drawer
        open={debugDrawerOpen}
        title="Live Debug Stream"
        subtitle="Runtime SSE events and backend status logs"
        onClose={() => setDebugDrawerOpen(false)}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <Badge className="mono">logs {liveDebugLogs.length}</Badge>
            <Badge className="mono">info {debugLogStats.info}</Badge>
            <Badge tone="teal" className="mono">
              ok {debugLogStats.ok}
            </Badge>
            <Badge tone="orange" className="mono">
              warn {debugLogStats.warn}
            </Badge>
            <Badge tone="blue" className="mono">
              error {debugLogStats.error}
            </Badge>
            <button
              type="button"
              className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/65 transition hover:text-white/85"
              onClick={() => setLiveDebugLogs([])}
              disabled={!liveDebugLogs.length}
            >
              Clear
            </button>
          </div>
          {!debugLogRows.length ? (
            <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
              No runtime logs yet. Start a run to stream step-by-step backend updates.
            </div>
          ) : (
            <div className="max-h-[62vh] overflow-auto rounded-2xl border border-white/10 bg-black/10 p-2">
              <div className="space-y-1.5">
                {debugLogRows.map((row) => (
                  <div
                    key={row.id}
                    className={cn(
                      'rounded-xl border px-2.5 py-2 text-xs',
                      row.level === 'error'
                        ? 'border-[rgba(255,82,28,0.35)] bg-[rgba(255,82,28,0.08)] text-[rgba(255,212,198,0.95)]'
                        : row.level === 'warn'
                          ? 'border-[rgba(255,190,125,0.32)] bg-[rgba(255,190,125,0.08)] text-[rgba(255,224,182,0.95)]'
                          : row.level === 'ok'
                            ? 'border-[rgba(45,212,191,0.28)] bg-[rgba(45,212,191,0.08)] text-[rgba(199,250,241,0.95)]'
                            : 'border-white/10 bg-white/[0.03] text-white/78',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="mono text-[10px] uppercase tracking-[0.12em] text-white/55">{row.event}</div>
                        <div className="mt-0.5 whitespace-pre-wrap break-words">{row.message}</div>
                      </div>
                      <div className="shrink-0 mono text-[10px] text-white/45">{formatTime(row.ts)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        open={traceOpen}
        title="Run Trace"
        subtitle="Stored pipeline events (Neon/Postgres)"
        onClose={() => setTraceOpen(false)}
      >
        {!session ? (
          <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
            Run a topic to generate a trace.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white/90 mono">{session.id}</div>
                <div className="mt-0.5 text-[11px] text-white/45">
                  {session.topic} · {runMeta?.provider ?? 'ai'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-white/12 bg-white/[0.03]"
                  onClick={async () => {
                    const ok = await copyToClipboard(session.id);
                    if (ok) setCopiedKey('trace.session');
                  }}
                  disabled={!isUuid(session.id)}
                >
                  <Copy className="h-4 w-4" />
                  {copiedKey === 'trace.session' ? 'Copied' : 'Copy'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-white/12 bg-white/[0.03]"
                  onClick={() => void fetchTrace(session.id)}
                  disabled={traceLoading || !isUuid(session.id)}
                >
                  <RefreshCw className={cn('h-4 w-4', traceLoading ? 'animate-spin' : '')} />
                  Refresh
                </Button>
              </div>
            </div>

            {traceError ? (
              <div className="rounded-2xl border border-white/10 bg-[rgba(255,82,28,0.08)] px-3 py-2 text-xs text-white/70">
                {traceError}
              </div>
            ) : null}

            {!isUuid(session.id) ? (
              <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                Waiting for server session id…
              </div>
            ) : traceLoading && !trace ? (
              <div className="space-y-2">
                <div className="h-12 rounded-2xl bg-white/[0.03] shimmer" />
                <div className="h-12 rounded-2xl bg-white/[0.03] shimmer" />
                <div className="h-12 rounded-2xl bg-white/[0.03] shimmer" />
              </div>
            ) : !trace ? (
              <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                No stored trace yet. Click refresh, or finish the run and refresh again.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-white/45">
                  <span>
                    Stored:{' '}
                    <span className="mono text-white/70">{new Date(trace.session.created_at).toLocaleTimeString()}</span>
                  </span>
                  <span className="mono">{trace.events.length} events</span>
                </div>

                {(stageTimingRows.some((row) => row.ms > 0) || topPerfApis.length) ? (
                  <div className="space-y-2 rounded-2xl border border-white/10 bg-[var(--panel-2)] p-2.5">
                    {stageTimingRows.some((row) => row.ms > 0) ? (
                      <div>
                        <div className="text-[10px] font-semibold tracking-[0.14em] text-white/45">STAGE TIMINGS</div>
                        <div className="mt-1 grid gap-1 sm:grid-cols-2">
                          {stageTimingRows.map((row) => (
                            <div
                              key={`trace_stage_timing_${row.step}`}
                              className={cn(
                                'flex items-center justify-between rounded-lg border px-2 py-1 text-[11px]',
                                row.ms > 0 ? 'border-white/12 bg-white/[0.04] text-white/74' : 'border-white/8 bg-white/[0.02] text-white/45',
                              )}
                            >
                              <span className="truncate pr-2">{row.label}</span>
                              <span className="mono">{row.ms > 0 ? formatElapsedMs(row.ms) : '—'}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {topPerfApis.length ? (
                      <div>
                        <div className="text-[10px] font-semibold tracking-[0.14em] text-white/45">TOP API TIMINGS</div>
                        <div className="mt-1 space-y-1">
                          {topPerfApis.map((api) => (
                            <div
                              key={`trace_api_timing_${api.name}`}
                              className="flex items-center justify-between rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1 text-[11px] text-white/74"
                            >
                              <span className="truncate pr-2">
                                {api.name}
                                <span className="text-white/40"> · {api.calls} calls</span>
                              </span>
                              <span className="mono">{formatElapsedMs(api.totalMs)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="max-h-[62vh] overflow-auto rounded-2xl border border-white/10 bg-[var(--panel-2)] p-2">
                  <div className="space-y-2">
                    {trace.events.map((ev) => {
                      const summary = (() => {
                        const p = ev.payload;
                        if (ev.type === 'step') {
                          const step = normalizePipelineStep(String(p?.step || ''));
                          return `${STEP_LABEL[step]} · ${Math.round((p?.progress ?? 0) * 100)}%`;
                        }
                        if (ev.type === 'plan') return `${(p?.keywords?.length ?? p?.queries?.length ?? 0)} keywords`;
                        if (ev.type === 'search.partial')
                          return `${p?.query ?? 'query'} · ${p?.platform ?? 'platform'} · ${p?.found ?? 0} found`;
                        if (ev.type === 'search') return `${(p?.results?.length ?? 0)} results`;
                        if (ev.type === 'evidence') return `${(p?.items?.length ?? 0)} evidence`;
                        if (ev.type === 'tape') return `${(p?.items?.length ?? 0)} tape items`;
                        if (ev.type === 'graph') return `${(p?.nodes?.length ?? 0)} nodes · ${(p?.edges?.length ?? 0)} edges`;
                        if (ev.type === 'clusters') return `${(p?.items?.length ?? 0)} clusters`;
                        if (ev.type === 'ai.usage') {
                          const tag = String(p?.tag || 'ai');
                          const total = Number(p?.total_tokens ?? 0);
                          const model = String(p?.model || '');
                          return `${tag} · ${total} tok${model ? ` · ${model}` : ''}`;
                        }
                        if (ev.type === 'warn' || ev.type === 'error') return String(p?.message || '').slice(0, 140);
                        if (ev.type === 'message') return String(p?.content || '').slice(0, 140);
                        if (ev.type === 'done') return 'done';
                        return '';
                      })();

                      return (
                        <div key={ev.id} className="rounded-2xl border border-white/10 bg-black/10 px-3 py-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="mono text-[11px] font-semibold text-white/70">{ev.type}</div>
                              {summary ? (
                                <div className="mt-1 truncate text-sm text-white/80">{summary}</div>
                              ) : null}
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-[11px] text-white/45 mono">{new Date(ev.created_at).toLocaleTimeString()}</div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="mt-1 h-7 w-7"
                                aria-label="Copy event payload"
                                onClick={async () => {
                                  const text = JSON.stringify({ type: ev.type, payload: ev.payload }, null, 2);
                                  const ok = await copyToClipboard(text);
                                  if (ok) setCopiedKey(`trace.ev.${ev.id}`);
                                }}
                              >
                                <Copy className={cn('h-3.5 w-3.5', copiedKey === `trace.ev.${ev.id}` ? 'text-white/85' : 'text-white/55')} />
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <FullscreenGraphModal
        open={graphFullscreen}
        onClose={() => setGraphFullscreen(false)}
        sessionTopic={session?.topic}
        hasWorkspaceGraph={hasWorkspaceGraph}
        workspaceGraph={workspaceGraph}
        evidenceView={evidenceView}
        setEvidenceView={setEvidenceView}
        graphFitSignal={graphFitSignal}
        setGraphFitSignal={setGraphFitSignal}
        selectedNodeId={selectedNodeId}
        setSelectedNodeId={setSelectedNodeId}
        selectedEdgeId={selectedEdgeId}
        setSelectedEdgeId={setSelectedEdgeId}
        flowFocusNodeId={flowFocusNodeId}
        setFlowFocusNodeId={setFlowFocusNodeId}
        flowFocusEdgeId={flowFocusEdgeId}
        setFlowFocusEdgeId={setFlowFocusEdgeId}
        selectedTag={selectedTag}
        setSelectedTag={setSelectedTag}
        timelineData={timelineData}
        openEvidence={openEvidence}
        drawerEvidence={drawerEvidence}
        drawerTitle={drawerTitle}
        tapeTagsByEvidenceId={tapeTagsByEvidenceId}
        sessionId={session?.id}
        topic={topic}
        askWithContext={askWithContext}
        copiedKey={copiedKey}
        setCopiedKey={setCopiedKey}
      />
    </div>
  );
}
