import { useMemo } from 'react';

import type {
  IconKey,
  KeywordCoverageItem,
  SentimentLabel,
  Session,
  SocialCard,
} from './terminal-types';
import { SENTIMENT_ORDER } from './terminal-types';
import {
  domainFromUrl,
  platformFromUrl,
  normalizeKeywordLabel,
  isLikelySelfPost,
  topicSlugCandidates,
} from './terminal-utils';
import { formatIconKeyLabel, iconKeyDescription } from './terminal-icon-helpers';
import type { PlanEvent } from './PipelineTimeline';

/* ------------------------------------------------------------------ */
/*  Input types                                                        */
/* ------------------------------------------------------------------ */

export interface CardFilterState {
  cardPlatformFilter: 'all' | 'reddit' | 'x' | 'linkedin' | 'other';
  cardSentimentFilter: 'all' | SentimentLabel;
  cardNarrativeFilter: string;
  cardTagFilter: IconKey | 'all';
  cardDepthFilter: 'all' | 'rich' | 'compact';
  cardTimeRange: 'all' | '24h' | '7d' | '30d';
  hideSelfPosts: boolean;
  allPostsSearchText: string;
  allPostsSourceFilter: string;
  allPostsKeywordFilter: string;
  allPostsGroupBy: 'none' | 'keyword' | 'platform' | 'source' | 'day';
  scrapedExplorerScope: 'included' | 'excluded';
  insightSort: 'quality' | 'recent' | 'confidence';
  keywordReviewKeyword: string;
  keywordReviewPlatform: 'all' | 'reddit' | 'x' | 'linkedin';
  keywordReviewSearch: string;
  briefSentimentFocus: SentimentLabel;
  cardPlatformFilterForBrief: 'all' | 'reddit' | 'x' | 'linkedin' | 'other';
}

export interface CardFilterDeps {
  session: Session | null;
  plan: PlanEvent | null;
  topic: string;
  keywordCoverage: KeywordCoverageItem[];
}

/* ------------------------------------------------------------------ */
/*  Sentiment explorer entry type (re-exported for panels)             */
/* ------------------------------------------------------------------ */

export interface BriefSentimentEntry {
  sentiment: SentimentLabel;
  count: number;
  percent: number;
  reasons: Array<{ tag: IconKey; label: string; count: number; share: number; description: string }>;
  platformCounts: Record<SocialCard['platform'], number>;
  topPlatform: SocialCard['platform'] | null;
  highlights: string[];
  posts: SocialCard[];
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useCardFiltering(filters: CardFilterState, deps: CardFilterDeps) {
  const { session, plan, topic, keywordCoverage } = deps;
  const {
    cardPlatformFilter,
    cardSentimentFilter,
    cardNarrativeFilter,
    cardTagFilter,
    cardDepthFilter,
    cardTimeRange,
    hideSelfPosts,
    allPostsSearchText,
    allPostsSourceFilter,
    allPostsKeywordFilter,
    allPostsGroupBy,
    scrapedExplorerScope,
    insightSort,
    keywordReviewKeyword,
    keywordReviewPlatform,
    keywordReviewSearch,
    briefSentimentFocus,
  } = filters;

  /* ---- planKeywords / keywordRows / selfPostTopicSlugs ------------ */

  const planKeywords = useMemo(() => {
    if (!plan) return [];
    return (plan.keywords?.length ? plan.keywords : plan.queries || []).slice(0, 10);
  }, [plan]);

  const keywordRows = useMemo(() => {
    if (keywordCoverage.length) return keywordCoverage.slice(0, 10);
    return planKeywords.slice(0, 10).map<KeywordCoverageItem>((query) => ({ query, posts: [] }));
  }, [keywordCoverage, planKeywords]);

  const selfPostTopicSlugs = useMemo(() => {
    const source = planKeywords[0] || session?.topic || topic || '';
    return topicSlugCandidates(source);
  }, [planKeywords, session?.topic, topic]);

  const selfPostCount = useMemo(() => {
    const cards = session?.cards || [];
    if (!cards.length || !selfPostTopicSlugs.length) return 0;
    let count = 0;
    for (const card of cards) {
      if (isLikelySelfPost(card.url, selfPostTopicSlugs)) count += 1;
    }
    return count;
  }, [selfPostTopicSlugs, session?.cards]);

  /* ---- filteredCards ---------------------------------------------- */

  const filteredCards = useMemo(() => {
    const cards = session?.cards || [];
    const nowTs = Date.now();
    return cards.filter((card) => {
      if (cardPlatformFilter !== 'all' && card.platform !== cardPlatformFilter) return false;
      if (cardSentimentFilter !== 'all' && card.sentimentLabel !== cardSentimentFilter) return false;
      if (cardDepthFilter !== 'all' && card.cardType !== cardDepthFilter) return false;
      if (cardNarrativeFilter !== 'all' && !(card.narrativeIds || []).includes(cardNarrativeFilter)) return false;
      if (
        cardTagFilter !== 'all' &&
        ![card.iconKey, ...card.riskTags, ...card.opportunityTags].includes(cardTagFilter)
      )
        return false;
      if (cardTimeRange !== 'all') {
        const maxAgeMs =
          cardTimeRange === '24h'
            ? 24 * 60 * 60 * 1000
            : cardTimeRange === '7d'
              ? 7 * 24 * 60 * 60 * 1000
              : 30 * 24 * 60 * 60 * 1000;
        if (nowTs - card.timestamp > maxAgeMs) return false;
      }
      if (hideSelfPosts && isLikelySelfPost(card.url, selfPostTopicSlugs)) return false;
      return true;
    });
  }, [
    cardDepthFilter,
    cardNarrativeFilter,
    cardPlatformFilter,
    cardSentimentFilter,
    cardTagFilter,
    cardTimeRange,
    hideSelfPosts,
    selfPostTopicSlugs,
    session?.cards,
  ]);

  /* ---- briefSentimentExplorer ------------------------------------- */

  const briefSentimentExplorer = useMemo(() => {
    const cards = (session?.cards || []).filter((card) =>
      hideSelfPosts ? !isLikelySelfPost(card.url, selfPostTopicSlugs) : true,
    );
    const total = cards.length;
    const bySentiment = Object.fromEntries(
      SENTIMENT_ORDER.map((sentiment) => {
        const items = cards
          .filter((card) => card.sentimentLabel === sentiment)
          .sort((a, b) => {
            const scoreDiff = (b.evidenceQuality || 0) - (a.evidenceQuality || 0);
            if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
            return b.timestamp - a.timestamp;
          });
        const tagCounts = new Map<IconKey, number>();
        for (const card of items) {
          for (const tag of [card.iconKey, ...card.riskTags, ...card.opportunityTags]) {
            tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
          }
        }
        const reasons = Array.from(tagCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([tag, count]) => ({
            tag,
            label: formatIconKeyLabel(tag),
            count,
            share: items.length ? Number(((count / items.length) * 100).toFixed(1)) : 0,
            description: iconKeyDescription(tag),
          }));
        const platformCounts = {
          reddit: items.filter((card) => card.platform === 'reddit').length,
          x: items.filter((card) => card.platform === 'x').length,
          linkedin: items.filter((card) => card.platform === 'linkedin').length,
          other: items.filter((card) => card.platform === 'other').length,
        };
        const topPlatform = (Object.entries(platformCounts)
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .find(([, count]) => Number(count) > 0)?.[0] || null) as SocialCard['platform'] | null;
        const highlights = Array.from(
          new Map(
            items
              .map<[string, string]>((card) => [
                String(card.keyTakeaway || card.excerpt || '').trim().toLowerCase(),
                String(card.keyTakeaway || card.excerpt || ''),
              ])
              .filter((pair) => pair[0].length > 0),
          ).values(),
        ).slice(0, 4);
        return [
          sentiment,
          {
            sentiment,
            count: items.length,
            percent: total ? Number(((items.length / total) * 100).toFixed(1)) : 0,
            reasons,
            platformCounts,
            topPlatform,
            highlights,
            posts: items,
          },
        ];
      }),
    ) as Record<SentimentLabel, BriefSentimentEntry>;
    return { total, bySentiment };
  }, [hideSelfPosts, selfPostTopicSlugs, session?.cards]);

  /* ---- briefFocusPosts / briefFocusHighlights --------------------- */

  const briefSentimentDetails = briefSentimentExplorer.bySentiment[briefSentimentFocus];
  const briefReasonFocus = cardTagFilter !== 'all' ? briefSentimentDetails.reasons.find((reason) => reason.tag === cardTagFilter) : null;

  const briefFocusPosts = useMemo(() => {
    let posts = briefSentimentDetails.posts || [];
    if (cardPlatformFilter !== 'all') {
      posts = posts.filter((card) => card.platform === cardPlatformFilter);
    }
    if (!briefReasonFocus) return posts;
    const matches = posts.filter((card) =>
      [card.iconKey, ...card.riskTags, ...card.opportunityTags].includes(briefReasonFocus.tag),
    );
    return matches.length ? matches : posts;
  }, [briefReasonFocus, briefSentimentDetails.posts, cardPlatformFilter]);

  const briefFocusHighlights = useMemo(() => {
    const candidates = briefFocusPosts
      .map((card) => String(card.keyTakeaway || card.excerpt || '').trim())
      .filter(Boolean);
    return Array.from(new Map(candidates.map((item) => [item.toLowerCase(), item])).values()).slice(0, 4);
  }, [briefFocusPosts]);

  /* ---- allPostCards ----------------------------------------------- */

  const allPostCards = useMemo(() => {
    const cards = session?.cards || [];
    const nowTs = Date.now();
    const query = allPostsSearchText.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (cardPlatformFilter !== 'all' && card.platform !== cardPlatformFilter) return false;
        if (cardSentimentFilter !== 'all' && card.sentimentLabel !== cardSentimentFilter) return false;
        if (cardNarrativeFilter !== 'all' && !(card.narrativeIds || []).includes(cardNarrativeFilter)) return false;
        if (
          cardTagFilter !== 'all' &&
          ![card.iconKey, ...card.riskTags, ...card.opportunityTags].includes(cardTagFilter)
        )
          return false;
        if (cardTimeRange !== 'all') {
          const maxAgeMs =
            cardTimeRange === '24h'
              ? 24 * 60 * 60 * 1000
              : cardTimeRange === '7d'
                ? 7 * 24 * 60 * 60 * 1000
                : 30 * 24 * 60 * 60 * 1000;
          if (nowTs - card.timestamp > maxAgeMs) return false;
        }
        if (allPostsSourceFilter !== 'all' && domainFromUrl(card.url) !== allPostsSourceFilter) return false;
        if (allPostsKeywordFilter !== 'all') {
          const candidates = [card.queryKeyword || '', ...(card.queryKeywords || [])]
            .map((value) => value.trim().toLowerCase())
            .filter(Boolean);
          if (!candidates.includes(allPostsKeywordFilter.toLowerCase())) return false;
        }
        if (query) {
          const hay = `${card.keyTakeaway || ''} ${card.excerpt || ''} ${card.url || ''} ${
            card.queryKeyword || ''
          } ${(card.queryKeywords || []).join(' ')}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        if (hideSelfPosts && isLikelySelfPost(card.url, selfPostTopicSlugs)) return false;
        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [
    allPostsSearchText,
    allPostsKeywordFilter,
    allPostsSourceFilter,
    cardNarrativeFilter,
    cardPlatformFilter,
    cardSentimentFilter,
    cardTagFilter,
    cardTimeRange,
    hideSelfPosts,
    selfPostTopicSlugs,
    session?.cards,
  ]);

  /* ---- scrapedExplorerSourceCards / scrapedExplorerCards ----------- */

  const scrapedExplorerSourceCards = useMemo(() => {
    return scrapedExplorerScope === 'excluded' ? session?.excludedCards || [] : session?.cards || [];
  }, [scrapedExplorerScope, session?.cards, session?.excludedCards]);

  const scrapedExplorerCards = useMemo(() => {
    const cards = scrapedExplorerSourceCards;
    const nowTs = Date.now();
    const query = allPostsSearchText.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (cardPlatformFilter !== 'all' && card.platform !== cardPlatformFilter) return false;
        if (cardSentimentFilter !== 'all' && card.sentimentLabel !== cardSentimentFilter) return false;
        if (cardNarrativeFilter !== 'all' && !(card.narrativeIds || []).includes(cardNarrativeFilter)) return false;
        if (
          cardTagFilter !== 'all' &&
          ![card.iconKey, ...card.riskTags, ...card.opportunityTags].includes(cardTagFilter)
        )
          return false;
        if (cardTimeRange !== 'all') {
          const maxAgeMs =
            cardTimeRange === '24h'
              ? 24 * 60 * 60 * 1000
              : cardTimeRange === '7d'
                ? 7 * 24 * 60 * 60 * 1000
                : 30 * 24 * 60 * 60 * 1000;
          if (nowTs - card.timestamp > maxAgeMs) return false;
        }
        if (allPostsSourceFilter !== 'all' && domainFromUrl(card.url) !== allPostsSourceFilter) return false;
        if (allPostsKeywordFilter !== 'all') {
          const candidates = [card.queryKeyword || '', ...(card.queryKeywords || [])]
            .map((value) => value.trim().toLowerCase())
            .filter(Boolean);
          if (!candidates.includes(allPostsKeywordFilter.toLowerCase())) return false;
        }
        if (query) {
          const hay = `${card.keyTakeaway || ''} ${card.excerpt || ''} ${card.url || ''} ${
            card.queryKeyword || ''
          } ${(card.queryKeywords || []).join(' ')}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        if (hideSelfPosts && isLikelySelfPost(card.url, selfPostTopicSlugs)) return false;
        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [
    scrapedExplorerSourceCards,
    allPostsSearchText,
    allPostsKeywordFilter,
    allPostsSourceFilter,
    cardNarrativeFilter,
    cardPlatformFilter,
    cardSentimentFilter,
    cardTagFilter,
    cardTimeRange,
    hideSelfPosts,
    selfPostTopicSlugs,
  ]);

  /* ---- allPostSourceOptions / allPostsKeywordOptions --------------- */

  const allPostSourceOptions = useMemo(() => {
    const set = new Set<string>();
    for (const card of scrapedExplorerSourceCards) {
      const d = domainFromUrl(card.url);
      if (d && d !== 'unknown') set.add(d);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b)).slice(0, 40);
  }, [scrapedExplorerSourceCards]);

  const allPostsKeywordOptions = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (raw: string) => {
      const key = normalizeKeywordLabel(raw);
      if (!key) return;
      const dedupe = key.toLowerCase();
      if (seen.has(dedupe)) return;
      seen.add(dedupe);
      out.push(key);
    };
    // Keep exact AI-generated plan order first.
    for (const key of planKeywords) add(key);
    for (const card of [...(session?.cards || []), ...(session?.excludedCards || [])]) {
      const values = [card.queryKeyword || '', ...(card.queryKeywords || [])];
      for (const raw of values) add(raw);
    }
    return out.slice(0, 120);
  }, [planKeywords, session?.cards, session?.excludedCards]);

  /* ---- keywordReviewOptions / keywordReviewCards / keywordReviewSearchRows */

  const keywordReviewOptions = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (raw: string) => {
      const key = normalizeKeywordLabel(raw);
      if (!key) return;
      const dedupe = key.toLowerCase();
      if (seen.has(dedupe)) return;
      seen.add(dedupe);
      out.push(key);
    };
    // Preserve the same order users saw from the AI planner first.
    for (const key of planKeywords) add(key);
    for (const row of keywordRows) {
      add(String(row.query || ''));
    }
    for (const key of allPostsKeywordOptions) {
      add(String(key || ''));
    }
    return out.slice(0, 160);
  }, [allPostsKeywordOptions, keywordRows, planKeywords]);

  const keywordReviewCards = useMemo(() => {
    const cards = session?.cards || [];
    const selected = keywordReviewKeyword.trim().toLowerCase();
    const query = keywordReviewSearch.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (keywordReviewPlatform !== 'all' && card.platform !== keywordReviewPlatform) return false;
        if (selected) {
          const keys = [card.queryKeyword || '', ...(card.queryKeywords || [])]
            .map((value) => value.trim().toLowerCase())
            .filter(Boolean);
          if (!keys.includes(selected)) return false;
        }
        if (query) {
          const hay = `${card.keyTakeaway || ''} ${card.excerpt || ''} ${card.url || ''}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [keywordReviewKeyword, keywordReviewPlatform, keywordReviewSearch, session?.cards]);

  const keywordReviewSearchRows = useMemo(() => {
    const selected = keywordReviewKeyword.trim().toLowerCase();
    const query = keywordReviewSearch.trim().toLowerCase();
    const rows =
      selected
        ? keywordRows.filter((row) => String(row.query || '').trim().toLowerCase() === selected)
        : keywordRows;

    const out = rows.flatMap((row) =>
      (row.posts || []).map((post) => ({
        keyword: row.query,
        title: String(post.title || post.url || ''),
        url: String(post.url || ''),
        snippet: typeof post.snippet === 'string' ? post.snippet : '',
        platform: typeof post.platform === 'string' ? post.platform : '',
        domain: typeof post.domain === 'string' ? post.domain : domainFromUrl(String(post.url || '')),
      })),
    );

    return out.filter((post) => {
      if (!post.url) return false;
      if (keywordReviewPlatform !== 'all') {
        const p = post.platform?.toLowerCase() || platformFromUrl(post.url);
        if (p !== keywordReviewPlatform) return false;
      }
      if (query) {
        const hay = `${post.title} ${post.snippet} ${post.url}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [keywordReviewKeyword, keywordReviewPlatform, keywordReviewSearch, keywordRows]);

  /* ---- groupedAllPostCards ---------------------------------------- */

  const groupedAllPostCards = useMemo(() => {
    const groups = new Map<string, { id: string; label: string; cards: SocialCard[] }>();
    const dayLabel = (ts: number) =>
      new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    for (const card of scrapedExplorerCards) {
      let id = 'all';
      let label = 'All posts';
      if (allPostsGroupBy === 'keyword') {
        id = (card.queryKeyword || card.queryKeywords?.[0] || 'unattributed').trim().toLowerCase();
        label = card.queryKeyword || card.queryKeywords?.[0] || 'Unattributed keyword';
      } else if (allPostsGroupBy === 'platform') {
        id = card.platform;
        label = card.platform;
      } else if (allPostsGroupBy === 'source') {
        id = domainFromUrl(card.url);
        label = id;
      } else if (allPostsGroupBy === 'day') {
        const d = new Date(card.timestamp);
        id = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        label = dayLabel(card.timestamp);
      }

      if (!groups.has(id)) groups.set(id, { id, label, cards: [] });
      groups.get(id)!.cards.push(card);
    }

    const out = Array.from(groups.values()).map((group) => ({
      ...group,
      cards: group.cards.sort((a, b) => b.timestamp - a.timestamp),
    }));

    if (allPostsGroupBy === 'day') {
      out.sort((a, b) => b.id.localeCompare(a.id));
    } else if (allPostsGroupBy === 'platform') {
      const order = new Map([
        ['reddit', 0],
        ['x', 1],
        ['linkedin', 2],
        ['other', 3],
      ]);
      out.sort((a, b) => {
        const ao = order.get(a.id) ?? 99;
        const bo = order.get(b.id) ?? 99;
        if (ao !== bo) return ao - bo;
        return b.cards.length - a.cards.length;
      });
    } else {
      out.sort((a, b) => b.cards.length - a.cards.length || a.label.localeCompare(b.label));
    }

    return out;
  }, [scrapedExplorerCards, allPostsGroupBy]);

  /* ---- postInsightCards / postInsightSummary ----------------------- */

  const postInsightCards = useMemo(() => {
    const cards = [...allPostCards];
    if (insightSort === 'quality') {
      cards.sort((a, b) => {
        const qualityDiff = (b.evidenceQuality || 0) - (a.evidenceQuality || 0);
        if (Math.abs(qualityDiff) > 0.0001) return qualityDiff;
        return b.timestamp - a.timestamp;
      });
    } else if (insightSort === 'confidence') {
      cards.sort((a, b) => {
        const confidenceDiff = (b.sentimentConfidence || 0) - (a.sentimentConfidence || 0);
        if (Math.abs(confidenceDiff) > 0.0001) return confidenceDiff;
        return b.timestamp - a.timestamp;
      });
    }
    return cards.slice(0, 60);
  }, [allPostCards, insightSort]);

  const postInsightSummary = useMemo(() => {
    const cards = postInsightCards;
    if (!cards.length) {
      return {
        total: 0,
        qualityAvg: 0,
        confidenceAvg: 0,
        sentimentCounts: { positive: 0, negative: 0, mixed: 0, neutral: 0 } as Record<SentimentLabel, number>,
      };
    }
    let qualitySum = 0;
    let confidenceSum = 0;
    const sentimentCounts: Record<SentimentLabel, number> = { positive: 0, negative: 0, mixed: 0, neutral: 0 };
    for (const card of cards) {
      qualitySum += card.evidenceQuality || 0;
      confidenceSum += card.sentimentConfidence || 0;
      sentimentCounts[card.sentimentLabel] += 1;
    }
    return {
      total: cards.length,
      qualityAvg: Math.round((qualitySum / cards.length) * 100),
      confidenceAvg: Math.round((confidenceSum / cards.length) * 100),
      sentimentCounts,
    };
  }, [postInsightCards]);

  return {
    planKeywords,
    keywordRows,
    selfPostTopicSlugs,
    selfPostCount,
    filteredCards,
    briefSentimentExplorer,
    briefSentimentDetails,
    briefReasonFocus,
    briefFocusPosts,
    briefFocusHighlights,
    allPostCards,
    scrapedExplorerSourceCards,
    scrapedExplorerCards,
    allPostSourceOptions,
    allPostsKeywordOptions,
    keywordReviewOptions,
    keywordReviewCards,
    keywordReviewSearchRows,
    groupedAllPostCards,
    postInsightCards,
    postInsightSummary,
  };
}
