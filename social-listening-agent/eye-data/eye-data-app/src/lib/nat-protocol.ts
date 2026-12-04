// Shared NAT protocol helpers used by both the WebSocket transport
// (run-transport.ts) and the SSE proxy route (/api/run/route.ts).

export type NatSocketStatus = 'in_progress' | 'complete' | 'completed' | 'failed';
export type NatProgressKind = 'workflow' | 'stage';
export type NatProgressStatus = 'started' | 'completed';

export type NatProgressEvent = {
  kind: NatProgressKind;
  name: string;
  status: NatProgressStatus;
  progress?: number;
  sessionId?: string;
  step?: string;
  topic?: string;
  reportedStep?: string;
};

export const NAT_PROGRESS_STEPS = new Set([
  'plan',
  'search',
  'collect',
  'rank',
  'analyze',
  'synthesize',
  'render',
  'persist',
]);

export const NAT_STAGE_TO_PIPELINE_STEP: Record<string, string> = {
  plan: 'plan',
  search: 'search',
  collect: 'collect',
  rank: 'rank',
  analyze: 'analyze_posts',
  synthesize: 'synthesize_narratives',
  render: 'render',
};

export function extractNatStructuredText(value: unknown): string {
  if (typeof value === 'string') return value.trim();

  if (Array.isArray(value)) {
    return value
      .map((item) => extractNatStructuredText(item))
      .filter(Boolean)
      .join('\n')
      .trim();
  }

  if (!value || typeof value !== 'object') return '';

  const record = value as Record<string, unknown>;

  if (typeof record.content === 'string' && record.content.trim()) {
    return record.content.trim();
  }

  const nestedContent = extractNatStructuredText(record.content);
  if (nestedContent) return nestedContent;

  if (typeof record.text === 'string' && record.text.trim()) {
    return record.text.trim();
  }

  if (Array.isArray(record.messages)) {
    const joined = record.messages
      .map((message) => extractNatStructuredText(message))
      .filter(Boolean)
      .join('\n')
      .trim();
    if (joined) return joined;
  }

  return '';
}

export function extractNatTextFromSerializedJson(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const text = extractNatStructuredText(parsed);
    return text || null;
  } catch {
    return null;
  }
}

export function extractNatText(value: unknown): string {
  if (typeof value === 'string') {
    return extractNatTextFromSerializedJson(value) || value;
  }
  if (!value || typeof value !== 'object') return '';

  const record = value as Record<string, unknown>;
  if (typeof record.text === 'string') {
    return extractNatTextFromSerializedJson(record.text) || record.text;
  }
  if (typeof record.payload === 'string') {
    return extractNatTextFromSerializedJson(record.payload) || record.payload;
  }
  if (typeof record.output === 'string') {
    return extractNatTextFromSerializedJson(record.output) || record.output;
  }

  const structuredText = extractNatStructuredText(value);
  if (structuredText) return structuredText;

  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

export function parseNatPythonPayload(value: string): Record<string, unknown> | null {
  const normalized = value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const match = normalized.match(/payload=(\{[\s\S]*?\})(?:\)|\s+usage_info=|\s+UUID=)/);
  if (!match) return null;

  const pythonDict = match[1]
    .replace(/\bNone\b/g, 'null')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/'/g, '"');

  try {
    const parsed = JSON.parse(pythonDict) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }

  return null;
}

// Extract the repr's top-level `name='...'` (e.g. `name='plan'`), which is the
// stage/workflow identifier. Distinct from the HTTP envelope's outer `name`,
// which is an intermediate step type like `CUSTOM_START` / `CUSTOM_END`.
export function parseNatPythonReprName(value: string): string | null {
  const normalized = value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const match = normalized.match(/(?:^|\s)name='([^']+)'/);
  return match ? match[1] : null;
}

export function parseNatRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function parseNatProgressValue(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(1, value));
}

export function parseNatIntermediateProgress(content: unknown): NatProgressEvent | null {
  const contentRecord = parseNatRecord(content);
  if (!contentRecord) return null;

  const payloadRecord =
    parseNatRecord(contentRecord.payload) ??
    (typeof contentRecord.payload === 'string' ? parseNatPythonPayload(contentRecord.payload) : null) ??
    contentRecord;
  const kind = payloadRecord.kind;
  const status = payloadRecord.status;

  if (kind !== 'workflow' && kind !== 'stage') return null;
  if (status !== 'started' && status !== 'completed') return null;

  // For display, prefer the repr's `name='...'` over the envelope's outer `name`
  // (which, over HTTP SSE, is the intermediate step TYPE like `CUSTOM_START` /
  // `CUSTOM_END`, not a human-readable stage name).
  const reprName =
    typeof contentRecord.payload === 'string' ? parseNatPythonReprName(contentRecord.payload) : null;
  const envelopeName =
    typeof contentRecord.name === 'string' && contentRecord.name.trim() ? contentRecord.name.trim() : '';
  const envelopeNameIsStepType =
    envelopeName === 'CUSTOM_START' || envelopeName === 'CUSTOM_END';

  const name =
    (reprName && reprName.trim()) ||
    (!envelopeNameIsStepType && envelopeName) ||
    (typeof payloadRecord.step === 'string' && payloadRecord.step.trim()) ||
    kind;

  const event: NatProgressEvent = {
    kind,
    name,
    status,
  };

  const progress = parseNatProgressValue(payloadRecord.progress);
  if (progress !== undefined) {
    event.progress = progress;
  }

  if (kind === 'workflow') {
    if (typeof payloadRecord.session_id === 'string' && payloadRecord.session_id.trim()) {
      event.sessionId = payloadRecord.session_id.trim();
    }
    if (typeof payloadRecord.step === 'string' && payloadRecord.step.trim()) {
      event.step = payloadRecord.step.trim();
    }
    if (typeof payloadRecord.topic === 'string' && payloadRecord.topic.trim()) {
      event.topic = payloadRecord.topic.trim();
    }
    return event;
  }

  if (typeof payloadRecord.step !== 'string' || !NAT_PROGRESS_STEPS.has(payloadRecord.step)) {
    return null;
  }

  event.step = payloadRecord.step;

  if (typeof payloadRecord.reported_step === 'string' && payloadRecord.reported_step.trim()) {
    event.reportedStep = payloadRecord.reported_step.trim();
  }

  return event;
}

export function mergeNatResponseText(current: string, nextChunk: string, status?: NatSocketStatus): string {
  if (!nextChunk) return current;
  if (!current) return nextChunk;

  if ((status === 'complete' || status === 'completed') && nextChunk.startsWith(current)) {
    return nextChunk;
  }

  return `${current}${nextChunk}`;
}

export function mapNatProgressToPipelineStep(progressEvent: NatProgressEvent): string | null {
  const reportedStep = typeof progressEvent.reportedStep === 'string' ? progressEvent.reportedStep.trim() : '';
  if (reportedStep) {
    if (reportedStep === 'analyze') return 'analyze_posts';
    if (reportedStep === 'synthesize') return 'synthesize_narratives';
    if (reportedStep === 'persist') return progressEvent.status === 'completed' ? 'ready' : null;
    return reportedStep;
  }

  const stageStep = typeof progressEvent.step === 'string' ? progressEvent.step.trim() : '';
  if (!stageStep) return null;
  if (stageStep === 'persist') return progressEvent.status === 'completed' ? 'ready' : null;

  return NAT_STAGE_TO_PIPELINE_STEP[stageStep] || null;
}
