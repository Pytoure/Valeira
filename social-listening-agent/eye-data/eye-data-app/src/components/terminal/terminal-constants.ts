import type { PipelineStep, SocialPlatformKey } from './PipelineTimeline';

export const STEP_LABEL: Record<PipelineStep, string> = {
  idle: 'Waiting Input',
  plan: 'Keyword Strategy',
  search: 'Social + Web Search',
  collect: 'Evidence Build',
  rank: 'Prioritize Posts',
  analyze_posts: 'AI Post Analysis',
  synthesize_narratives: 'Build Categories',
  compose_brief: 'Executive Brief',
  render: 'Persist + Replay',
  ready: 'Complete',
};

export const TIMED_PIPELINE_STEPS: PipelineStep[] = [
  'plan',
  'search',
  'collect',
  'rank',
  'analyze_posts',
  'synthesize_narratives',
  'compose_brief',
  'render',
  'ready',
];

export const PLATFORM_ORDER: SocialPlatformKey[] = ['reddit', 'x', 'linkedin'];

export const LIVE_DEBUG_LOG_LIMIT = 320;
export const RUN_ISSUE_LIMIT = 220;

export const CHAT_SUGGESTIONS = [
  'What do people like most about Bright Data this month?',
  'What are the strongest complaints and how frequent are they?',
  'Which audience segments are most positive vs critical?',
  'Show competing narratives across Reddit, X, and LinkedIn',
  'What should product prioritize next based on evidence?',
  'What should comms watch next if sentiment worsens?',
] as const;

export const TOPIC_TYPED_EXAMPLES = [
  'What do people think of Bright Data in the last 30 days?',
  'Compare sentiment: Bright Data vs alternatives across social channels.',
  'Map the top trust and reliability concerns by platform.',
  'What features are praised most by growth teams vs developers?',
  'Show the strongest evidence-linked positives and criticisms this month.',
] as const;

export const TOPIC_QUICK_STARTS = [
  'Bright Data sentiment last 30 days',
  'Bright Data complaints by platform',
  'Bright Data vs alternatives',
  'Bright Data trust and reliability',
] as const;

export const LAST_ACTIVE_SESSION_KEY = 'eye_data:last_session_id';
