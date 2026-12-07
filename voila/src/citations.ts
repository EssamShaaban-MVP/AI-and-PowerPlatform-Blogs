// Citation validation. Sources are created only from retrieved evidence (never from the model), with URLs validated
// here. After generation, the answer's [W#]/[M#] markers are checked: only markers that match a retrieved source are
// reported as cited; the browser removes any other marker and shows source cards only for cited sources.
import { isOfficialMicrosoftUrl } from './mcp.ts';
import type { Source } from './types.ts';

const SITE_PATH = /^\/[a-z0-9\-/._]*$/i;

/** Absolute website URL for a site-relative path (+ optional anchor), or null when it is not a safe site path. */
export function siteUrl(siteOrigin: string, path: string, anchor?: string): string | null {
  if (!SITE_PATH.test(path) || path.includes('..') || path.startsWith('//')) return null;
  const a = anchor && /^[a-z0-9][a-z0-9-_]{0,300}$/i.test(anchor) ? `#${anchor}` : '';
  return new URL(path, siteOrigin).href + a;
}

export function validSource(s: Source, siteOrigin: string): boolean {
  if (!/^[WM]\d{1,2}$/.test(s.id) || !s.title) return false;
  if (s.kind === 'website') return s.url.startsWith(new URL('/', siteOrigin).href);
  return isOfficialMicrosoftUrl(s.url);
}

/** A citation group: "[W1]" or, as models also write, "[W1, W2]" / "[W1; M2]". */
export const MARKER = /\[([WM]\d{1,2}(?:\s*[,;]\s*[WM]\d{1,2})*)\]/g;

/** Cited labels (in order of first use) that exist in `sources`, and the markers that do not. */
export function checkCitations(answer: string, sources: Source[]): { cited: string[]; unknown: string[] } {
  const known = new Set(sources.map(s => s.id));
  const cited: string[] = [], unknown: string[] = [];
  for (const m of answer.matchAll(MARKER)) {
    for (const id of m[1].split(/\s*[,;]\s*/)) {
      if (known.has(id)) { if (!cited.includes(id)) cited.push(id); } else if (!unknown.includes(id)) unknown.push(id);
    }
  }
  return { cited, unknown };
}

/** Deduplicate sources by URL (keeping the first label) and remap labels in order: W1.., M1... */
export function dedupe(sources: Source[]): Source[] {
  const seen = new Set<string>();
  return sources.filter(s => { const k = s.url.replace(/#.*$/, '') + '|' + (s.section ?? ''); if (seen.has(k)) return false; seen.add(k); return true; });
}
