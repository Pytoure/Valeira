import { apiPath } from '@/lib/utils';
import {
  type NatSocketStatus,
  extractNatText,
  parseNatIntermediateProgress,
  mergeNatResponseText,
  mapNatProgressToPipelineStep,
} from '@/lib/nat-protocol';

export type PipelineTransportKind = 'sse' | 'nat_websocket';

export type PipelineRunRequest = {
  topic: string;
  question?: string;
  serpFormat?: 'light' | 'full' | 'markdown';
  narrativeCount?: number;
};

export type PipelineEventHandler = (event: string, data: unknown) => void;

export type StreamPipelineRunArgs = {
  request: PipelineRunRequest;
  signal: AbortSignal;
  onEvent: PipelineEventHandler;
};

type NatSocketMessage = {
  type?: string;
  id?: string;
  conversation_id?: string;
  parent_id?: string;
  status?: NatSocketStatus;
  content?: unknown;
  error?: {
    code?: string;
    message?: string;
    details?: string;
  };
};

const DEFAULT_NAT_WEBSOCKET_PATH = '/websocket';

function parseSseMessage(raw: string): { event: string; data: unknown } | null {
  const lines = raw.split('\n');
  let event = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim() || 'message';
      continue;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trim());
    }
  }

  const dataText = dataLines.join('\n');
  if (!dataText) return null;

  try {
    return { event, data: JSON.parse(dataText) };
  } catch {
    return { event, data: dataText };
  }
}

function isAbortError(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return true;
  const message = error instanceof Error ? error.message : String(error || '');
  return /abort|unmount/i.test(message);
}

async function consumeSseStream({
  response,
  signal,
  onEvent,
}: {
  response: Response;
  signal: AbortSignal;
  onEvent: PipelineEventHandler;
}) {
  if (!response.body) throw new Error('Missing response body');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    if (signal.aborted) break;
    let value: Uint8Array | undefined;
    let done = false;
    try {
      const next = await reader.read();
      value = next.value;
      done = next.done;
    } catch (error) {
      if (signal.aborted || isAbortError(error)) break;
      throw error;
    }
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    buffer = buffer.replace(/\r\n/g, '\n');

    let idx = buffer.indexOf('\n\n');
    while (idx >= 0) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      if (raw.trim()) {
        const msg = parseSseMessage(raw);
        if (msg) onEvent(msg.event, msg.data);
      }
      idx = buffer.indexOf('\n\n');
    }
  }
}

async function streamPipelineRunViaSse({ request, signal, onEvent }: StreamPipelineRunArgs) {
  const response = await fetch(apiPath('/api/run'), {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text ? `Run failed (${response.status}): ${text}` : `Run failed (${response.status})`);
  }

  await consumeSseStream({ response, signal, onEvent });
}

function getConfiguredNatWebSocketUrl(): string {
  const explicitWsUrl = String(process.env.NEXT_PUBLIC_NAT_WS_URL || '').trim();
  if (explicitWsUrl) {
    let parsed: URL;
    try {
      parsed = new URL(explicitWsUrl);
    } catch {
      throw new Error('NEXT_PUBLIC_NAT_WS_URL must be a valid absolute ws:// or wss:// URL.');
    }

    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
      throw new Error('NEXT_PUBLIC_NAT_WS_URL must use the ws:// or wss:// protocol.');
    }

    if (typeof window !== 'undefined' && window.location.protocol === 'https:' && parsed.protocol !== 'wss:') {
      throw new Error('When the app is served over HTTPS, NEXT_PUBLIC_NAT_WS_URL must use the wss:// protocol.');
    }

    return parsed.toString();
  }

  const baseUrlRaw = String(process.env.NEXT_PUBLIC_NAT_BASE_URL || '').trim();
  if (!baseUrlRaw) {
    throw new Error(
      'NAT WebSocket transport is selected, but neither NEXT_PUBLIC_NAT_BASE_URL nor NEXT_PUBLIC_NAT_WS_URL is configured. Set NEXT_PUBLIC_NAT_BASE_URL to the public NAT backend URL before enabling NEXT_PUBLIC_PIPELINE_TRANSPORT=nat_websocket.',
    );
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(baseUrlRaw);
  } catch {
    throw new Error(
      'NEXT_PUBLIC_NAT_BASE_URL must be a valid absolute URL such as http://localhost:8001 or https://nat.example.com.',
    );
  }

  if (!['http:', 'https:', 'ws:', 'wss:'].includes(baseUrl.protocol)) {
    throw new Error('NEXT_PUBLIC_NAT_BASE_URL must use http://, https://, ws://, or wss://.');
  }

  if (baseUrl.protocol === 'http:') baseUrl.protocol = 'ws:';
  if (baseUrl.protocol === 'https:') baseUrl.protocol = 'wss:';

  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && baseUrl.protocol !== 'wss:') {
    throw new Error('When the app is served over HTTPS, NEXT_PUBLIC_NAT_BASE_URL must use https://.');
  }

  const configuredPath = String(process.env.NEXT_PUBLIC_NAT_WS_PATH || '').trim();
  const normalizedPath = configuredPath
    ? configuredPath.startsWith('/')
      ? configuredPath
      : `/${configuredPath}`
    : DEFAULT_NAT_WEBSOCKET_PATH;

  const trimmedBasePath = baseUrl.pathname && baseUrl.pathname !== '/' ? baseUrl.pathname.replace(/\/+$/, '') : '';
  const alreadyPointsToSocket =
    !configuredPath &&
    (trimmedBasePath === DEFAULT_NAT_WEBSOCKET_PATH ||
      trimmedBasePath.endsWith(`${DEFAULT_NAT_WEBSOCKET_PATH}`));

  baseUrl.search = '';
  baseUrl.hash = '';

  if (alreadyPointsToSocket) {
    return baseUrl.toString();
  }

  baseUrl.pathname = `${trimmedBasePath}${normalizedPath}` || DEFAULT_NAT_WEBSOCKET_PATH;
  return baseUrl.toString();
}

function buildNatPrompt(request: PipelineRunRequest): string {
  const topic = request.topic.trim();
  const question = request.question?.trim();
  if (!question) return topic;

  // The current NAT adapter consumes a single text message, so include both fields
  // in one prompt until the backend grows a structured input contract.
  return `Topic: ${topic}\nQuestion: ${question}`;
}

function buildNatWebSocketUserMessage(prompt: string, messageId: string, conversationId: string): string {
  return JSON.stringify({
    type: 'user_message',
    schema_type: 'generate_stream',
    id: messageId,
    conversation_id: conversationId,
    content: {
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: prompt,
            },
          ],
        },
      ],
    },
    timestamp: new Date().toISOString(),
  });
}

async function streamPipelineRunViaNatWebSocket({ request, signal, onEvent }: StreamPipelineRunArgs) {
  const url = getConfiguredNatWebSocketUrl();
  const conversationId = crypto.randomUUID();
  const messageId = crypto.randomUUID();
  const prompt = buildNatPrompt(request);

  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(url);
    let settled = false;
    let responseText = '';
    let finalMessageEmitted = false;
    let natRunCompleted = false;
    let connectionFailed = false;
    let handshakeOpened = false;

    const cleanup = () => {
      signal.removeEventListener('abort', onAbort);
      ws.removeEventListener('open', onOpen);
      ws.removeEventListener('message', onMessage);
      ws.removeEventListener('error', onSocketError);
      ws.removeEventListener('close', onClose);
    };

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };

    const emitFinalAssistantMessage = () => {
      const text = responseText.trim();
      if (!text || finalMessageEmitted) return;
      finalMessageEmitted = true;
      onEvent('message', { content: text });
    };

    const emitNatRunCompleted = () => {
      if (natRunCompleted) return;
      natRunCompleted = true;
      onEvent('step', { step: 'ready', progress: 1 });
      onEvent('done', { provider: 'nemo-agent-toolkit' });
    };

    const closeSocket = () => {
      if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'done');
      }
    };

    const onAbort = () => {
      closeSocket();
      settle(resolve);
    };

    const onOpen = () => {
      handshakeOpened = true;
      onEvent('session', {
        provider: 'nemo-agent-toolkit',
        topic: request.topic,
      });
      ws.send(buildNatWebSocketUserMessage(prompt, messageId, conversationId));
    };

    const onMessage = (event: MessageEvent<string>) => {
      let payload: NatSocketMessage;
      try {
        payload = JSON.parse(String(event.data)) as NatSocketMessage;
      } catch {
        onEvent('warn', {
          message: 'Received a non-JSON NAT WebSocket message and ignored it.',
        });
        return;
      }

      const type = String(payload.type || '');

      if (type === 'system_intermediate_message') {
        const progressEvent = parseNatIntermediateProgress(payload.content);
        if (progressEvent) {
          onEvent('nat.progress', progressEvent);

          if (progressEvent.kind === 'workflow' && progressEvent.sessionId) {
            onEvent('session', {
              sessionId: progressEvent.sessionId,
              provider: 'nemo-agent-toolkit',
              topic: progressEvent.topic || request.topic,
            });
          }

          if (progressEvent.kind === 'workflow' && progressEvent.status === 'completed') {
            emitNatRunCompleted();
          }

          const step = mapNatProgressToPipelineStep(progressEvent);
          if (step) {
            const eventPayload: Record<string, unknown> = { step };
            if (progressEvent.progress !== undefined) {
              eventPayload.progress = progressEvent.progress;
            }
            onEvent('step', eventPayload);
          }
        }
        return;
      }

      if (type === 'system_response_message') {
        const text = extractNatText(payload.content);
        responseText = mergeNatResponseText(responseText, text, payload.status);
        if (payload.status === 'complete' || payload.status === 'completed') {
          emitFinalAssistantMessage();
          emitNatRunCompleted();
          closeSocket();
        }
        return;
      }

      if (type === 'error_message') {
        const content = payload.content as Record<string, unknown> | undefined;
        const message =
          (typeof content?.message === 'string' && content.message) ||
          payload.error?.message ||
          'NAT WebSocket request failed.';

        onEvent('error', {
          message,
          code:
            (typeof content?.code === 'string' && content.code) ||
            payload.error?.code ||
            'nat_websocket_error',
          details:
            (typeof content?.details === 'string' && content.details) ||
            payload.error?.details ||
            '',
        });
        closeSocket();
        return;
      }

      if (type === 'system_interaction_message') {
        onEvent('error', {
          message:
            'NAT requested interactive user input over WebSocket, but Eye Data has not implemented response handling for NAT interaction prompts yet.',
          code: 'nat_interaction_not_supported',
        });
        closeSocket();
        return;
      }

      if (type === 'observability_trace_message') {
        return;
      }
    };

    const onSocketError = () => {
      if (signal.aborted) return;
      if (!handshakeOpened) connectionFailed = true;
    };

    const onClose = () => {
      if (signal.aborted) {
        settle(resolve);
        return;
      }

      if (connectionFailed) {
        settle(() =>
          reject(
            new Error(
              'NAT WebSocket connection failed. Verify NEXT_PUBLIC_NAT_BASE_URL or NEXT_PUBLIC_NAT_WS_URL and confirm the NAT server is exposing its websocket endpoint.',
            ),
          ),
        );
        return;
      }

      emitFinalAssistantMessage();
      settle(resolve);
    };

    signal.addEventListener('abort', onAbort, { once: true });
    ws.addEventListener('open', onOpen);
    ws.addEventListener('message', onMessage);
    ws.addEventListener('error', onSocketError);
    ws.addEventListener('close', onClose);
  });
}

export function getConfiguredPipelineTransport(): PipelineTransportKind {
  const raw = String(process.env.NEXT_PUBLIC_PIPELINE_TRANSPORT || '')
    .trim()
    .toLowerCase();

  if (raw === 'nat_websocket' || raw === 'nat-websocket' || raw === 'websocket' || raw === 'ws') {
    return 'nat_websocket';
  }

  return 'sse';
}

export async function streamPipelineRun(args: StreamPipelineRunArgs) {
  const transport = getConfiguredPipelineTransport();

  if (transport === 'nat_websocket') {
    await streamPipelineRunViaNatWebSocket(args);
    return;
  }

  await streamPipelineRunViaSse(args);
}
