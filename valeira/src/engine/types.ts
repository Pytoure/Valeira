export type Platform = "tiktok" | "instagram" | "x" | "youtube" | "reddit" | "hackernews";

export const PLATFORMS: Platform[] = ["tiktok", "instagram", "x", "youtube", "reddit", "hackernews"];

export const PLATFORM_LABEL: Record<Platform, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  x: "X",
  youtube: "YouTube",
  reddit: "Reddit",
  hackernews: "Hacker News",
};

export interface Metrics {
  likes: number;
  comments: number;
  shares: number;
  views: number;
}

/** A single public post, normalized across platforms. */
export interface Signal {
  id: string;
  platform: Platform;
  author: string;
  text: string;
  url: string;
  ts: number; // epoch ms
  metrics: Metrics;
  live: boolean; // true when fetched from a real source, false when simulated
}

export type EmotionName =
  | "joy" | "trust" | "fear" | "surprise" | "sadness" | "disgust" | "anger" | "anticipation";

export interface SentimentResult {
  score: number; // -1..1
  label: "positive" | "negative" | "neutral";
  confidence: number; // 0..1
}

export interface EmotionResult {
  scores: Record<EmotionName, number>; // normalized 0..1
  primary: EmotionName;
  secondary: EmotionName | null;
  intensity: number; // 0..1
}

export interface AnalyzedSignal extends Signal {
  sentiment: SentimentResult;
  emotion: EmotionResult;
  relevance: number;
  recency: number;
  engagement: number; // 0..1 normalized within its platform
  virality: number; // 0..1
  score: number; // final fused score 0..1
}

export interface Narrative {
  id: string;
  title: string;
  keywords: string[];
  signalIds: string[];
  representativeIds: string[];
  weight: number; // share of total score 0..1
  sentiment: number; // mean -1..1
  emotion: EmotionName;
  platforms: Platform[];
}

export interface MomentumPoint {
  t: number; // bucket start epoch ms
  volume: number;
  forecast?: boolean;
}

export interface OracleReport {
  query: string;
  mode: "live" | "hybrid" | "simulation";
  generatedAt: number;
  signals: AnalyzedSignal[];
  narratives: Narrative[];
  hypeIndex: number; // 0..100
  momentum: MomentumPoint[];
  trend: "rising" | "peaking" | "cooling";
  sentiment: number; // -1..1
  emotions: Record<EmotionName, number>;
  platformShare: Record<Platform, number>;
  prophecy: string;
  sources: { name: string; ok: boolean; count: number }[];
}
