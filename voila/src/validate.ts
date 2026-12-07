// Strict request validation. Everything the browser sends is bounded and normalised here; anything unexpected is
// rejected rather than repaired.
import { PROTOCOL, type ChatRequest, type PageContext, type PageType, type Turn } from './types.ts';

export const LIMITS = {
  bodyBytes: 12_000,
  message: 800,
  historyTurns: 6,
  historyText: 600,
  title: 160,
};

export class BadRequest extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

const PAGE_TYPES: PageType[] = ['home', 'article', 'pattern', 'explorer', 'tool', 'credentials', 'about', 'blog', 'tools', 'other'];
/** Control characters (except tab/newline), bidi overrides and zero-width characters are removed from all text. */
const strip = (s: string) => s.normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, '').trim();

function text(v: unknown, max: number, code: string): string {
  if (typeof v !== 'string') throw new BadRequest(code);
  const s = strip(v);
  if (s.length > max) throw new BadRequest(code + '_too_long');
  return s;
}

function page(v: unknown): PageContext {
  const p = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const path = typeof p.path === 'string' && /^\/[a-z0-9\-/._]{0,200}$/i.test(p.path) && !p.path.includes('..') ? p.path : '/';
  const type = PAGE_TYPES.includes(p.type as PageType) ? (p.type as PageType) : 'other';
  const id = typeof p.id === 'string' && /^[a-z0-9-]{1,100}$/.test(p.id) ? p.id : undefined;
  const title = typeof p.title === 'string' ? strip(p.title).slice(0, LIMITS.title) : undefined;
  return { path, type, id, title };
}

export async function readChatRequest(req: Request): Promise<ChatRequest> {
  if (!/^application\/json\b/i.test(req.headers.get('Content-Type') ?? '')) throw new BadRequest('content_type');
  const declared = Number(req.headers.get('Content-Length') ?? '0');
  if (declared > LIMITS.bodyBytes) throw new BadRequest('too_large');
  const raw = await req.text();
  if (raw.length > LIMITS.bodyBytes) throw new BadRequest('too_large');
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { throw new BadRequest('invalid_json'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequest('invalid_json');
  if (body.v !== PROTOCOL) throw new BadRequest('upgrade_required');
  const message = text(body.message, LIMITS.message, 'message');
  if (!message) throw new BadRequest('message_empty');
  const history: Turn[] = (Array.isArray(body.history) ? body.history : []).slice(-LIMITS.historyTurns).flatMap((t: unknown) => {
    const o = t as Record<string, unknown>;
    if (!o || (o.role !== 'user' && o.role !== 'assistant') || typeof o.text !== 'string') return [];
    return [{ role: o.role, text: strip(o.text).slice(0, LIMITS.historyText) }];
  });
  const lang = body.lang === 'ar' ? 'ar' : 'en';
  return { v: PROTOCOL, message, history, page: page(body.page), lang };
}
