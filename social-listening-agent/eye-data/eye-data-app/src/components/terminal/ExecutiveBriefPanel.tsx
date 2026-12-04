import {
  Activity,
  BookOpen,
  ExternalLink,
  Globe,
  Info,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Panel } from '@/components/ui/Panel';

import type {
  ExecutiveBrief,
  IconKey,
  SentimentLabel,
  SocialCard,
} from './terminal-types';
import { SENTIMENT_ORDER } from './terminal-types';
import { shortenText, socialPlatformDisplay, formatTime } from './terminal-utils';
import { formatIconKeyLabel, iconKeyDescription, iconKeyGlyph, sentimentVisual } from './terminal-icon-helpers';
import { EmptyCard } from './terminal-sub-components';
import type { BriefSentimentEntry } from './useCardFiltering';

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export interface ExecutiveBriefPanelProps {
  brief: ExecutiveBrief | null | undefined;
  briefSentimentExplorer: { total: number; bySentiment: Record<SentimentLabel, BriefSentimentEntry> };
  briefSentimentFocus: SentimentLabel;
  setBriefSentimentFocus: (v: SentimentLabel) => void;
  briefSentimentDetails: BriefSentimentEntry;
  briefReasonFocus: BriefSentimentEntry['reasons'][number] | null;
  hasBriefDrilldown: boolean;
  briefPrimaryTheme: BriefSentimentEntry['reasons'][number] | null;
  briefFocusPosts: SocialCard[];
  briefFocusHighlights: string[];
  briefSuggestedActions: string[];
  briefReadout: string;
  briefPlatformMix: Array<[SocialCard['platform'], number]>;
  cardPlatformFilter: 'all' | 'reddit' | 'x' | 'linkedin' | 'other';
  setCardPlatformFilter: (v: 'all' | 'reddit' | 'x' | 'linkedin' | 'other') => void;
  cardTagFilter: IconKey | 'all';
  setCardTagFilter: (v: IconKey | 'all') => void;
  setCardSentimentFilter: (v: 'all' | SentimentLabel) => void;
  setCardFeedView: (v: 'analyzed' | 'all_posts') => void;
  setAllPostsSearchText: (v: string) => void;
  setAllPostsSourceFilter: (v: string) => void;
  setAllPostsKeywordFilter: (v: string) => void;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function ExecutiveBriefPanel(props: ExecutiveBriefPanelProps) {
  const {
    brief,
    briefSentimentExplorer,
    briefSentimentFocus,
    setBriefSentimentFocus,
    briefSentimentDetails,
    briefReasonFocus,
    hasBriefDrilldown,
    briefPrimaryTheme,
    briefFocusPosts,
    briefFocusHighlights,
    briefSuggestedActions,
    briefReadout,
    briefPlatformMix,
    cardPlatformFilter,
    setCardPlatformFilter,
    cardTagFilter,
    setCardTagFilter,
    setCardSentimentFilter,
    setCardFeedView,
    setAllPostsSearchText,
    setAllPostsSourceFilter,
    setAllPostsKeywordFilter,
  } = props;

  const briefSentimentTheme = sentimentVisual(briefSentimentFocus);

  return (
    <Panel
      className="order-1"
      title="Executive Brief"
      hint="Sentiment distribution, highlights, recommended actions, and confidence"
      icon={<Sparkles className="h-4 w-4" />}
    >
      {!brief ? (
        <div className="grid gap-3 md:grid-cols-2">
          <EmptyCard label="Sentiment distribution" />
          <EmptyCard label="Sentiment drilldown" />
          <EmptyCard label="Recommended actions" />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-3">
            <div className="grid gap-2 md:grid-cols-4">
              {SENTIMENT_ORDER.map((sentiment) => {
                const sentTheme = sentimentVisual(sentiment);
                const share = Number(
                  brief?.sentimentDistribution?.[sentiment] || briefSentimentExplorer.bySentiment[sentiment].percent || 0,
                );
                const count = briefSentimentExplorer.bySentiment[sentiment].count;
                return (
                  <motion.button
                    key={sentiment}
                    type="button"
                    layout
                    className={cn(
                      'rounded-2xl border bg-[var(--panel-2)] px-3 py-2 text-left transition',
                      briefSentimentFocus === sentiment
                        ? sentTheme.active
                        : sentTheme.idle,
                    )}
                    onClick={() => setBriefSentimentFocus(sentiment)}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  >
                    <div
                      className={cn(
                        'text-[11px] uppercase tracking-[0.12em]',
                        briefSentimentFocus === sentiment ? sentTheme.heading : 'text-white/48',
                      )}
                    >
                      {sentiment}
                    </div>
                    <div className="mt-1 text-lg font-semibold text-white/88">{share.toFixed(1)}%</div>
                    <div className="text-[11px] text-white/56">posts {count}</div>
                  </motion.button>
                );
              })}
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${briefSentimentFocus}:${briefPrimaryTheme?.tag || 'none'}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className={cn('rounded-2xl border px-3 py-3', briefSentimentTheme.panel)}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-3xl">
                    <div className={cn('text-sm font-semibold', briefSentimentTheme.heading)}>
                      {briefSentimentFocus.toUpperCase()} signal
                    </div>
                    <div className="mt-1 text-sm leading-6 text-white/76">{briefReadout}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/70 transition hover:bg-white/[0.07] hover:text-white/88"
                      onClick={() => {
                        setCardSentimentFilter(briefSentimentFocus);
                        setCardFeedView('all_posts');
                        setAllPostsSearchText('');
                      }}
                    >
                      Filter cards to {briefSentimentFocus}
                    </button>
                    {hasBriefDrilldown ? (
                      <button
                        type="button"
                        className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/70 transition hover:bg-white/[0.07] hover:text-white/88"
                        onClick={() => {
                          setCardTagFilter('all');
                          setAllPostsSearchText('');
                        }}
                      >
                        Clear drilldown
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 xl:grid-cols-[260px_minmax(0,1.55fr)]">
                  <motion.aside
                    layout
                    className="space-y-3"
                    transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                  >
                    <div className="rounded-[22px] border border-white/10 bg-black/20 px-3 py-3">
                      <div className="grid gap-2">
                        <div className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-white/42">Sample</div>
                          <div className="mt-1 text-base font-semibold text-white/88">{briefSentimentDetails.count} posts</div>
                          <div className="text-[11px] text-white/54">{briefSentimentDetails.percent.toFixed(1)}% of visible coverage</div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-white/42">Top channel</div>
                          <div className="mt-1 text-base font-semibold text-white/88">
                            {briefSentimentDetails.topPlatform ? socialPlatformDisplay(briefSentimentDetails.topPlatform) : 'No clear leader'}
                          </div>
                          <div className="text-[11px] text-white/54">
                            {briefSentimentDetails.topPlatform
                              ? `${briefSentimentDetails.platformCounts[briefSentimentDetails.topPlatform]} posts`
                              : 'Not enough posts yet'}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-white/42">Lead theme</div>
                          <div className="mt-1 flex items-center gap-2 text-base font-semibold text-white/88">
                            {briefPrimaryTheme ? (
                              <>
                                <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded-full border transition duration-300', briefSentimentTheme.badge)}>
                                  {iconKeyGlyph(briefPrimaryTheme.tag)}
                                </span>
                                <span>{briefPrimaryTheme.label}</span>
                              </>
                            ) : (
                              <span>No clear theme yet</span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-white/54">
                            {briefPrimaryTheme ? briefPrimaryTheme.description : 'Waiting for stronger clustering.'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[22px] border border-white/10 bg-black/20 px-3 py-3">
                      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/45">
                        <Search className="h-3.5 w-3.5" />
                        Themes
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {briefSentimentDetails.reasons.length ? (
                          briefSentimentDetails.reasons.slice(0, 5).map((reason) => {
                            const active = cardTagFilter === reason.tag;
                            return (
                              <motion.button
                                key={`brief_reason_${briefSentimentFocus}_${reason.tag}`}
                                type="button"
                                layout
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition',
                                  active
                                    ? briefSentimentTheme.badge
                                    : 'border-white/10 bg-white/[0.04] text-white/72 hover:bg-white/[0.07]',
                                )}
                                title={reason.description}
                                onClick={() => {
                                  const next = cardTagFilter === reason.tag ? 'all' : reason.tag;
                                  setCardFeedView('all_posts');
                                  setCardSentimentFilter(briefSentimentFocus);
                                  setAllPostsSearchText('');
                                  setCardTagFilter(next);
                                }}
                                whileHover={{ y: -1.5 }}
                                whileTap={{ scale: 0.985 }}
                                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                              >
                                {iconKeyGlyph(reason.tag)}
                                <span>{reason.label}</span>
                                <span className="mono text-[10px] opacity-75">{reason.count}</span>
                              </motion.button>
                            );
                          })
                        ) : (
                          <span className="text-xs text-white/55">No strong theme clusters yet.</span>
                        )}
                      </div>
                      {briefPlatformMix.length ? (
                        <div className="mt-3 border-t border-white/8 pt-3">
                          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/45">
                            <Globe className="h-3.5 w-3.5" />
                            Channel mix
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {briefPlatformMix.map(([platform, count]) => {
                              const active = cardPlatformFilter === platform;
                              return (
                              <button
                                key={`brief_platform_${briefSentimentFocus}_${platform}`}
                                type="button"
                                onClick={() => setCardPlatformFilter(active ? 'all' : (platform as typeof cardPlatformFilter))}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                  active
                                    ? 'border-white/30 bg-white/15 text-white'
                                    : 'border-white/10 bg-white/[0.04] text-white/72 hover:border-white/20 hover:bg-white/[0.08]'
                                }`}
                              >
                                <span>{socialPlatformDisplay(platform)}</span>
                                <span className="mono text-[10px] text-white/52">{count}</span>
                              </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </motion.aside>

                  <div className="space-y-3">
                    <motion.div
                      layout
                      className="rounded-[22px] border border-white/10 bg-black/20 px-3 py-3"
                      transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/45">
                          <Activity className="h-3.5 w-3.5" />
                          Representative evidence
                        </div>
                        <div className="text-[11px] text-white/46">
                          {briefFocusPosts.length} of {briefSentimentDetails.count} posts
                          {cardPlatformFilter !== 'all' ? ` · ${socialPlatformDisplay(cardPlatformFilter)}` : ''}
                          {briefReasonFocus ? ` · ${briefReasonFocus.label}` : ''}
                          {' '}· scroll for more
                        </div>
                      </div>
                      <div className="mt-3 max-h-[34rem] overflow-y-auto pr-1">
                        <div className="grid gap-3 lg:grid-cols-2">
                        {briefFocusPosts.length ? (
                          briefFocusPosts.map((card) => {
                            const primaryKeyword = card.queryKeyword || card.queryKeywords?.[0] || '';
                            return (
                              <motion.article
                                key={`brief_post_${briefSentimentFocus}_${card.postId}`}
                                layout
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                whileHover={{ y: -4, scale: 1.01 }}
                                className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 transition duration-300 hover:border-white/18 hover:bg-white/[0.06] hover:shadow-[0_18px_40px_rgba(0,0,0,0.18)]"
                              >
                                {primaryKeyword ? (
                                  <div className="mb-2">
                                    <span className="inline-flex items-center rounded-full border border-[rgba(0,102,255,0.34)] bg-[rgba(0,102,255,0.12)] px-2 py-0.5 text-[10px] text-[rgba(182,220,255,0.95)]">
                                      from keyword: {shortenText(primaryKeyword, 44)}
                                    </span>
                                  </div>
                                ) : null}
                              <div className="flex flex-wrap items-center gap-2 text-[10px] text-white/52">
                                <span className="mono">{socialPlatformDisplay(card.platform)}</span>
                                <span className="mono">{formatTime(card.timestamp)}</span>
                                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-white/64">
                                  {iconKeyGlyph(card.iconKey)}
                                  {formatIconKeyLabel(card.iconKey)}
                                </span>
                              </div>
                              <div className="mt-2 text-[1.02rem] font-medium leading-7 text-white/88">
                                {shortenText(card.keyTakeaway || card.excerpt, 165)}
                              </div>
                              <div className="mt-1.5 text-xs leading-6 text-white/58">
                                {shortenText(card.excerpt, 220)}
                              </div>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-white/70 transition hover:bg-white/[0.07]"
                                  onClick={() => {
                                    setCardFeedView('all_posts');
                                    setCardSentimentFilter(briefSentimentFocus);
                                    setCardTagFilter(briefReasonFocus?.tag || 'all');
                                    setAllPostsSourceFilter('all');
                                    setAllPostsKeywordFilter(primaryKeyword || 'all');
                                    setAllPostsSearchText(card.url);
                                  }}
                                >
                                  Focus in explorer
                                </button>
                                <a
                                  href={card.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-[rgba(153,197,255,0.92)] underline underline-offset-4"
                                >
                                  Open source
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                              </motion.article>
                            );
                          })
                        ) : (
                          <span className="text-xs text-white/55">No evidence posts matched this sentiment yet.</span>
                        )}
                        </div>
                      </div>
                    </motion.div>

                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_340px]">
                      <motion.div
                        layout
                        className="rounded-[22px] border border-white/10 bg-black/20 px-3 py-3"
                        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                      >
                        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/45">
                          <BookOpen className="h-3.5 w-3.5" />
                          What users are saying
                        </div>
                        <div className="mt-3 grid gap-2">
                          {briefFocusHighlights.length ? (
                            briefFocusHighlights.map((item, idx) => (
                            <motion.div
                              key={`brief_highlight_${briefSentimentFocus}_${idx}`}
                              layout
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                              whileHover={{ y: -2 }}
                              className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm leading-6 text-white/78 transition duration-300 hover:border-white/16 hover:bg-white/[0.05]"
                            >
                                <span className="mono mr-2 text-[10px] text-white/42">{idx + 1}</span>
                                {shortenText(item, 180)}
                              </motion.div>
                            ))
                          ) : (
                            <span className="text-xs text-white/55">No repeated statements yet.</span>
                          )}
                        </div>
                      </motion.div>

                      <motion.div
                        layout
                        className="rounded-[22px] border border-white/10 bg-black/20 px-3 py-3"
                        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                      >
                        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-white/45">
                          <Send className="h-3.5 w-3.5" />
                          Suggested response
                        </div>
                        <div className="mt-3 space-y-2">
                          {briefSuggestedActions.map((action, idx) => (
                            <motion.div
                              key={`brief_action_${briefSentimentFocus}_${idx}`}
                              layout
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                              whileHover={{ y: -2 }}
                              className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm leading-6 text-white/76 transition duration-300 hover:border-white/16 hover:bg-white/[0.05]"
                            >
                              <span className="mono mr-2 text-[10px] text-white/42">{idx + 1}</span>
                              {shortenText(action, 180)}
                            </motion.div>
                          ))}
                        </div>
                      </motion.div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="grid gap-2 md:grid-cols-[auto_auto_1fr]">
            <Badge className="mono">coverage {brief.coverage?.totalCollected || 0}</Badge>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-xs text-white/64">
              <div className="text-[11px] uppercase tracking-[0.12em] text-white/45">Platform mix</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {Object.entries(brief.coverage?.byPlatform || {})
                  .filter(([, count]) => Number(count) > 0)
                  .map(([platform, count]) => (
                    <Badge key={`cov_${platform}`} className="mono">
                      {platform} {Number(count)}
                    </Badge>
                  ))}
                {!Object.entries(brief.coverage?.byPlatform || {}).some(([, count]) => Number(count) > 0) ? (
                  <span className="text-white/45">No per-platform split yet.</span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/58">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
              <Info className="h-3.5 w-3.5 text-[rgba(170,209,255,0.95)]" />
              <span>{brief.confidenceNote}</span>
            </span>
            {brief.whatChanged24h ? (
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[rgba(170,209,255,0.95)]">
                24h change: {brief.whatChanged24h}
              </span>
            ) : null}
          </div>
        </div>
      )}
    </Panel>
  );
}
