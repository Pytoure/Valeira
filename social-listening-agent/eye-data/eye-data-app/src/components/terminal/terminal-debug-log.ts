import type { DebugLogLevel } from './terminal-types';
import { STEP_LABEL } from './terminal-constants';
import {
  compactPlatformCounts,
  elapsedLabelFromPayload,
  formatElapsedMs,
  normalizeKeywordLabel,
  normalizePipelineStep,
  shortenText,
} from './terminal-utils';

export function eventToLiveDebugLog(event: string, payload: any): { level: DebugLogLevel; message: string } | null {
  if (event === 'session') {
    const sid = typeof payload?.sessionId === 'string' ? payload.sessionId.slice(0, 8) : '';
    const topic = typeof payload?.topic === 'string' ? shortenText(payload.topic, 72) : '';
    return {
      level: 'info',
      message: `session ${sid || 'new'} started${topic ? ` · ${topic}` : ''}`,
    };
  }
  if (event === 'step') {
    const step = normalizePipelineStep(typeof payload?.step === 'string' ? payload.step : '');
    const pct = typeof payload?.progress === 'number' ? Math.round(payload.progress * 100) : null;
    const elapsed = elapsedLabelFromPayload(payload);
    return {
      level: 'info',
      message: `${STEP_LABEL[step]}${pct !== null ? ` (${pct}%)` : ''}${elapsed ? ` · ${elapsed}` : ''}`,
    };
  }
  if (event === 'diag') {
    const stage = typeof payload?.stage === 'string' ? payload.stage : 'diag';
    const elapsed = elapsedLabelFromPayload(payload);
    const platform = typeof payload?.platform === 'string' ? payload.platform : '';
    const status = typeof payload?.status === 'string' ? payload.status : '';
    const loop = Number(payload?.loop || 0);
    const records = Number(payload?.records || 0);
    const keyword = typeof payload?.keyword === 'string' ? normalizeKeywordLabel(payload.keyword) : '';
    const hasRawResults = Object.prototype.hasOwnProperty.call(payload || {}, 'rawResults');
    const hasPlatformResults = Object.prototype.hasOwnProperty.call(payload || {}, 'platformResults');
    const hasNormalizedCandidates = Object.prototype.hasOwnProperty.call(payload || {}, 'normalizedCandidates');
    const hasResults = Object.prototype.hasOwnProperty.call(payload || {}, 'results');
    const hasAdded = Object.prototype.hasOwnProperty.call(payload || {}, 'added');
    const hasDroppedNoPostUrl = Object.prototype.hasOwnProperty.call(payload || {}, 'droppedNoPostUrl');
    const hasDroppedIrrelevant = Object.prototype.hasOwnProperty.call(payload || {}, 'droppedIrrelevant');
    const hasDroppedDuplicate = Object.prototype.hasOwnProperty.call(payload || {}, 'droppedDuplicate');
    const hasDroppedOfficial = Object.prototype.hasOwnProperty.call(payload || {}, 'droppedOfficial');
    const rawResults = Number(payload?.rawResults || 0);
    const platformResults = Number(payload?.platformResults || 0);
    const normalizedCandidates = Number(payload?.normalizedCandidates || 0);
    const results = Number(payload?.results || 0);
    const added = Number(payload?.added || 0);
    const droppedNoPostUrl = Number(payload?.droppedNoPostUrl || 0);
    const droppedIrrelevant = Number(payload?.droppedIrrelevant || 0);
    const droppedDuplicate = Number(payload?.droppedDuplicate || 0);
    const droppedOfficial = Number(payload?.droppedOfficial || 0);
    const error = typeof payload?.error === 'string' ? payload.error : '';
    const parts = [
      elapsed,
      stage,
      platform || '',
      status || '',
      loop > 0 ? `loop ${loop}` : '',
      Number.isFinite(records) && records > 0 ? `records ${records}` : '',
      keyword ? `kw ${keyword}` : '',
      hasRawResults && Number.isFinite(rawResults) ? `raw ${rawResults}` : '',
      hasPlatformResults && Number.isFinite(platformResults) ? `plat ${platformResults}` : '',
      hasNormalizedCandidates && Number.isFinite(normalizedCandidates) ? `norm ${normalizedCandidates}` : '',
      hasResults && Number.isFinite(results) ? `hits ${results}` : '',
      hasAdded && Number.isFinite(added) ? `+${added}` : '',
      hasDroppedNoPostUrl && Number.isFinite(droppedNoPostUrl) ? `drop.url ${droppedNoPostUrl}` : '',
      hasDroppedIrrelevant && Number.isFinite(droppedIrrelevant) ? `drop.rel ${droppedIrrelevant}` : '',
      hasDroppedDuplicate && Number.isFinite(droppedDuplicate) ? `drop.dup ${droppedDuplicate}` : '',
      hasDroppedOfficial && Number.isFinite(droppedOfficial) ? `drop.self ${droppedOfficial}` : '',
      error ? `error ${shortenText(error, 80)}` : '',
    ].filter(Boolean);
    return {
      level: error || stage.endsWith('.error') ? 'warn' : 'info',
      message: parts.join(' · '),
    };
  }
  if (event === 'search.reddit.progress') {
    const collected = Number(payload?.collected || 0);
    const target = Number(payload?.target || 0);
    const done = Number(payload?.keywordsDone || 0);
    const total = Number(payload?.keywordsTotal || 0);
    const reason = typeof payload?.reason === 'string' ? payload.reason : '';
    return {
      level: 'info',
      message: `reddit ${collected}/${target} · kw ${done}/${total}${reason ? ` · ${reason}` : ''}`,
    };
  }
  if (event === 'search.platform.progress') {
    const platform = String(payload?.platform || '').trim() || 'social';
    const collected = Number(payload?.collected || 0);
    const target = Number(payload?.target || 0);
    const done = Number(payload?.keywordsDone || 0);
    const total = Number(payload?.keywordsTotal || 0);
    const reason = typeof payload?.reason === 'string' ? payload.reason : '';
    return {
      level: 'info',
      message: `${platform} ${collected}/${target} · kw ${done}/${total}${reason ? ` · ${reason}` : ''}`,
    };
  }
  if (event === 'search.discovery.progress') {
    const collected = Number(payload?.collected || 0);
    const target = Number(payload?.target || 0);
    const done = Number(payload?.keywordsDone || 0);
    const total = Number(payload?.keywordsTotal || 0);
    const reason = typeof payload?.reason === 'string' ? payload.reason : '';
    return {
      level: 'info',
      message: `web discovery ${collected}/${target} · kw ${done}/${total}${reason ? ` · ${reason}` : ''}`,
    };
  }
  if (event === 'search.partial') {
    const query = typeof payload?.query === 'string' ? normalizeKeywordLabel(payload.query) : 'query';
    const platform = typeof payload?.platform === 'string' ? payload.platform : 'social';
    const added = Number(payload?.added || 0);
    const found = Number(payload?.found || 0);
    const counts = compactPlatformCounts(payload?.platformCounts);
    return {
      level: 'info',
      message: `${platform} · ${query} · +${added} (kw:${found})${counts ? ` · ${counts}` : ''}`,
    };
  }
  if (event === 'search.coverage') {
    const totalFound = Number(payload?.totalFound || 0);
    const webFound = Number(payload?.totalFoundDiscovery || 0);
    const filtered = Number(payload?.filteredOfficialPosts || 0);
    return {
      level: 'ok',
      message: `search coverage ready · social ${totalFound}${webFound > 0 ? ` · web ${webFound}` : ''}${filtered > 0 ? ` · filtered self ${filtered}` : ''}`,
    };
  }
  if (event === 'collect.progress') {
    const collected = Number(payload?.collected || 0);
    const target = Number(payload?.target || 0);
    const counts = compactPlatformCounts(payload?.platformCounts);
    return {
      level: 'info',
      message: `collect ${collected}/${target}${counts ? ` · ${counts}` : ''}`,
    };
  }
  if (event === 'ai.categorize.progress') {
    const finishedBatches = Number(payload?.finishedBatches || 0);
    const totalBatches = Number(payload?.totalBatches || 0);
    const finishedPosts = Number(payload?.finishedPosts || 0);
    const totalPosts = Number(payload?.totalPosts || 0);
    const updated = Number(payload?.updated || 0);
    const workerId = Number(payload?.workerId || 0);
    const ok = payload?.ok !== false;
    const error =
      typeof payload?.error === 'string' && payload.error.trim()
        ? payload.error.trim().slice(0, 120)
        : '';
    return {
      level: ok ? 'info' : 'warn',
      message: `ai classify ${finishedBatches}/${totalBatches} batches · posts ${finishedPosts}/${totalPosts}${updated > 0 ? ` · updated ${updated}` : ''}${workerId > 0 ? ` · w${workerId}` : ''}${ok ? '' : ` · failed batch${error ? ` · ${error}` : ''}`}`,
    };
  }
  if (event === 'ai.final.progress') {
    const status = String(payload?.status || 'running');
    const posts = Number(payload?.posts || 0);
    const narratives = Number(payload?.narratives || payload?.narrativeCount || 0);
    return {
      level: status === 'fallback' ? 'warn' : status === 'done' ? 'ok' : 'info',
      message: `ai final ${status} · posts ${posts}${narratives > 0 ? ` · narratives ${narratives}` : ''}`,
    };
  }
  if (event === 'run.summary') {
    const posts = Number(payload?.coverage?.totalCollected ?? payload?.evidence ?? payload?.collectedPosts ?? 0);
    const narratives = Number(payload?.narratives || 0);
    const totalMs = Number(payload?.totalMs || 0);
    return {
      level: 'ok',
      message: `run summary · posts ${posts} · narratives ${narratives}${totalMs > 0 ? ` · ${formatElapsedMs(totalMs)}` : ''}`,
    };
  }
  if (event === 'perf.mark') {
    if (payload?.phase !== 'step') return null;
    const step = normalizePipelineStep(typeof payload?.name === 'string' ? payload.name : '');
    const ms = Number(payload?.ms || 0);
    if (!ms || step === 'idle') return null;
    return {
      level: 'info',
      message: `timing · ${STEP_LABEL[step]} ${formatElapsedMs(ms)}`,
    };
  }
  if (event === 'perf.summary') {
    const totalMs = Number(payload?.totalMs || 0);
    const marks = Number(payload?.marksStored || 0);
    const steps = payload?.stepDurationsMs && typeof payload.stepDurationsMs === 'object'
      ? Object.keys(payload.stepDurationsMs as Record<string, unknown>).length
      : 0;
    return {
      level: 'ok',
      message: `perf summary · total ${formatElapsedMs(totalMs)} · steps ${steps} · marks ${marks}`,
    };
  }
  if (event === 'warn') {
    return {
      level: 'warn',
      message: String(payload?.message || 'warning'),
    };
  }
  if (event === 'error') {
    return {
      level: 'error',
      message: String(payload?.message || 'error'),
    };
  }
  if (event === 'done') {
    return {
      level: 'ok',
      message: 'run completed',
    };
  }
  return null;
}
