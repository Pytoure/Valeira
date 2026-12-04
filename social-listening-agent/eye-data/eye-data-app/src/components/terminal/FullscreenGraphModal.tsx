import { Copy } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EvidenceGraph } from '@/components/terminal/EvidenceGraph';
import { EvidenceFlow } from '@/components/terminal/EvidenceFlow';
import { EvidenceMindMap } from '@/components/terminal/EvidenceMindMap';
import { EvidenceTimeline, type TimelineItem } from '@/components/terminal/EvidenceTimeline';
import { EvidenceViewToggle, type EvidenceView } from '@/components/terminal/EvidenceViewToggle';
import type { GraphEdge, GraphNode } from '@/components/terminal/types';

import type { EvidenceItem } from './terminal-types';
import { formatTime, sanitizeExcerpt, copyToClipboard, toneForTag } from './terminal-utils';
import { isUuid } from './terminal-utils';

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export interface FullscreenGraphModalProps {
  open: boolean;
  onClose: () => void;
  sessionTopic: string | undefined;
  hasWorkspaceGraph: boolean;
  workspaceGraph: { nodes: GraphNode[]; edges: GraphEdge[] };
  evidenceView: EvidenceView;
  setEvidenceView: (v: EvidenceView) => void;
  graphFitSignal: number;
  setGraphFitSignal: (fn: (v: number) => number) => void;
  selectedNodeId: string | null;
  setSelectedNodeId: (v: string | null) => void;
  selectedEdgeId: string | null;
  setSelectedEdgeId: (v: string | null) => void;
  flowFocusNodeId: string | null;
  setFlowFocusNodeId: (v: string | null) => void;
  flowFocusEdgeId: string | null;
  setFlowFocusEdgeId: (v: string | null) => void;
  selectedTag: string | null;
  setSelectedTag: (v: string | null) => void;
  timelineData: TimelineItem[];
  openEvidence: (title: string, evidenceIds: string[], note?: string | null) => void;
  drawerEvidence: EvidenceItem[];
  drawerTitle: string;
  tapeTagsByEvidenceId: Map<string, string[]>;
  sessionId: string | undefined;
  topic: string;
  askWithContext: (q: string, opts?: { focusEvidenceIds?: string[] }) => void;
  copiedKey: string | null;
  setCopiedKey: (v: string | null) => void;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function FullscreenGraphModal(props: FullscreenGraphModalProps) {
  const {
    open,
    onClose,
    sessionTopic,
    hasWorkspaceGraph,
    workspaceGraph,
    evidenceView,
    setEvidenceView,
    graphFitSignal,
    setGraphFitSignal,
    selectedNodeId,
    setSelectedNodeId,
    selectedEdgeId,
    setSelectedEdgeId,
    flowFocusNodeId,
    setFlowFocusNodeId,
    flowFocusEdgeId,
    setFlowFocusEdgeId,
    selectedTag,
    setSelectedTag,
    timelineData,
    openEvidence,
    drawerEvidence,
    drawerTitle,
    tapeTagsByEvidenceId,
    sessionId,
    topic,
    askWithContext,
    copiedKey,
    setCopiedKey,
  } = props;

  const hasSession = sessionTopic !== undefined;

  return (
    <Modal
      open={open}
      title={hasSession ? `Evidence Map: ${sessionTopic}` : 'Evidence Map'}
      hint="Fullscreen map with pinned inspector. Escape closes."
      onClose={onClose}
      actions={
        <>
          {hasSession && (hasWorkspaceGraph || evidenceView === 'timeline') ? (
            <EvidenceViewToggle
              value={evidenceView}
              onChange={(v) => {
                setEvidenceView(v);
                if (v === 'graph') setGraphFitSignal((x) => x + 1);
              }}
            />
          ) : null}
          {evidenceView === 'graph' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setGraphFitSignal((v) => v + 1)}
              className="border-white/12 bg-white/[0.03]"
              disabled={!hasWorkspaceGraph}
            >
              Fit
            </Button>
          ) : null}
        </>
      }
      className="bg-[#050913]/96"
    >
      <div className="grid h-full gap-4 lg:grid-cols-[1fr_420px]">
        <div className="h-full overflow-hidden rounded-3xl border border-white/10 bg-black/25">
          {hasSession && (hasWorkspaceGraph || evidenceView === 'timeline') ? (
            evidenceView === 'timeline' ? (
              <EvidenceTimeline
                items={timelineData}
                selectedTag={selectedTag}
                onSelectTag={setSelectedTag}
                onSelectNode={(id) => {
                  setSelectedNodeId(id);
                  setSelectedEdgeId(null);
                }}
                onOpenEvidence={(title, evidenceIds) => openEvidence(title, evidenceIds)}
                viewportClassName="h-[min(62vh,760px)] lg:h-[calc(100vh-220px)]"
                className="h-full rounded-none border-0 bg-transparent"
              />
            ) : evidenceView === 'graph' ? (
              <EvidenceGraph
                nodes={workspaceGraph.nodes}
                edges={workspaceGraph.edges}
                selected={{ nodeId: selectedNodeId, edgeId: selectedEdgeId }}
                onSelectNode={setSelectedNodeId}
                onSelectEdge={setSelectedEdgeId}
                viewportClassName="h-[min(62vh,760px)] lg:h-[calc(100vh-220px)]"
                fitSignal={graphFitSignal}
                className="h-full rounded-none border-0 bg-transparent"
              />
            ) : evidenceView === 'mind' ? (
              <EvidenceMindMap
                topic={sessionTopic!}
                nodes={workspaceGraph.nodes}
                edges={workspaceGraph.edges}
                selected={{ nodeId: selectedNodeId, edgeId: selectedEdgeId }}
                onSelectNode={setSelectedNodeId}
                onSelectEdge={setSelectedEdgeId}
                viewportClassName="h-[min(62vh,760px)] lg:h-[calc(100vh-220px)]"
                className="h-full rounded-none border-0 bg-transparent"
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
                viewportClassName="h-[min(62vh,760px)] lg:h-[calc(100vh-220px)]"
                className="h-full rounded-none border-0 bg-transparent"
              />
            )
          ) : (
            <div className="grid h-[min(62vh,760px)] place-items-center text-sm text-white/60">
              Run a topic to generate the map.
            </div>
          )}
        </div>

        <div className="h-full overflow-hidden rounded-3xl border border-white/10 bg-[var(--panel)]">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 lg:px-5 lg:py-4">
            <div>
              <div className="text-sm font-semibold text-white/90">Inspector</div>
              <div className="mt-0.5 text-[11px] text-white/45">Click nodes/edges to load evidence here.</div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="border-white/12 bg-white/[0.03]"
              disabled={!sessionId || !isUuid(sessionId) || drawerEvidence.length === 0}
              onClick={() => {
                const ids = drawerEvidence.map((e) => e.id).filter(Boolean);
                void askWithContext(`Explain what this selection implies for ${sessionTopic || topic}. What should I watch next?`, {
                  focusEvidenceIds: ids,
                });
              }}
            >
              Ask AI
            </Button>
          </div>
          <div className="h-[calc(100%-56px)] overflow-auto px-4 py-3 lg:px-5 lg:py-4">
                {drawerEvidence.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
                    Nothing selected yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-white/70">{drawerTitle}</div>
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
                                <Badge key={`${ev.id}_t_fs_${tag}`} tone={toneForTag(tag)} className="mono">
                                  {tag}
                                </Badge>
                              ))}
                              {catalysts.map((c) => (
                                <Badge key={`${ev.id}_c_fs_${c}`} tone="teal" className="mono">
                                  {c}
                                </Badge>
                              ))}
                              {entities.map((c) => (
                                <Badge key={`${ev.id}_e_fs_${c}`} tone="neutral" className="mono text-white/70">
                                  {c}
                                </Badge>
                              ))}
                            </div>
                          );
                        })()}
                        {ev.excerpt ? (
                          <div className="mt-2 text-sm leading-relaxed text-white/72">{sanitizeExcerpt(ev.excerpt)}</div>
                        ) : null}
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
                                <div key={`${ev.id}_b_fs_${idx}`} className="flex gap-2">
                                  <span className="text-white/35">-</span>
                                  <span>{b}</span>
                                </div>
                              ))}
                            </div>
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
                              if (ok) setCopiedKey(`ev.url.fs.${ev.id}`);
                            }}
                          >
                            <Copy className={cn('h-3.5 w-3.5', copiedKey === `ev.url.fs.${ev.id}` ? 'text-white/85' : 'text-white/55')} />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
