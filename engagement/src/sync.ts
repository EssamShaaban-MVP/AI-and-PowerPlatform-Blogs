// Controlled content sync. The website build publishes /engagement-content.json (stable ids, titles, paths); this
// registers new items, updates titles/paths and deactivates items that disappeared. Counters are never reset, and an
// item that comes back is reactivated with its history. Uses set-based SQL (json_each) so a sync is 3 queries.
import { type Env, HttpError, isContentId, nowIso } from './util';

interface Item { id: string; kind: 'article' | 'tool'; title: string; path: string }
export interface SyncResult { total: number; added: number; updated: number; deactivated: number; dryRun: boolean }

export async function fetchManifest(env: Env): Promise<Item[]> {
  let data: { version?: number; items?: unknown[] };
  try {
    const res = await fetch(env.CONTENT_MANIFEST_URL, { headers: { Accept: 'application/json' }, cf: { cacheTtl: 0 } } as RequestInit);
    if (!res.ok) throw new Error(String(res.status));
    data = await res.json();
  } catch {
    throw new HttpError(502, 'manifest_unavailable', 'Could not download the content manifest.');
  }
  if (data?.version !== 1 || !Array.isArray(data.items)) throw new HttpError(502, 'manifest_invalid');
  const items: Item[] = [];
  const seen = new Set<string>();
  for (const raw of data.items as Record<string, unknown>[]) {
    const id = raw?.id, kind = raw?.kind, title = raw?.title, path = raw?.path;
    if (!isContentId(id) || (kind !== 'article' && kind !== 'tool') || !id.startsWith(kind + ':')) throw new HttpError(502, 'manifest_invalid', `Invalid item ${String(id)}`);
    if (typeof title !== 'string' || !title.trim() || title.length > 300) throw new HttpError(502, 'manifest_invalid', `Invalid title for ${id}`);
    if (typeof path !== 'string' || !/^\/[a-z0-9/_-]*$/i.test(path) || path.length > 300) throw new HttpError(502, 'manifest_invalid', `Invalid path for ${id}`);
    if (seen.has(id)) throw new HttpError(502, 'manifest_invalid', `Duplicate id ${id}`);
    seen.add(id);
    items.push({ id, kind, title: title.trim(), path });
  }
  if (!items.length) throw new HttpError(502, 'manifest_invalid', 'The manifest has no items.');
  return items;
}

export async function syncContent(env: Env, opts: { dryRun?: boolean; force?: boolean } = {}): Promise<SyncResult> {
  const items = await fetchManifest(env);
  const db = env.DB;
  const { results: current } = await db.prepare('SELECT id, kind, title, path, active FROM content').all<Item & { active: number }>();
  const byId = new Map(current.map(c => [c.id, c]));
  const ids = new Set(items.map(i => i.id));
  const added = items.filter(i => !byId.has(i.id)).length;
  const updated = items.filter(i => { const c = byId.get(i.id); return c && (c.title !== i.title || c.path !== i.path || c.kind !== i.kind || !c.active); }).length;
  const activeNow = current.filter(c => c.active);
  const deactivated = activeNow.filter(c => !ids.has(c.id)).length;
  // Safety: refuse to deactivate most of the catalogue because of a broken or partial manifest.
  if (!opts.force && deactivated > Math.max(5, Math.floor(activeNow.length / 2)))
    throw new HttpError(409, 'sync_guard', `The manifest would deactivate ${deactivated} of ${activeNow.length} items. Run the sync with force to confirm.`);
  const result = { total: items.length, added, updated, deactivated, dryRun: !!opts.dryRun };
  if (opts.dryRun || (!added && !updated && !deactivated)) return result;
  const at = nowIso();
  const payload = JSON.stringify(items);
  await db.batch([
    db.prepare(
      `INSERT INTO content (id, kind, title, path, active, created_at, updated_at)
       SELECT j.value ->> 'id', j.value ->> 'kind', j.value ->> 'title', j.value ->> 'path', 1, ?2, ?2 FROM json_each(?1) j WHERE true
       ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, title = excluded.title, path = excluded.path, active = 1, updated_at = excluded.updated_at
       WHERE content.kind <> excluded.kind OR content.title <> excluded.title OR content.path <> excluded.path OR content.active = 0`,
    ).bind(payload, at),
    db.prepare(`INSERT OR IGNORE INTO content_stats (content_id) SELECT j.value ->> 'id' FROM json_each(?1) j`).bind(payload),
    db.prepare(`UPDATE content SET active = 0, updated_at = ?2 WHERE active = 1 AND id NOT IN (SELECT j.value ->> 'id' FROM json_each(?1) j)`).bind(payload, at),
  ]);
  return result;
}
