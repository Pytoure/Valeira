import { type ReactNode } from 'react';
import { Search, Send, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Panel } from '@/components/ui/Panel';

import type { ChatMessage } from './terminal-types';
import { formatTime, isUuid } from './terminal-utils';
import { CHAT_SUGGESTIONS } from './terminal-constants';
import { ActivityCard, type QueryQueueItem, type ScrapeQueueItem } from './ActivityCard';
import type { PipelineStep, PlanEvent, SearchEvent, PlatformSearchProgress, SocialPlatformKey } from './PipelineTimeline';

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export interface ChatPanelProps {
  chatMode: 'fetch' | 'explain';
  setChatMode: (v: 'fetch' | 'explain') => void;
  setChatPanelOpen: (v: boolean) => void;
  running: boolean;
  session: { id: string; step: PipelineStep; progress: number; topic: string; evidence?: Array<{ source: string; id: string }>; narratives?: unknown[]; clusters?: unknown[] } | null;
  runMeta: { provider: string } | null;
  plan: PlanEvent | null;
  search: SearchEvent | null;
  platformSearchProgress: Partial<Record<SocialPlatformKey, PlatformSearchProgress>>;
  queryQueue: QueryQueueItem[];
  scrapeQueue: ScrapeQueueItem[];
  summariesCount: number;
  workspaceNodesCount: number;
  workspaceEdgesCount: number;
  graphVariant: string | null;
  warnings: string[];
  messages: ChatMessage[];
  chatInput: string;
  setChatInput: (v: string | ((prev: string) => string)) => void;
  showChatSuggestions: boolean;
  runChat: (q: string) => void;
  askWithContext: (q: string, opts?: { focusEvidenceIds?: string[] }) => void;
  mentionState: { active: boolean; query: string; items: string[] };
  renderMessageContent: (content: string) => ReactNode;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function ChatPanel(props: ChatPanelProps) {
  const {
    chatMode,
    setChatMode,
    setChatPanelOpen,
    running,
    session,
    runMeta,
    plan,
    search,
    platformSearchProgress,
    queryQueue,
    scrapeQueue,
    summariesCount,
    workspaceNodesCount,
    workspaceEdgesCount,
    graphVariant,
    warnings,
    messages,
    chatInput,
    setChatInput,
    showChatSuggestions,
    runChat,
    askWithContext,
    mentionState,
    renderMessageContent,
  } = props;

  return (
    <Panel
      title="Chat"
      hint={chatMode === 'fetch' ? 'Fetch mode runs a new session' : 'Explain mode uses saved session context'}
      icon={<Search className="h-4 w-4" />}
      actions={
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] p-1 text-[11px] text-white/60">
            <button
              type="button"
              className={cn(
                'rounded-full px-3 py-1 transition',
                chatMode === 'fetch' ? 'bg-white/10 text-white/80' : 'text-white/55 hover:text-white/75',
              )}
              onClick={() => setChatMode('fetch')}
              disabled={running}
            >
              Fetch
            </button>
            <button
              type="button"
              className={cn(
                'rounded-full px-3 py-1 transition',
                chatMode === 'explain' ? 'bg-white/10 text-white/80' : 'text-white/55 hover:text-white/75',
              )}
              onClick={() => setChatMode('explain')}
              disabled={!session || !isUuid(session.id)}
            >
              Explain
            </button>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setChatPanelOpen(false)} aria-label="Close chat panel">
            <X className="h-4 w-4" />
          </Button>
        </div>
      }
    >
      <div className="flex h-[64vh] min-h-[420px] flex-col xl:h-[calc(100vh-230px)]">
        {session ? (
          <div className="mb-3">
            {running || session.step !== 'ready' || warnings.length > 0 ? (
              <ActivityCard
                step={session.step ?? 'idle'}
                progress={session.progress ?? 0}
                provider={runMeta?.provider ?? 'ai'}
                running={running}
                plan={plan}
                search={search}
                platformSearchProgress={platformSearchProgress}
                queryQueue={queryQueue}
                scrapeQueue={scrapeQueue}
                evidenceSources={(session.evidence ?? []).map((e) => e.source)}
                evidenceCount={session.evidence?.length ?? 0}
                summariesCount={summariesCount}
                nodesCount={workspaceNodesCount}
                edgesCount={workspaceEdgesCount}
                clustersCount={(session.narratives as unknown[] | undefined)?.length || (session.clusters as unknown[] | undefined)?.length || 0}
                warningsCount={warnings.length}
                graphVariant={graphVariant}
              />
            ) : null}
          </div>
        ) : null}

        <div className="flex-1 overflow-auto pr-1">
          <div className="space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  'rounded-2xl border border-white/10 px-3 py-2 text-sm leading-relaxed',
                  m.role === 'user' ? 'bg-white/[0.05] text-white/82' : 'bg-black/25 text-white/72',
                )}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] text-white/45">
                  <span className="uppercase tracking-[0.22em]">{m.role}</span>
                  <span className="mono">{formatTime(m.createdAt)}</span>
                </div>
                {renderMessageContent(m.content)}
              </div>
            ))}
          </div>
        </div>

        {showChatSuggestions ? (
          <div className="mt-3">
            <div className="text-[11px] font-semibold tracking-[0.2em] text-white/45">QUICK PROMPTS</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {CHAT_SUGGESTIONS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white/80"
                  onClick={() => runChat(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <form
          className="mt-3 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (chatMode === 'explain' && session && isUuid(session.id)) {
              void askWithContext(chatInput);
            } else {
              runChat(chatInput);
            }
          }}
        >
          <Input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Use @ for node/evidence/tag references"
            className="flex-1 border-white/10 bg-white/[0.02]"
          />
          <Button
            type="submit"
            variant="outline"
            className="border-white/12 bg-[rgba(255,82,28,0.10)] hover:bg-[rgba(255,82,28,0.15)]"
            disabled={!chatInput.trim()}
            aria-label="Send"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>

        {mentionState.active && mentionState.items.length ? (
          <div className="mt-2 rounded-2xl border border-white/10 bg-black/20 p-2">
            <div className="mb-1 text-[10px] font-semibold tracking-[0.14em] text-white/45">REFERENCES</div>
            <div className="flex flex-wrap gap-2">
              {mentionState.items.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/70 transition hover:bg-white/[0.06] hover:text-white/85"
                  onClick={() => setChatInput((prev: string) => prev.replace(/@([a-zA-Z0-9_-]*)$/, `@${item} `))}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
