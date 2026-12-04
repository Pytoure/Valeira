import type { PipelineStep, PlanEvent, SearchResult } from './PipelineTimeline';
import type { GraphNode, GraphEdge } from './types';

export type { PipelineStep, PlanEvent, SearchResult, GraphNode, GraphEdge };

export type EvidenceItem = {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: number;
  observedAt: number;
  timeKind: 'published' | 'observed';
  language?: string;
  excerpt?: string;
  excerptSource?: 'serp' | 'markdown';
  aiSummary?: {
    bullets: string[];
    entities?: string[];
    catalysts?: string[];
    sentiment?: 'bullish' | 'bearish' | 'mixed' | 'neutral';
    confidence?: number;
  };
};

export type TapeItem = {
  id: string;
  title: string;
  source: string;
  publishedAt: number;
  tags: string[];
  evidenceId: string;
};

export type StoryCluster = {
  id: string;
  title: string;
  summary: string;
  momentum: 'rising' | 'steady' | 'fading';
  evidenceIds: string[];
  related: string[];
};

export type SentimentLabel = 'positive' | 'negative' | 'mixed' | 'neutral';
export const SENTIMENT_ORDER: SentimentLabel[] = ['positive', 'negative', 'mixed', 'neutral'];

export type IconKey =
  | 'pricing'
  | 'performance'
  | 'reliability'
  | 'support'
  | 'feature_gap'
  | 'feature_request'
  | 'integration'
  | 'compliance'
  | 'trust'
  | 'community_love'
  | 'switching_intent'
  | 'noise';

export type SocialCard = {
  postId: string;
  evidenceId: string;
  cardType: 'rich' | 'compact';
  platform: 'reddit' | 'x' | 'linkedin' | 'other';
  author: string;
  timestamp: number;
  url: string;
  excerpt: string;
  queryKeyword?: string | null;
  queryKeywords?: string[];
  sentimentLabel: SentimentLabel;
  sentimentConfidence: number;
  keyTakeaway: string;
  riskTags: IconKey[];
  opportunityTags: IconKey[];
  narrativeIds: string[];
  iconKey: IconKey;
  evidenceQuality: number;
};

export type SocialNarrative = {
  narrativeId: string;
  title: string;
  summary: string;
  sentimentLean: SentimentLabel;
  confidence: number;
  momentum: 'rising' | 'steady' | 'fading';
  postCount: number;
  topPostIds: string[];
  iconKey: IconKey;
};

export type ExecutiveBrief = {
  sentimentDistribution: Record<SentimentLabel, number>;
  topRisks: IconKey[];
  topOpportunities: IconKey[];
  recommendedActions: string[];
  confidenceNote: string;
  coverage: {
    totalCollected: number;
    byPlatform: Record<string, number>;
  };
  whatChanged24h?: string;
};

export type Session = {
  id: string;
  topic: string;
  startedAt: number;
  step: PipelineStep;
  progress: number;
  tape: TapeItem[];
  clusters: StoryCluster[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  evidence: EvidenceItem[];
  cards: SocialCard[];
  excludedCards?: SocialCard[];
  narratives: SocialNarrative[];
  brief: ExecutiveBrief | null;
  coverage: Record<string, unknown> | null;
  series: number[];
  seriesTs: number[];
  snapshotMode?: boolean;
};

export type KeywordCoverageItem = {
  query: string;
  added?: number;
  rawAdded?: number;
  found?: number;
  discoveryFound?: number;
  foundTotal?: number;
  platformCounts?: Partial<Record<'reddit' | 'x' | 'linkedin', number>>;
  completedPlatforms?: number;
  expectedPlatforms?: number;
  posts: Array<
    SearchResult & {
      platform?: string;
      domain?: string;
    }
  >;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
};

export type TraceEventRow = {
  id: number;
  created_at: string;
  type: string;
  payload: any;
};

export type TraceResponse = {
  session: {
    id: string;
    created_at: string;
    topic: string;
    status: string;
    step: string;
    progress: number;
    meta: any;
  };
  events: TraceEventRow[];
};

export type PerfApiEntry = {
  name: string;
  calls: number;
  totalMs: number;
  avgMs: number;
  failures: number;
};

export type PerfSummary = {
  status: string;
  totalMs: number;
  generatedAt: number;
  marksStored: number;
  stepDurationsMs: Record<string, number>;
  api: PerfApiEntry[];
};

export type StepDurationsMs = Partial<Record<PipelineStep, number>>;

export type SessionSnapshotArtifacts = {
  evidence?: EvidenceItem[];
  tape?: TapeItem[];
  nodes?: GraphNode[];
  edges?: GraphEdge[];
  clusters?: StoryCluster[];
  cards?: SocialCard[];
  excludedCards?: SocialCard[];
  narratives?: SocialNarrative[];
  brief?: ExecutiveBrief | null;
  coverage?: Record<string, unknown> | null;
  map?: { nodes?: GraphNode[]; edges?: GraphEdge[] };
};

export type SessionSnapshotMeta = {
  provider?: string;
  model?: string;
  plan?: PlanEvent;
  selectedUrls?: string[];
  artifacts?: SessionSnapshotArtifacts;
  perf?: PerfSummary;
};

export type SessionsListItem = {
  id: string;
  status?: string;
};

export type SessionsListResponse = {
  sessions?: SessionsListItem[];
};

export type DebugLogLevel = 'info' | 'warn' | 'error' | 'ok';

export type LiveDebugLog = {
  id: string;
  ts: number;
  event: string;
  message: string;
  level: DebugLogLevel;
};

export type RunIssueLevel = 'warn' | 'error';

export type RunIssue = {
  id: string;
  ts: number;
  level: RunIssueLevel;
  message: string;
  event: 'warn' | 'error';
};

export type ReferenceToken =
  | { kind: 'node'; id: string }
  | { kind: 'evidence'; id: string }
  | { kind: 'tag'; id: string };
