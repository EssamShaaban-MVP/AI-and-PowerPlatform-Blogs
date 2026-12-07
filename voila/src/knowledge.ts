// Website knowledge for the Worker: the knowledge base published with the site (/voila/knowledge.json), fetched over
// HTTPS and kept in the isolate for a few minutes. New, changed and removed content therefore appears here shortly
// after each site deployment, with no Worker redeploy. If a refresh fails, the last good copy is used for up to an
// hour; after that website knowledge is reported unavailable (never invented).
import { loadIndex, type Index, type SerializedIndex } from '../../src/assistant/retrieval.ts';
import type { Knowledge } from '../../src/assistant/knowledge-types.ts';

const FRESH_MS = 5 * 60_000, STALE_MS = 60 * 60_000;
let cached: { ix: Index; at: number; version: string } | null = null;
let inflight: Promise<Index> | null = null;

export async function getIndex(url: string, now = Date.now(), fetcher: typeof fetch = fetch): Promise<Index> {
  if (cached && now - cached.at < FRESH_MS) return cached.ix;
  inflight ??= (async () => {
    try {
      const res = await fetcher(url, { cf: { cacheTtl: 300, cacheEverything: true }, headers: { Accept: 'application/json' } } as RequestInit);
      if (!res.ok) throw new Error(`knowledge ${res.status}`);
      const k = (await res.json()) as Knowledge & { ix?: SerializedIndex };
      if (k.v !== 1 || !Array.isArray(k.docs) || !Array.isArray(k.chunks)) throw new Error('knowledge format');
      if (cached && cached.version === k.version) { cached.at = now; return cached.ix; }
      const ix = loadIndex(k);
      cached = { ix, at: now, version: k.version ?? '' };
      return ix;
    } catch (e) {
      if (cached && now - cached.at < STALE_MS) return cached.ix;
      throw e;
    } finally { inflight = null; }
  })();
  return inflight;
}

export const knowledgeVersion = () => cached?.version ?? '';
/** Tests only. */
export const resetKnowledgeCache = () => { cached = null; inflight = null; };
