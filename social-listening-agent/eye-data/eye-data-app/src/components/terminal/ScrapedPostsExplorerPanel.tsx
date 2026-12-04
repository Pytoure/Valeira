import {
  Activity,
  ChevronDown,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Panel } from '@/components/ui/Panel';

import type {
  IconKey,
  KeywordCoverageItem,
  SentimentLabel,
  SocialCard,
} from './terminal-types';
import {
  domainFromUrl,
  shortenText,
  normalizeKeywordLabel,
  socialPlatformDisplay,
  formatTime,
} from './terminal-utils';
import { formatIconKeyLabel, iconKeyDescription } from './terminal-icon-helpers';

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export interface ScrapedPostsExplorerPanelProps {
  planKeywordsCount: number;
  keywordRows: KeywordCoverageItem[];
  sessionCardsCount: number;
  excludedCardsCount: number;
  scrapedExplorerCards: SocialCard[];
  groupedAllPostCards: Array<{ id: string; label: string; cards: SocialCard[] }>;
  collectStats: { collected: number; target: number; deepTarget: number; platformCounts: Record<string, number> } | null;
  hideSelfPosts: boolean;
  setHideSelfPosts: (v: boolean) => void;
  selfPostCount: number;
  running: boolean;
  scrapedExplorerScope: 'included' | 'excluded';
  setScrapedExplorerScope: (v: 'included' | 'excluded') => void;
  scrapedCardsView: 'split' | 'post' | 'ai';
  setScrapedCardsView: (v: 'split' | 'post' | 'ai') => void;
  cardPlatformFilter: 'all' | 'reddit' | 'x' | 'linkedin' | 'other';
  setCardPlatformFilter: (v: 'all' | 'reddit' | 'x' | 'linkedin' | 'other') => void;
  cardSentimentFilter: 'all' | SentimentLabel;
  setCardSentimentFilter: (v: 'all' | SentimentLabel) => void;
  cardNarrativeFilter: string;
  setCardNarrativeFilter: (v: string) => void;
  cardTagFilter: IconKey | 'all';
  setCardTagFilter: (v: IconKey | 'all') => void;
  cardTimeRange: 'all' | '24h' | '7d' | '30d';
  setCardTimeRange: (v: 'all' | '24h' | '7d' | '30d') => void;
  narrativeOptions: Array<{ id: string; title: string }>;
  allPostSourceOptions: string[];
  allPostsSourceFilter: string;
  setAllPostsSourceFilter: (v: string) => void;
  allPostsKeywordOptions: string[];
  allPostsKeywordFilter: string;
  setAllPostsKeywordFilter: (v: string) => void;
  allPostsGroupBy: 'none' | 'keyword' | 'platform' | 'source' | 'day';
  setAllPostsGroupBy: (v: 'none' | 'keyword' | 'platform' | 'source' | 'day') => void;
  allPostsSearchText: string;
  setAllPostsSearchText: (v: string) => void;
  narrativeTitleById: Map<string, string>;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function ScrapedPostsExplorerPanel(props: ScrapedPostsExplorerPanelProps) {
  const {
    planKeywordsCount,
    keywordRows,
    sessionCardsCount,
    excludedCardsCount,
    scrapedExplorerCards,
    groupedAllPostCards,
    collectStats,
    hideSelfPosts,
    setHideSelfPosts,
    selfPostCount,
    running,
    scrapedExplorerScope,
    setScrapedExplorerScope,
    scrapedCardsView,
    setScrapedCardsView,
    cardPlatformFilter,
    setCardPlatformFilter,
    cardSentimentFilter,
    setCardSentimentFilter,
    cardNarrativeFilter,
    setCardNarrativeFilter,
    cardTagFilter,
    setCardTagFilter,
    cardTimeRange,
    setCardTimeRange,
    narrativeOptions,
    allPostSourceOptions,
    allPostsSourceFilter,
    setAllPostsSourceFilter,
    allPostsKeywordOptions,
    allPostsKeywordFilter,
    setAllPostsKeywordFilter,
    allPostsGroupBy,
    setAllPostsGroupBy,
    allPostsSearchText,
    setAllPostsSearchText,
    narrativeTitleById,
  } = props;

  return (
    <Panel
      className="order-2"
      title="Scraped Posts Explorer"
      hint="Post cards + AI analysis output in one place for relevance and quality review"
      icon={<Activity className="h-4 w-4" />}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <Badge className="mono">keywords {planKeywordsCount || keywordRows.length}</Badge>
          <Badge className="mono">included {sessionCardsCount}</Badge>
          <Badge className="mono">excluded {excludedCardsCount}</Badge>
          <Badge className="mono">visible {scrapedExplorerCards.length}</Badge>
          <Badge className="mono">groups {groupedAllPostCards.length}</Badge>
          {collectStats ? <Badge className="mono">target {collectStats.target}</Badge> : null}
          {hideSelfPosts ? <Badge className="mono">self hidden {selfPostCount}</Badge> : null}
        </div>

        <div className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] p-1 text-[11px] text-white/60">
          <button
            type="button"
            className={cn(
              'rounded-full px-3 py-1 transition',
              scrapedExplorerScope === 'included'
                ? 'bg-white/10 text-white/85'
                : 'text-white/55 hover:text-white/75',
            )}
            onClick={() => setScrapedExplorerScope('included')}
          >
            Included
          </button>
          <button
            type="button"
            className={cn(
              'rounded-full px-3 py-1 transition',
              scrapedExplorerScope === 'excluded'
                ? 'bg-[rgba(255,120,120,0.16)] text-[rgba(255,190,190,0.95)]'
                : 'text-white/55 hover:text-white/75',
            )}
            onClick={() => setScrapedExplorerScope('excluded')}
          >
            Excluded
          </button>
        </div>

        <div className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] p-1 text-[11px] text-white/60">
          <button
            type="button"
            className={cn(
              'rounded-full px-3 py-1 transition',
              scrapedCardsView === 'split' ? 'bg-white/10 text-white/85' : 'text-white/55 hover:text-white/75',
            )}
            onClick={() => setScrapedCardsView('split')}
          >
            Split (Post + AI)
          </button>
          <button
            type="button"
            className={cn(
              'rounded-full px-3 py-1 transition',
              scrapedCardsView === 'post' ? 'bg-white/10 text-white/85' : 'text-white/55 hover:text-white/75',
            )}
            onClick={() => setScrapedCardsView('post')}
          >
            Post only
          </button>
          <button
            type="button"
            className={cn(
              'rounded-full px-3 py-1 transition',
              scrapedCardsView === 'ai' ? 'bg-white/10 text-white/85' : 'text-white/55 hover:text-white/75',
            )}
            onClick={() => setScrapedCardsView('ai')}
          >
            AI only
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
          <select
            className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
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
            className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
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
          <select
            className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1 text-white/75"
            value={allPostsGroupBy}
            onChange={(e) => setAllPostsGroupBy(e.target.value as typeof allPostsGroupBy)}
          >
            <option value="keyword">Group: keyword</option>
            <option value="platform">Group: platform</option>
            <option value="source">Group: source</option>
            <option value="day">Group: day</option>
            <option value="none">Group: none</option>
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
          <Input
            value={allPostsSearchText}
            onChange={(e) => setAllPostsSearchText(e.target.value)}
            placeholder="Search posts..."
            className="h-[30px] min-w-[240px] max-w-[360px] border-white/10 bg-white/[0.03] text-xs"
          />
          {(allPostsSearchText || allPostsSourceFilter !== 'all' || allPostsKeywordFilter !== 'all') ? (
            <button
              type="button"
              className="inline-flex h-[30px] items-center rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-[11px] text-white/65 transition hover:text-white/85"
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

        {!scrapedExplorerCards.length ? (
          <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-3 text-sm text-white/60">
            {running
              ? 'Collecting posts...'
              : scrapedExplorerScope === 'excluded'
                ? 'No AI-excluded posts match the current filters.'
                : 'No scraped posts match the current filters.'}
          </div>
        ) : (
          <div className="max-h-[620px] overflow-auto pr-1">
            <div className="space-y-2">
              {groupedAllPostCards.map((group, groupIdx) => (
                <details
                  key={`all_posts_group_${group.id}`}
                  open={groupIdx < 3}
                  className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2"
                >
                  <summary className="cursor-pointer list-none rounded-xl px-1 py-1 transition hover:bg-white/[0.04]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-white/84">{group.label}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Badge className="mono">posts {group.cards.length}</Badge>
                        {allPostsGroupBy !== 'platform' ? (
                          <Badge className="mono">
                            platforms {new Set(group.cards.map((card) => card.platform)).size}
                          </Badge>
                        ) : null}
                        <span className="inline-flex items-center gap-1 rounded-full border border-[rgba(0,102,255,0.35)] bg-[rgba(0,102,255,0.14)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[rgba(170,209,255,0.95)]">
                          <ChevronDown className="h-3 w-3" />
                          View posts
                        </span>
                      </div>
                    </div>
                  </summary>
                  <div className="mt-2 space-y-2">
                    {group.cards.map((card) => {
                      const sentimentPct = Math.max(0, Math.min(100, Math.round((card.sentimentConfidence || 0) * 100)));
                      const evidencePct = Math.max(0, Math.min(100, Math.round((card.evidenceQuality || 0) * 100)));
                      const narrativeLabels = (card.narrativeIds || [])
                        .map((id) => narrativeTitleById.get(id))
                        .filter((label): label is string => Boolean(label))
                        .slice(0, 3);
                      return (
                        <article
                          key={card.postId}
                          className="rounded-xl border border-white/10 bg-black/20 px-2.5 py-2 transition hover:bg-white/[0.06]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge className="mono">{card.platform}</Badge>
                              <Badge className="mono">{card.cardType}</Badge>
                              <Badge className="mono">{card.sentimentLabel}</Badge>
                              <Badge className="mono">{domainFromUrl(card.url)}</Badge>
                              {card.queryKeyword ? (
                                <Badge tone="blue" className="mono">
                                  kw: {shortenText(card.queryKeyword, 24)}
                                </Badge>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-white/45 mono">{formatTime(card.timestamp)}</div>
                          </div>

                          <div className={cn('mt-2 grid gap-2', scrapedCardsView === 'split' ? 'md:grid-cols-2' : '')}>
                            {scrapedCardsView !== 'ai' ? (
                              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50">
                                  Post Content
                                </div>
                                <div className="mt-1 text-sm font-semibold text-white/86">
                                  {shortenText(card.excerpt, 170)}
                                </div>
                                <div className="mt-1 text-xs text-white/60">author: {card.author || 'unknown'}</div>
                                {card.queryKeywords?.length ? (
                                  <div className="mt-1 text-[11px] text-white/52 mono">
                                    matched keywords: {card.queryKeywords.slice(0, 5).join(' · ')}
                                  </div>
                                ) : null}
                                <a
                                  href={card.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1 block text-[11px] text-[rgba(153,197,255,0.9)] underline underline-offset-4"
                                >
                                  {shortenText(card.url, 120)}
                                </a>
                              </div>
                            ) : null}

                            {scrapedCardsView !== 'post' ? (
                              <div className="rounded-xl border border-[rgba(0,102,255,0.3)] bg-[rgba(0,102,255,0.08)] px-2.5 py-2">
                                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[rgba(170,209,255,0.92)]">
                                  AI Analysis Output
                                </div>
                                <div className="mt-1 text-sm font-semibold text-white/88">{card.keyTakeaway || 'No takeaway.'}</div>
                                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <Badge className="mono">
                                    sentiment {card.sentimentLabel} {sentimentPct}%
                                  </Badge>
                                  <Badge className="mono">evidence {evidencePct}%</Badge>
                                  <Badge className="mono">{formatIconKeyLabel(card.iconKey)}</Badge>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                                  {Array.from(new Set(card.riskTags)).slice(0, 3).map((tag) => (
                                    <Badge key={`${card.postId}_risk_ai_${tag}`} tone="orange" className="mono">
                                      risk: {formatIconKeyLabel(tag)}
                                    </Badge>
                                  ))}
                                  {Array.from(new Set(card.opportunityTags)).slice(0, 3).map((tag) => (
                                    <Badge key={`${card.postId}_opp_ai_${tag}`} tone="teal" className="mono">
                                      opp: {formatIconKeyLabel(tag)}
                                    </Badge>
                                  ))}
                                  {!card.riskTags.length && !card.opportunityTags.length ? (
                                    <Badge className="mono">no risk/opportunity tags</Badge>
                                  ) : null}
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] text-white/58">categories:</span>
                                  {narrativeLabels.length ? (
                                    narrativeLabels.map((label, idx) => (
                                      <Badge key={`${card.postId}_narrative_${idx}`} className="mono">
                                        {shortenText(label, 30)}
                                      </Badge>
                                    ))
                                  ) : (
                                    <Badge className="mono">none linked</Badge>
                                  )}
                                </div>
                                <div className="mt-2 text-[11px] text-white/58">{iconKeyDescription(card.iconKey)}</div>
                              </div>
                            ) : null}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </details>
              ))}
            </div>
          </div>
        )}

        {keywordRows.length ? (
          <details className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2">
            <summary className="cursor-pointer list-none rounded-xl px-1 py-1 transition hover:bg-white/[0.04]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white/84">Keyword breakdown</div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <Badge className="mono">keywords {keywordRows.length}</Badge>
                  <Badge className="mono">found {keywordRows.reduce((sum, row) => sum + (row.found || 0), 0)}</Badge>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[rgba(0,102,255,0.35)] bg-[rgba(0,102,255,0.14)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[rgba(170,209,255,0.95)]">
                    <ChevronDown className="h-3 w-3" />
                    View details
                  </span>
                </div>
              </div>
            </summary>
            <div className="mt-2 space-y-1.5">
              {keywordRows.slice(0, 20).map((row) => (
                <div
                  key={`kw_breakdown_${row.query}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-2.5 py-2"
                >
                  <div className="text-xs font-medium text-white/82">{normalizeKeywordLabel(row.query)}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Badge className="mono">found {row.found || 0}</Badge>
                    <Badge className="mono">kept {row.added || 0}</Badge>
                    {typeof row.completedPlatforms === 'number' ? (
                      <Badge className="mono">
                        {row.completedPlatforms}/{row.expectedPlatforms || 3}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </Panel>
  );
}
