import 'server-only';

import * as queries from '@/lib/db/queries';

export const api = {
  sessions: {
    create: 'sessions.create',
    updateStep: 'sessions.updateStep',
    updateStatus: 'sessions.updateStatus',
    patchMeta: 'sessions.patchMeta',
    get: 'sessions.get',
    list: 'sessions.list',
  },
  sessionEvents: {
    insert: 'sessionEvents.insert',
    insertBatch: 'sessionEvents.insertBatch',
    list: 'sessionEvents.list',
  },
  sessionResults: {
    upsertPosts: 'sessionResults.upsertPosts',
    upsertPostAnalyses: 'sessionResults.upsertPostAnalyses',
    replaceNarratives: 'sessionResults.replaceNarratives',
    insertBrief: 'sessionResults.insertBrief',
    get: 'sessionResults.get',
  },
} as const;

type QueryKey =
  | (typeof api.sessions)[keyof typeof api.sessions]
  | (typeof api.sessionEvents)[keyof typeof api.sessionEvents]
  | (typeof api.sessionResults)[keyof typeof api.sessionResults];

class DbClient {
  async query(key: QueryKey, args: any): Promise<any> {
    switch (key) {
      case api.sessions.get:
        return queries.getSession({ sessionId: args.sessionId });
      case api.sessions.list:
        return queries.listSessions({ limit: args?.limit, status: args?.status });
      case api.sessionEvents.list:
        return queries.listEvents({ sessionId: args.sessionId, limit: args?.limit });
      case api.sessionResults.get:
        return queries.getSessionResults({ sessionId: args.sessionId });
      default:
        throw new Error(`Unknown query: ${String(key)}`);
    }
  }

  async mutation(key: QueryKey, args: any): Promise<any> {
    switch (key) {
      case api.sessions.create:
        return queries.createSession(args);
      case api.sessions.updateStep:
        return queries.updateSessionStep(args);
      case api.sessions.updateStatus:
        return queries.updateSessionStatus(args);
      case api.sessions.patchMeta:
        return queries.patchSessionMeta(args);
      case api.sessionEvents.insert:
        return queries.insertEvent(args);
      case api.sessionEvents.insertBatch:
        return queries.insertEventsBatch({ events: Array.isArray(args.events) ? args.events : [] });
      case api.sessionResults.upsertPosts:
        return queries.upsertPosts({ sessionId: args.sessionId, posts: Array.isArray(args.posts) ? args.posts : [] });
      case api.sessionResults.upsertPostAnalyses:
        return queries.upsertPostAnalyses({ sessionId: args.sessionId, analyses: Array.isArray(args.analyses) ? args.analyses : [] });
      case api.sessionResults.replaceNarratives:
        return queries.replaceNarratives({ sessionId: args.sessionId, narratives: Array.isArray(args.narratives) ? args.narratives : [] });
      case api.sessionResults.insertBrief:
        return queries.insertBrief({ sessionId: args.sessionId, brief: args.brief || {} });
      default:
        throw new Error(`Unknown mutation: ${String(key)}`);
    }
  }
}

let _client: DbClient | null | undefined;

export function getDbClient(): DbClient | null {
  if (_client !== undefined) return _client;
  if (!process.env.DATABASE_URL) {
    _client = null;
    return _client;
  }
  _client = new DbClient();
  return _client;
}
