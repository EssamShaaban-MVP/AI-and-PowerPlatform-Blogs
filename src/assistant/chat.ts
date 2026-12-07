// Voilà conversation UI. Loaded lazily the first time the visitor shows intent (hover / focus / click on the robot).
//
// - Rendering uses createElement / textContent only (markdown.ts, diagram.ts): replies can never inject markup.
// - Quick deterministic answers (navigation, profile, credentials, lists) are composed locally and never use AI.
// - Generative answers come from the Voilà AI Worker when it is configured (data-api); otherwise, or when it is
//   unavailable / over budget, everything falls back to local website search.
// - The conversation lives in sessionStorage (this tab only, expires after 2 h of inactivity). Nothing is stored on a
//   server, and "New conversation" clears it.
import type { Article, Context, Index, Passage, Reply, ReplyLink } from './types';
import type { ArchitectureCard, ChatEvent, PageContext, PageType, Source, Turn } from './protocol';
import { LocalProvider, PRIMARY_ACTIONS, contextualSuggestions } from './local-provider';
import { loadIndex, hasArabic, type Index as KIndex } from './retrieval';
import { renderMarkdown, plainAnswer, link as mdLink, defaultAllowedUrl } from './markdown';
import { workflowSvg } from './diagram';
import { streamChat, RemoteError } from './remote';
import { lengthBucket, track } from './analytics';
// Imported as a URL (not as a style import) so Astro doesn't hoist it into every page's <head>: the panel styles load
// only when the chat opens (see loadStyles).
import chatCssUrl from '../styles/voila-chat.css?url';

function loadStyles(): Promise<void> {
  if (document.querySelector('link[data-voila-css]')) return Promise.resolve();
  return new Promise(resolve => {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = chatCssUrl; l.dataset.voilaCss = '';
    l.onload = l.onerror = () => resolve();
    document.head.append(l);
  });
}

interface Msg { role: 'user' | 'bot'; text: string; reply?: Reply; question?: string; failed?: boolean }
interface State {
  root: HTMLElement; launcher: HTMLButtonElement; panel: HTMLElement; log: HTMLElement; chips: HTMLElement; live: HTMLElement;
  input: HTMLTextAreaElement; send: HTMLButtonElement; minBtn: HTMLButtonElement; wideBtn: HTMLButtonElement;
  index: Index | null; local: LocalProvider; api: string; busy: AbortController | null; msgs: Msg[]; lastIntent: string;
}

const SESSION_KEY = 'voila-conversation-v2';
const SESSION_TTL = 2 * 60 * 60_000;
const MAX_INPUT = 800;
let state: State | null = null;
let knowledge: Promise<KIndex> | null = null;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const ICON = {
  reset: '<path d="M12 5v14M5 12h14"/>',
  min: '<path d="M5 12h14"/>',
  expand: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  wide: '<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>',
  narrow: '<path d="M10 4v6H4M14 20v-6h6M4 4l6 6M20 20l-6-6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  send: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  retry: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5"/>',
};

function iconButton(label: string, path: string, cls: string): HTMLButtonElement {
  const b = el('button', 'as-btn ' + cls);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  svg.innerHTML = path; // static, trusted icon markup defined above
  b.append(svg);
  return b;
}
const setIcon = (b: HTMLButtonElement, path: string) => { (b.querySelector('svg') as SVGElement).innerHTML = path; };

// ---------------------------------------------------------------- page context
const norm = (u: string) => u.replace(/\/+$/, '');
function pageContext(s: State): PageContext {
  const ds = s.root.dataset;
  let type = (ds.pageType || 'other') as PageType;
  let id = ds.pageId || undefined;
  if (type === 'explorer') { const p = new URLSearchParams(location.search).get('pattern'); if (p && /^[a-z0-9-]{1,60}$/.test(p)) id = p; }
  const title = document.title.replace(/\s*[|·–-]\s*(Essam Shaaban|Agentic AI Patterns|Tools)[^|]*$/i, '').replace(/\s*\|.*$/, '').slice(0, 160);
  return { path: location.pathname.slice(0, 200), type, id, title };
}
function context(s: State): Context {
  const index = s.index!;
  const p = location.pathname;
  const path = (index.base && p.startsWith(index.base) ? p.slice(index.base.length) : p) || '/';
  return { index, path, current: index.articles.find(a => norm(a.url) === norm(p)), page: pageContext(s) };
}

// ---------------------------------------------------------------- session storage
function save(s: State) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ t: Date.now(), msgs: s.msgs.slice(-30) })); } catch { /* storage unavailable: conversation is kept in memory only */ }
}
function restore(): { msgs: Msg[]; expired: boolean } {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return { msgs: [], expired: false };
    const v = JSON.parse(raw) as { t: number; msgs: Msg[] };
    if (!v || !Array.isArray(v.msgs) || Date.now() - v.t > SESSION_TTL) { sessionStorage.removeItem(SESSION_KEY); return { msgs: [], expired: !!v?.msgs?.length }; }
    return { msgs: v.msgs.filter(m => m && (m.role === 'user' || m.role === 'bot') && typeof m.text === 'string'), expired: false };
  } catch { return { msgs: [], expired: false }; }
}

// ---------------------------------------------------------------- rendering helpers
const scroll = (s: State) => { s.log.scrollTop = s.log.scrollHeight; };
const announce = (s: State, text: string) => { s.live.textContent = ''; window.setTimeout(() => (s.live.textContent = text), 30); };
const dirOf = (t: string) => (hasArabic(t) ? 'rtl' : 'auto');

async function copyText(s: State, text: string) {
  try { await navigator.clipboard.writeText(text); announce(s, 'Copied to the clipboard.'); }
  catch {
    const ta = el('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); announce(s, 'Copied to the clipboard.'); } catch { announce(s, 'Copy failed.'); }
    ta.remove();
  }
}

function articleCard(a: Article): HTMLElement {
  const link = el('a', 'as-card');
  link.href = a.url;
  const date = new Date(a.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  link.append(el('strong', 'as-card-title', a.title), el('span', 'as-card-meta', `${a.category} · ${date} · ${a.minutes} min read`), el('span', 'as-card-desc', a.description));
  return link;
}

const KIND_LABEL: Record<string, string> = { article: 'Article', pattern: 'Pattern reference', tool: 'Developer tool', page: 'Page', profile: 'Profile', credentials: 'Credentials' };
function passageCard(p: Passage): HTMLElement {
  const a = el('a', 'as-card as-passage');
  a.href = p.url;
  a.append(el('span', 'as-card-meta', KIND_LABEL[p.kind] ?? 'Page'), el('strong', 'as-card-title', p.title));
  if (p.section) a.append(el('span', 'as-card-section', p.section));
  a.append(el('span', 'as-card-desc', p.snippet));
  return a;
}

function linkChip(l: ReplyLink): HTMLAnchorElement {
  const a = el('a', 'as-link', l.label);
  a.href = l.url;
  if (l.external && /^(https?:|mailto:)/i.test(l.url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; const ico = el('span', 'as-ext ext-ico'); ico.setAttribute('aria-hidden', 'true'); a.append(' ', ico); }
  return a;
}

function sourceList(sources: Source[], id: string): HTMLElement {
  const wrap = el('div', 'as-sources');
  const groups: [string, Source[]][] = [['From this website', sources.filter(x => x.kind === 'website')], ['Official Microsoft resources', sources.filter(x => x.kind !== 'website')]];
  for (const [title, list] of groups) {
    if (!list.length) continue;
    wrap.append(el('p', 'as-sources-title', title));
    const ul = el('ul', 'as-source-list');
    for (const src of list) {
      const li = el('li');
      li.id = `${id}-${src.id}`;
      const a = mdLink('', src.url);
      a.className = 'as-source ' + (src.kind === 'website' ? 'is-site' : 'is-ms');
      a.append(el('span', 'as-source-id', src.id), el('strong', 'as-source-title', src.title));
      const meta = [src.publisher, src.section, src.note].filter(Boolean).join(' · ');
      a.append(el('span', 'as-source-meta', meta));
      li.append(a);
      ul.append(li);
    }
    wrap.append(ul);
  }
  return wrap;
}

function advisorCard(card: ArchitectureCard): HTMLElement {
  const box = el('section', 'as-arch');
  box.setAttribute('aria-label', 'Recommended architecture');
  box.append(el('p', 'as-arch-title', 'Recommended architecture'));
  const ul = el('ul', 'as-arch-patterns');
  for (const p of card.patterns) {
    const li = el('li');
    const a = mdLink(p.title, p.url);
    li.append(a, el('span', 'as-arch-why', ` — ${p.why}`));
    if (p.explorerUrl) { li.append(' '); const sim = mdLink('Simulate', p.explorerUrl); sim.className = 'as-arch-sim'; li.append(sim); }
    ul.append(li);
  }
  box.append(ul);
  const svg = workflowSvg(card.workflow, `Conceptual workflow: ${card.workflow.nodes.map(n => n.label).join(', then ')}`);
  if (svg) { const fig = el('figure', 'as-arch-flow'); fig.append(svg); box.append(fig); }
  if (card.alternatives.length) {
    const alt = el('p', 'as-arch-alt');
    alt.append('Alternatives: ');
    card.alternatives.forEach((p, i) => { if (i) alt.append(', '); alt.append(mdLink(p.title, p.url)); });
    box.append(alt);
  }
  box.append(el('p', 'as-arch-note', card.note));
  return box;
}

function actions(s: State, m: Msg, body: HTMLElement): HTMLElement {
  const row = el('div', 'as-msg-actions');
  const copy = iconButton('Copy response', ICON.copy, 'as-act');
  copy.addEventListener('click', () => copyText(s, m.reply?.markdown ? plainAnswer(m.reply.markdown) : body.innerText.trim()));
  row.append(copy);
  if (m.question && (m.failed || m.reply?.intent?.startsWith('ai'))) {
    const retry = iconButton('Retry', ICON.retry, 'as-act');
    retry.addEventListener('click', () => { if (s.busy) return; const i = s.msgs.indexOf(m); if (i >= 0) { s.msgs.splice(i - 1, 2); rerender(s); ask(s, m.question!); } });
    row.append(retry);
  }
  return row;
}

/** Render (or re-render) a bot message body from its Reply. `citations` undefined = still streaming. */
function fillBot(s: State, box: HTMLElement, m: Msg, opts: { streaming?: boolean; cited?: string[] } = {}) {
  const r = m.reply!;
  const id = box.id || (box.id = `as-m${Math.random().toString(36).slice(2, 8)}`);
  box.replaceChildren();
  box.dir = r.lang === 'ar' ? 'rtl' : 'auto';
  if (r.notice) box.append(el('p', 'as-notice', r.notice));
  if (r.card) box.append(advisorCard(r.card));
  const body = el('div', 'as-body-text');
  if (r.markdown) {
    const cited = opts.streaming ? undefined : new Set(opts.cited ?? r.sources?.map(x => x.id) ?? []);
    body.append(renderMarkdown(r.markdown, { citations: cited, onCite: cid => document.getElementById(`${id}-${cid}`)?.querySelector('a')?.focus(), onCopy: t => copyText(s, t) }));
  } else if (r.text) r.text.split('\n').filter(Boolean).forEach(line => body.append(el('p', '', line)));
  box.append(body);
  if (r.passages?.length) { const ul = el('ul', 'as-cards'); r.passages.forEach(p => { const li = el('li'); li.append(passageCard(p)); ul.append(li); }); box.append(ul); }
  if (r.articles?.length) { const ul = el('ul', 'as-cards'); r.articles.forEach(a => { const li = el('li'); li.append(articleCard(a)); ul.append(li); }); box.append(ul); }
  if (!opts.streaming && r.sources?.length) box.append(sourceList(r.sources, id));
  const links = (r.links ?? []).filter(Boolean);
  if (links.length) { const row = el('div', 'as-links'); links.forEach(l => row.append(linkChip(l))); box.append(row); }
  if (!opts.streaming && (r.markdown || m.failed)) box.append(actions(s, m, body));
}

function addUser(s: State, text: string, persist = true) {
  const m: Msg = { role: 'user', text };
  const node = el('div', 'as-msg as-user', text);
  node.dir = dirOf(text);
  s.log.append(node);
  if (persist) { s.msgs.push(m); save(s); }
  scroll(s);
}

function addBot(s: State, reply: Reply, question?: string, persist = true, failed = false): { box: HTMLElement; m: Msg } {
  const m: Msg = { role: 'bot', text: reply.markdown ? plainAnswer(reply.markdown) : reply.text, reply, question, failed };
  const box = el('div', 'as-msg as-bot');
  box.dataset.intent = reply.intent;
  fillBot(s, box, m);
  s.log.append(box);
  if (persist) { s.msgs.push(m); save(s); }
  setChips(s, reply.suggestions ?? []);
  scroll(s);
  return { box, m };
}

function setChips(s: State, items: string[]) {
  s.chips.replaceChildren();
  items.slice(0, 4).forEach(q => {
    const b = el('button', 'as-chip', q);
    b.type = 'button';
    b.addEventListener('click', () => ask(s, q));
    s.chips.append(b);
  });
}

function rerender(s: State) {
  s.log.replaceChildren();
  for (const m of s.msgs) m.role === 'user' ? addUser(s, m.text, false) : m.reply && addBot(s, m.reply, m.question, false, m.failed);
}

// ---------------------------------------------------------------- asking
const STATUS: Record<string, string> = {
  website: 'Finding relevant website content…', learn: 'Searching Microsoft Learn…', code: 'Searching official Microsoft code samples…',
  patterns: 'Reviewing architecture patterns…', writing: 'Preparing your answer…',
};

function history(s: State): Turn[] {
  return s.msgs.slice(-6).map(m => ({ role: m.role === 'user' ? 'user' as const : 'assistant' as const, text: m.text.slice(0, 600) }));
}

function setBusy(s: State, ctl: AbortController | null) {
  s.busy = ctl;
  s.log.toggleAttribute('aria-busy', !!ctl);
  setIcon(s.send, ctl ? ICON.stop : ICON.send);
  s.send.setAttribute('aria-label', ctl ? 'Stop the answer' : 'Send question');
  s.send.title = ctl ? 'Stop' : 'Send';
  s.send.type = ctl ? 'button' : 'submit';
}

async function ask(s: State, raw: string) {
  const q = raw.trim().slice(0, MAX_INPUT);
  if (!q || s.busy || !s.index) return;
  const prior = history(s);
  s.input.value = '';
  autosize(s.input);
  addUser(s, q);
  const ctx = context(s);

  // 1) Quick deterministic answers: no AI, no network.
  const quick = s.local.quick(q, ctx);
  if (quick) { finishLocal(s, q, quick); return; }

  // 2) Generative answer from the Voilà Worker, when configured.
  if (s.api && navigator.onLine !== false) { await askRemote(s, q, ctx, prior); return; }

  // 3) Local website search.
  await askLocal(s, q, ctx);
}

function finishLocal(s: State, q: string, reply: Reply, notice?: string) {
  if (notice) reply = { ...reply, notice };
  s.lastIntent = reply.intent;
  track('assistant_question', { intent: reply.intent, results: reply.matched, length: lengthBucket(q.length) });
  addBot(s, reply, q);
  announce(s, 'Voilà answered.');
}

async function askLocal(s: State, q: string, ctx: Context, notice?: string) {
  const ctl = new AbortController();
  setBusy(s, ctl);
  const wait = window.setTimeout(() => announce(s, 'Searching the website…'), 300);
  try { finishLocal(s, q, await s.local.respond(q, ctx), notice); }
  catch { addBot(s, { intent: 'error', matched: 0, text: 'Sorry, something went wrong. Please try again, or use the site navigation.', suggestions: contextualSuggestions(ctx) }, q, true, true); }
  finally { window.clearTimeout(wait); setBusy(s, null); s.input.focus(); }
}

async function askRemote(s: State, q: string, ctx: Context, prior: Turn[]) {
  const ctl = new AbortController();
  setBusy(s, ctl);
  const lang = hasArabic(q) ? 'ar' : 'en';
  const reply: Reply = { intent: 'ai', matched: 0, text: '', markdown: '', lang, suggestions: contextualSuggestions(ctx) };
  const { box, m } = addBot(s, reply, q, false);
  box.classList.add('is-streaming');
  const statusEl = el('p', 'as-status');
  statusEl.setAttribute('aria-hidden', 'true');
  box.prepend(statusEl);
  let fallback: Extract<ChatEvent, { t: 'fallback' }> | null = null;
  let cited: string[] = [];
  let frame = 0;
  const paint = () => { frame = 0; fillBot(s, box, m, { streaming: true }); box.prepend(statusEl); scroll(s); };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
  try {
    await streamChat(s.api, { message: q, history: prior, page: ctx.page, lang }, e => {
      switch (e.t) {
        case 'status': statusEl.textContent = STATUS[e.s] ?? ''; announce(s, STATUS[e.s] ?? ''); break;
        // Defense in depth: the browser re-validates everything the Worker sends before rendering links.
        case 'sources': reply.sources = (Array.isArray(e.items) ? e.items : []).filter(x => x && /^[WM]\d{1,2}$/.test(x.id) && typeof x.title === 'string' && defaultAllowedUrl(x.url) && /^https?:/.test(new URL(x.url, location.href).protocol)); break;
        case 'advisor': if (e.card && Array.isArray(e.card.patterns) && [...e.card.patterns, ...(e.card.alternatives ?? [])].every((p: { url: string; explorerUrl?: string }) => /^\/tools\/agent-orchestration\/[a-z0-9-]+\/$/.test(p.url) && (!p.explorerUrl || /^\/tools\/agentic-ai-patterns\/\?pattern=[a-z0-9-]+$/.test(p.explorerUrl)))) { reply.card = e.card; schedule(); } break;
        case 'notice': reply.notice = e.text; schedule(); break;
        case 'delta': reply.markdown += e.text; if (statusEl.textContent !== STATUS.writing) statusEl.textContent = STATUS.writing; schedule(); break;
        case 'fallback': fallback = e; break;
        case 'error': m.failed = true; reply.notice = e.text; break;
        case 'done': cited = e.cited; reply.intent = `ai-${e.mode}`; break;
      }
    }, ctl.signal);
  } catch (err) {
    const code = err instanceof RemoteError ? err.code : 'network';
    if (code === 'cancelled') { reply.notice = 'Stopped.'; m.failed = true; }
    else if (!reply.markdown) {
      box.remove(); setBusy(s, null);
      const why = code === 'rate_limited' ? 'You’re sending questions quickly, so here are website results while the limit resets.' : 'Advanced technical answers are temporarily unavailable, so here are the most relevant website resources.';
      await askLocal(s, q, ctx, why);
      return;
    } else { reply.notice = 'The answer was interrupted. You can retry.'; m.failed = true; }
  } finally { if (frame) cancelAnimationFrame(frame); }

  if (fallback) {
    const f = fallback as Extract<ChatEvent, { t: 'fallback' }>;
    box.remove(); setBusy(s, null);
    if (f.reason === 'blocked' || f.reason === 'unsupported') finishLocal(s, q, { intent: `ai-${f.reason}`, matched: 0, text: f.text, lang, suggestions: PRIMARY_ACTIONS.slice(0, 4).map(a => a.q) });
    else await askLocal(s, q, ctx, f.text);
    return;
  }
  // Only sources the answer actually cites are shown; unknown citation markers are removed by the renderer.
  reply.sources = (reply.sources ?? []).filter(x => cited.includes(x.id)).sort((a, b) => cited.indexOf(a.id) - cited.indexOf(b.id));
  cited = cited.filter(id => reply.sources!.some(x => x.id === id)); // a citation needs a validated source card
  reply.matched = reply.sources.length;
  box.classList.remove('is-streaming');
  statusEl.remove();
  fillBot(s, box, m, { cited });
  m.text = plainAnswer(reply.markdown ?? '');
  s.msgs.push(m); save(s);
  s.lastIntent = reply.intent;
  track('assistant_question', { intent: reply.intent, results: reply.matched, length: lengthBucket(q.length) });
  announce(s, m.failed ? 'The answer was interrupted.' : 'Voilà answered.');
  setBusy(s, null);
  scroll(s);
  s.input.focus();
}

// ---------------------------------------------------------------- welcome, open/close
function greet(s: State, note?: string) {
  s.log.replaceChildren();
  if (!s.index) {
    addBot(s, { intent: 'error', matched: 0, text: 'The assistant could not load its content right now. Please use the navigation menu to explore the site.', suggestions: [] }, undefined, false);
    return;
  }
  const ctx = context(s);
  const intro = ctx.current
    ? `Hi, I’m Voilà. You’re reading “${ctx.current.title}”. I can summarize it, explain the implementation, find related articles or show relevant Microsoft documentation.`
    : 'Hi, I’m Voilà. I can help you explore technical articles, discover Microsoft technologies, understand agentic AI architectures and find learning resources.\nWhat would you like to explore?';
  const generic = ['home', 'other', 'blog'].includes(ctx.page.type) && !ctx.current;
  const box = addBot(s, { intent: 'greeting', matched: 0, text: (note ? note + '\n' : '') + intro, suggestions: generic ? [] : contextualSuggestions(ctx) }, undefined, false).box;
  if (generic) {
    const grid = el('div', 'as-actions-grid');
    PRIMARY_ACTIONS.forEach(a => { const b = el('button', 'as-action', a.label); b.type = 'button'; b.addEventListener('click', () => ask(s, a.q)); grid.append(b); });
    box.append(grid);
  }
}

function close(s: State) {
  s.busy?.abort();
  s.panel.hidden = true;
  s.launcher.hidden = false;
  s.launcher.setAttribute('aria-expanded', 'false');
  s.launcher.focus();
}

function autosize(t: HTMLTextAreaElement) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 132) + 'px'; t.style.overflowY = t.scrollHeight > 132 ? 'auto' : 'hidden'; }

function build(root: HTMLElement, launcher: HTMLButtonElement): State {
  const name = root.dataset.name || 'Voilà';
  const api = (root.dataset.api || '').trim();
  const panel = el('section', 'as-panel');
  panel.id = 'assistant-panel';
  launcher.setAttribute('aria-controls', panel.id);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-labelledby', 'as-title');
  panel.hidden = true;

  const head = el('header', 'as-head');
  const avatar = el('span', 'as-avatar');
  const robot = launcher.querySelector('svg');
  if (robot) {
    const copy = robot.cloneNode(true) as SVGElement;
    copy.setAttribute('viewBox', '38 8 124 128');
    avatar.append(copy);
    avatar.innerHTML = avatar.innerHTML.replace(/wvg-/g, 'wvg-av-'); // cloned static launcher SVG; ids renamed to stay unique
  }
  avatar.setAttribute('aria-hidden', 'true');
  const titles = el('div', 'as-titles');
  const title = el('h2', 'as-title', name);
  title.id = 'as-title';
  titles.append(title, el('p', 'as-sub', 'AI Architecture & Technical Knowledge Assistant'));
  const actionsBar = el('div', 'as-actions');
  const resetBtn = iconButton('New conversation', ICON.reset, 'as-reset');
  const wideBtn = iconButton('Expand reading mode', ICON.wide, 'as-wide');
  const minBtn = iconButton('Minimize assistant', ICON.min, 'as-min');
  minBtn.setAttribute('aria-expanded', 'true');
  const closeBtn = iconButton('Close assistant', ICON.close, 'as-close');
  actionsBar.append(resetBtn, wideBtn, minBtn, closeBtn);
  head.append(avatar, titles, actionsBar);

  const body = el('div', 'as-body');
  const log = el('div', 'as-log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-label', 'Conversation');
  log.tabIndex = 0;
  const live = el('p', 'as-sr');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  const chips = el('div', 'as-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Suggested questions');
  const form = el('form', 'as-form');
  const label = el('label', 'as-sr', 'Ask a question');
  label.htmlFor = 'as-input';
  const input = el('textarea', 'as-input');
  input.id = 'as-input'; input.rows = 1; input.maxLength = MAX_INPUT; input.autocomplete = 'off'; input.placeholder = 'Ask a technical question…';
  input.setAttribute('enterkeyhint', 'send');
  const send = iconButton('Send question', ICON.send, 'as-send');
  send.type = 'submit';
  form.append(label, input, send);
  const note = el('p', 'as-note');
  note.append(api
    ? 'Answers may be generated by AI (Cloudflare Workers AI) using this website and Microsoft Learn, and can be wrong. Don’t share passwords or confidential information. Your conversation stays in this browser tab. '
    : 'Answers come from this website’s public content. Nothing you type leaves your browser. ');
  const privacy = el('a', '', 'Privacy');
  privacy.href = (root.dataset.privacy || '/privacy/') + '#voila';
  note.append(privacy);
  body.append(log, chips, form, note, live);
  panel.append(head, body);
  root.append(panel);

  const s: State = { root, launcher, panel, log, chips, live, input, send, minBtn, wideBtn, index: null, local: new LocalProvider(() => (knowledge ??= fetch(root.dataset.knowledge || '/voila/search.json', { credentials: 'omit' }).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(loadIndex))), api, busy: null, msgs: [], lastIntent: '' };

  form.addEventListener('submit', e => { e.preventDefault(); ask(s, input.value); });
  send.addEventListener('click', e => { if (s.busy) { e.preventDefault(); s.busy.abort(); } });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!s.busy) ask(s, input.value); } });
  input.addEventListener('input', () => autosize(input));
  resetBtn.addEventListener('click', () => {
    s.busy?.abort();
    s.msgs = [];
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    greet(s);
    announce(s, 'Started a new conversation. Earlier messages were cleared.');
    track('assistant_reset');
    input.focus();
  });
  wideBtn.addEventListener('click', () => {
    const wide = panel.classList.toggle('is-wide');
    wideBtn.setAttribute('aria-label', wide ? 'Exit reading mode' : 'Expand reading mode');
    wideBtn.title = wide ? 'Exit reading mode' : 'Expand reading mode';
    setIcon(wideBtn, wide ? ICON.narrow : ICON.wide);
  });
  minBtn.addEventListener('click', () => {
    const min = panel.classList.toggle('is-min');
    minBtn.setAttribute('aria-expanded', String(!min));
    minBtn.setAttribute('aria-label', min ? 'Expand assistant' : 'Minimize assistant');
    minBtn.title = min ? 'Expand assistant' : 'Minimize assistant';
    setIcon(minBtn, min ? ICON.expand : ICON.min);
    if (!min) input.focus(); else minBtn.focus();
  });
  closeBtn.addEventListener('click', () => close(s));
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(s); } });
  log.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('a');
    if (a) track('assistant_link_click', { type: a.target === '_blank' ? 'external' : 'internal', intent: s.lastIntent });
  });
  return s;
}

/** Opens the assistant, creating it (and fetching the small site index) on first use. */
export async function openAssistant(root: HTMLElement): Promise<void> {
  const launcher = root.querySelector<HTMLButtonElement>('.assistant-launcher')!;
  if (!state) {
    const css = loadStyles();
    state = build(root, launcher);
    await css; // avoid a flash of the unstyled panel
    state.panel.hidden = false;
    try {
      const res = await fetch(root.dataset.index!, { credentials: 'omit' });
      if (!res.ok) throw new Error(String(res.status));
      state.index = (await res.json()) as Index;
    } catch { state.index = null; }
    const { msgs, expired } = restore();
    if (msgs.length && state.index) { state.msgs = msgs; rerender(state); setChips(state, contextualSuggestions(context(state))); }
    else greet(state, expired ? 'Your previous conversation expired, so I started a new one.' : undefined);
    track('assistant_open');
  }
  const s = state;
  s.panel.hidden = false;
  s.launcher.hidden = true;
  s.launcher.setAttribute('aria-expanded', 'true');
  if (s.panel.classList.contains('is-min')) s.minBtn.click();
  scroll(s);
  s.input.focus();
}
