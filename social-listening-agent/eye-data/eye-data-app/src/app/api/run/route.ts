import { env, hasNat, natUrl } from '@/lib/env';
import {
  parseNatIntermediateProgress,
  mapNatProgressToPipelineStep,
  mergeNatResponseText,
  type NatSocketStatus,
} from '@/lib/nat-protocol';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RunRequestBody = {
  topic?: string;
  question?: string;
  serpFormat?: string;
  narrativeCount?: number;
};

export async function POST(req: Request) {
  if (!hasNat()) {
    return new Response(
      JSON.stringify({ error: 'NAT backend is not configured (NAT_BASE_URL).' }),
      { status: 503, headers: { 'content-type': 'application/json' } },
    );
  }

  let body: RunRequestBody;
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON body', { status: 400 });
  }

  const topic = String(body.topic || '').trim();
  if (!topic) {
    return new Response('`topic` is required', { status: 400 });
  }

  const upstream = await fetch(natUrl('/v1/chat/completions'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.nat.chatModel || 'eye-data-pipeline',
      messages: [{ role: 'user', content: topic }],
      stream: true,
    }),
    signal: req.signal,
  });

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => '');
    return new Response(
      text || `Upstream NAT error (${upstream.status})`,
      { status: upstream.status || 502 },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: string, data: unknown) => {
        const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };

      let responseText = '';
      let finalMessageEmitted = false;
      let natRunCompleted = false;
      let sessionEmitted = false;

      const emitFinalAssistantMessage = () => {
        const text = responseText.trim();
        if (!text || finalMessageEmitted) return;
        finalMessageEmitted = true;
        emit('message', { content: text });
      };

      const emitNatRunCompleted = () => {
        if (natRunCompleted) return;
        natRunCompleted = true;
        emit('step', { step: 'ready', progress: 1 });
        emit('done', { provider: 'nemo-agent-toolkit' });
      };

      const reader = upstream.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          buffer = buffer.replace(/\r\n/g, '\n');

          // NAT separates events by double newline
          let idx = buffer.indexOf('\n\n');
          while (idx >= 0) {
            const raw = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            await handleNatEvent(raw);
            idx = buffer.indexOf('\n\n');
          }
        }

        // Flush any tail
        if (buffer.trim()) await handleNatEvent(buffer);

        emitFinalAssistantMessage();
        emitNatRunCompleted();
        controller.close();
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          controller.close();
          return;
        }
        emit('error', {
          message: (err as Error)?.message || 'Stream error',
          code: 'nat_proxy_error',
        });
        controller.close();
      }

      async function handleNatEvent(raw: string) {
        const lines = raw.split('\n');
        for (const line of lines) {
          if (line.startsWith('intermediate_data:')) {
            const jsonText = line.slice('intermediate_data:'.length).trim();
            if (!jsonText) continue;
            let parsed: Record<string, unknown>;
            try {
              parsed = JSON.parse(jsonText);
            } catch {
              continue;
            }
            // parseNatIntermediateProgress expects the full envelope (with `name` at
            // top level and `payload` as the markdown-fenced Python repr underneath)
            // — same shape the WebSocket path passes in.
            const progressEvent = parseNatIntermediateProgress(parsed);
            if (!progressEvent) continue;

            emit('nat.progress', progressEvent);

            if (progressEvent.kind === 'workflow' && progressEvent.sessionId && !sessionEmitted) {
              sessionEmitted = true;
              emit('session', {
                sessionId: progressEvent.sessionId,
                provider: 'nemo-agent-toolkit',
                topic: progressEvent.topic || topic,
              });
            }

            if (progressEvent.kind === 'workflow' && progressEvent.status === 'completed') {
              emitNatRunCompleted();
            }

            const step = mapNatProgressToPipelineStep(progressEvent);
            if (step) {
              const stepPayload: Record<string, unknown> = { step };
              if (progressEvent.progress !== undefined) stepPayload.progress = progressEvent.progress;
              emit('step', stepPayload);
            }
          } else if (line.startsWith('data:')) {
            const text = line.slice('data:'.length).trim();
            if (!text) continue;
            if (text === '[DONE]') {
              emitFinalAssistantMessage();
              emitNatRunCompleted();
              continue;
            }
            // OpenAI-compatible chat completion chunk
            try {
              const parsed = JSON.parse(text) as {
                choices?: Array<{
                  delta?: { content?: string };
                  finish_reason?: string | null;
                }>;
              };
              const choice = parsed.choices?.[0];
              const deltaContent = choice?.delta?.content;
              if (typeof deltaContent === 'string' && deltaContent) {
                responseText = mergeNatResponseText(
                  responseText,
                  deltaContent,
                  choice?.finish_reason === 'stop' ? ('complete' as NatSocketStatus) : undefined,
                );
              }
              if (choice?.finish_reason === 'stop') {
                emitFinalAssistantMessage();
              }
            } catch {
              // Ignore non-JSON data lines
            }
          }
        }
      }

      // Emit an initial session event so the UI has something immediately
      if (!sessionEmitted) {
        sessionEmitted = true;
        emit('session', { provider: 'nemo-agent-toolkit', topic });
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store, no-transform',
      connection: 'keep-alive',
    },
  });
}
