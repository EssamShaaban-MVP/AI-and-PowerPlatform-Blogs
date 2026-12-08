// Voilà conversation UI. Loaded lazily the first time the visitor shows intent (hover / focus / click on the robot).
//
// - Rendering uses createElement / textContent only (markdown.ts, diagram.ts): replies can never inject markup.
// - Quick deterministic answers (navigation, profile, credentials, lists) are composed locally and never use AI.
// - Generative answers come from the Voilà AI Worker when it is configured (data-api); otherwise, or when it is
//   unavailable / over budget, everything falls back to local website search.
// - The conversation lives in sessionStorage (this tab only, expires after 2 h of inactivity), and "New conversation"
//   clears it. The only thing ever stored on a server is a rating the visitor chooses to give an answer (feedback.ts).
// - Voice (voice.ts): dictation and read-aloud use the browser's built-in speech features and appear only where supported.
import type { Article, Context, Index, Passage, Reply, ReplyLink } from './types';
import type { ArchitectureCard, ChatEvent, PageContext, PageType, Source, Turn } from './protocol';
import { LocalProvider, PRIMARY_ACTIONS, contextualSuggestions } from './local-provider';
import { loadIndex, hasArabic, type Index as KIndex } from './retrieval';
import { renderMarkdown, plainAnswer, link as mdLink, defaultAllowedUrl } from './markdown';
import { workflowSvg } from './diagram';
import { streamChat, RemoteError } from './remote';
import { lengthBucket, track } from './analytics';
import { canDictate, canSpeak, startDictation, cancelDictation, speak, stopSpeaking, isSpeaking } from './voice';
import { REASONS, MAX_COMMENT, newSubmissionId, sendFeedback, type Rating, type Reason } from './feedback';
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

interface Msg {
  role: 'user' | 'bot'; text: string; reply?: Reply; question?: string; failed?: boolean;
  /** Visitor rating of this answer, its random submission id, and whether the "not helpful" details were sent. */
  fb?: Rating; fid?: string; fbDone?: boolean;
}
interface State {
  root: HTMLElement; launcher: HTMLButtonElement; panel: HTMLElement; log: HTMLElement; chips: HTMLElement; chipsMore: HTMLButtonElement; live: HTMLElement;
  input: HTMLTextAreaElement; send: HTMLButtonElement; minBtn: HTMLButtonElement; wideBtn: HTMLButtonElement;
  form: HTMLFormElement; mic: HTMLButtonElement | null; listening: boolean; stopDictation: (() => void) | null; hintTimer: number;
  /** The visitor scrolled the conversation themselves since the last question: stop moving the view for them. */
  userScrolled: boolean;
  index: Index | null; local: LocalProvider; api: string; feedback: string; busy: AbortController | null; msgs: Msg[]; lastIntent: string;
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
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  speaker: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  up: '<path d="M7 10v11"/><path d="M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 7.6a2 2 0 0 1-1.9 1.4H4a1 1 0 0 1-1-1v-9.6a1 1 0 0 1 1-1h3l4.1-7.4A2.4 2.4 0 0 1 15 5.9Z"/>',
  down: '<path d="M17 14V3"/><path d="M9 18.1 10 14H4.2a2 2 0 0 1-1.9-2.6l2.3-7.6A2 2 0 0 1 6.5 2.4H20a1 1 0 0 1 1 1V13a1 1 0 0 1-1 1h-3l-4.1 7.4A2.4 2.4 0 0 1 9 18.1Z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronUp: '<path d="m6 15 6-6 6 6"/>',
};
/** Icons for the welcome actions, in PRIMARY_ACTIONS order (articles, architecture, question, compare, roadmap, work). */
const ACTION_ICONS = [
  '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  '<rect x="9" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="16" width="6" height="6" rx="1.5"/><rect x="16" y="16" width="6" height="6" rx="1.5"/><path d="M5 16v-3h14v3M12 8v5"/>',
  '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>',
  '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H17a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8.5"/>',
  '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
];
const ACTION_HINTS = [
  'Latest guides and insights', 'Patterns for agentic systems', 'Foundry, Azure and Power Platform',
  'Side-by-side comparisons', 'A step-by-step learning plan', 'Experience and credentials',
];

function icon(path: string, size = 18): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  svg.innerHTML = path; // static, trusted icon markup defined above
  return svg;
}
function iconButton(label: string, path: string, cls: string): HTMLButtonElement {
  const b = el('button', 'as-btn ' + cls);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.append(icon(path));
  return b;
}
const setLabel = (b: HTMLButtonElement, label: string) => { b.setAttribute('aria-label', label); b.title = label; };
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
/**
 * Shows the beginning of an answer: the visitor's question sits at the top of the conversation with the answer starting
 * right below it, so reading starts at the first line and a long answer is read by scrolling down. While an answer
 * streams in, the view follows it only until its start reaches the top, and never fights a visitor who scrolls.
 */
function reveal(s: State, box: HTMLElement) {
  if (s.userScrolled) return;
  const log = s.log;
  const prev = box.previousElementSibling as HTMLElement | null;
  // Keep the question in view too, unless it is so long that it would push the answer out of sight.
  const anchor = prev?.classList.contains('as-user') && prev.offsetHeight < log.clientHeight * 0.4 ? prev : box;
  const top = log.scrollTop + anchor.getBoundingClientRect().top - log.getBoundingClientRect().top - 12;
  log.scrollTop = Math.max(0, Math.min(top, log.scrollHeight - log.clientHeight));
}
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

const answerText = (m: Msg, body: HTMLElement) => (m.reply?.markdown ? plainAnswer(m.reply.markdown) : m.text || body.innerText).trim();
/** The rated answer as the owner should see it in the portal: the text plus the titles of any listed results. */
const ratedAnswer = (m: Msg, body: HTMLElement) => {
  const items = [...(m.reply?.articles ?? []).map(a => a.title), ...(m.reply?.passages ?? []).map(p => p.title)];
  return [answerText(m, body), ...items.map(t => '- ' + t)].join('\n');
};
const langOf = (m: Msg): 'en' | 'ar' => (m.reply?.lang === 'ar' || hasArabic(m.question ?? '') ? 'ar' : 'en');

function actions(s: State, m: Msg, body: HTMLElement): HTMLElement {
  const row = el('div', 'as-msg-actions');
  const copy = iconButton('Copy answer', ICON.copy, 'as-act');
  copy.addEventListener('click', () => copyText(s, answerText(m, body)));
  row.append(copy);
  if (canSpeak) {
    const id = Math.random().toString(36).slice(2);
    const listen = iconButton('Read aloud', ICON.speaker, 'as-act as-listen');
    listen.setAttribute('aria-pressed', 'false');
    const idle = () => { listen.setAttribute('aria-pressed', 'false'); setLabel(listen, 'Read aloud'); listen.replaceChildren(icon(ICON.speaker)); };
    listen.addEventListener('click', () => {
      if (isSpeaking(id)) { stopSpeaking(); return; }
      speak(id, answerText(m, body), langOf(m), idle);
      listen.setAttribute('aria-pressed', 'true'); setLabel(listen, 'Stop reading'); listen.replaceChildren(icon(ICON.stop));
      track('assistant_read_aloud');
    });
    row.append(listen);
  }
  // Ratings: real answers only (not the greeting or an error), and only when the feedback API is configured.
  if (s.feedback && m.question && !m.failed) {
    const up = iconButton('Helpful', ICON.up, 'as-act as-rate');
    const down = iconButton('Not helpful', ICON.down, 'as-act as-rate');
    const status = el('span', 'as-fb-status');
    const paint = () => { up.setAttribute('aria-pressed', String(m.fb === 'up')); down.setAttribute('aria-pressed', String(m.fb === 'down')); };
    paint();
    if (m.fb === 'up' || m.fbDone) status.textContent = 'Thanks for your feedback';
    up.addEventListener('click', () => rate(s, m, 'up', row, body, paint, status));
    down.addEventListener('click', () => rate(s, m, 'down', row, body, paint, status));
    row.append(el('span', 'as-act-sep'), up, down, status);
  }
  if (m.question && (m.failed || m.reply?.intent?.startsWith('ai'))) {
    const retry = iconButton('Retry', ICON.retry, 'as-act');
    retry.addEventListener('click', () => { if (s.busy) return; const i = s.msgs.indexOf(m); if (i >= 0) { stopSpeaking(); s.msgs.splice(i - 1, 2); rerender(s); ask(s, m.question!); } });
    row.append(retry);
  }
  return row;
}

function submitRating(s: State, m: Msg, body: HTMLElement, extra: { reason?: Reason; comment?: string } = {}): Promise<boolean> {
  m.fid ??= newSubmissionId();
  return sendFeedback(s.feedback, { submissionId: m.fid, rating: m.fb!, question: m.question!, answer: ratedAnswer(m, body), intent: m.reply?.intent, lang: langOf(m), ...extra });
}

function rate(s: State, m: Msg, rating: Rating, row: HTMLElement, body: HTMLElement, paint: () => void, status: HTMLElement) {
  const form = row.nextElementSibling?.classList.contains('as-fb') ? row.nextElementSibling as HTMLElement : null;
  if (m.fb === rating) {
    // Pressing "Not helpful" again reopens the details form until it was sent; otherwise nothing changes.
    if (rating === 'down' && !m.fbDone && !form) openFeedbackForm(s, m, row, body, status);
    return;
  }
  m.fb = rating;
  m.fbDone = rating === 'up';
  save(s);
  paint();
  track('assistant_feedback', { rating, intent: m.reply?.intent ?? '' });
  status.textContent = '';
  // The rating is recorded right away; details for "not helpful" update the same record.
  void submitRating(s, m, body).then(ok => { if (!ok) status.textContent = 'Feedback couldn’t be sent'; });
  if (rating === 'up') { form?.remove(); status.textContent = 'Thanks for your feedback'; announce(s, 'Thanks for your feedback.'); }
  else if (!form) openFeedbackForm(s, m, row, body, status);
}

function openFeedbackForm(s: State, m: Msg, row: HTMLElement, body: HTMLElement, status: HTMLElement) {
  const box = el('div', 'as-fb');
  box.setAttribute('role', 'group');
  const titleId = 'as-fbt-' + Math.random().toString(36).slice(2, 8);
  box.setAttribute('aria-labelledby', titleId);
  const title = el('p', 'as-fb-title', 'What could be better?');
  title.id = titleId;
  let reason: Reason | undefined;
  const reasons = el('div', 'as-fb-reasons');
  const btns = REASONS.map(r => {
    const b = el('button', 'as-fb-reason', r.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      reason = reason === r.id ? undefined : r.id;
      btns.forEach(x => x.setAttribute('aria-pressed', String(x === b && reason === r.id)));
    });
    return b;
  });
  reasons.append(...btns);
  const ta = el('textarea', 'as-fb-text');
  ta.rows = 3; ta.maxLength = MAX_COMMENT;
  ta.placeholder = 'Add a comment (optional)';
  ta.setAttribute('aria-label', 'Comment (optional)');
  const count = el('span', 'as-fb-count', `0/${MAX_COMMENT}`);
  ta.addEventListener('input', () => { count.textContent = `${ta.value.length}/${MAX_COMMENT}`; });
  const cancel = el('button', 'as-fb-btn', 'Cancel');
  cancel.type = 'button';
  const sendBtn = el('button', 'as-fb-btn is-primary', 'Send feedback');
  sendBtn.type = 'button';
  const foot = el('div', 'as-fb-foot');
  foot.append(count, cancel, sendBtn);
  box.append(title, reasons, ta, foot);
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); box.remove(); row.querySelector<HTMLButtonElement>('.as-rate[aria-pressed="true"]')?.focus(); } });
  cancel.addEventListener('click', () => { box.remove(); status.textContent = 'Thanks for your feedback'; row.querySelector<HTMLButtonElement>('.as-rate[aria-pressed="true"]')?.focus(); });
  sendBtn.addEventListener('click', async () => {
    if (!reason && !ta.value.trim()) { box.remove(); status.textContent = 'Thanks for your feedback'; return; }
    sendBtn.disabled = true; sendBtn.textContent = 'Sending…';
    const ok = await submitRating(s, m, body, { reason, comment: ta.value });
    if (ok) {
      m.fbDone = true; save(s);
      box.remove();
      status.textContent = 'Thanks for your feedback';
      announce(s, 'Thanks. Your feedback was sent.');
      row.querySelector<HTMLButtonElement>('.as-rate[aria-pressed="true"]')?.focus();
    } else {
      sendBtn.disabled = false; sendBtn.textContent = 'Try again';
      announce(s, 'Feedback couldn’t be sent. Please try again.');
    }
  });
  row.after(box);
  btns[0].focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest' });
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
  if (!opts.streaming && (r.markdown || m.failed || m.question)) box.append(actions(s, m, body));
}

function addUser(s: State, text: string, persist = true) {
  const m: Msg = { role: 'user', text };
  const node = el('div', 'as-msg as-user', text);
  node.dir = dirOf(text);
  s.log.append(node);
  if (persist) { s.msgs.push(m); save(s); }
  scroll(s);
}

function addBot(s: State, reply: Reply, question?: string, persist = true, failed = false, existing?: Msg): { box: HTMLElement; m: Msg } {
  const m: Msg = existing ?? { role: 'bot', text: reply.markdown ? plainAnswer(reply.markdown) : reply.text, reply, question, failed };
  const box = el('div', 'as-msg as-bot');
  box.dataset.intent = reply.intent;
  fillBot(s, box, m);
  s.log.append(box);
  if (persist) { s.msgs.push(m); save(s); }
  setChips(s, reply.suggestions ?? []);
  reveal(s, box);
  return { box, m };
}

function setChips(s: State, items: string[]) {
  s.chips.replaceChildren();
  const list = items.slice(0, 4);
  const wrap = s.chips.parentElement as HTMLElement;
  wrap.hidden = !list.length;
  expandChips(s, false); // new suggestions start as one row
  if (!list.length) return;
  // One compact row that scrolls sideways; the button at its end shows them all (see expandChips).
  list.forEach(q => {
    const b = el('button', 'as-chip', q);
    b.type = 'button';
    b.title = q;
    b.addEventListener('click', () => ask(s, q));
    s.chips.append(b);
  });
  s.chips.scrollLeft = 0;
  requestAnimationFrame(() => fadeChips(s));
}

/** Shows every suggestion (wrapped onto several lines) or goes back to the single scrolling row. */
function expandChips(s: State, open: boolean) {
  const wrap = s.chips.parentElement as HTMLElement;
  wrap.classList.toggle('is-expanded', open);
  const b = s.chipsMore;
  b.setAttribute('aria-expanded', String(open));
  setLabel(b, open ? 'Show fewer suggestions' : 'Show all suggestions');
  b.replaceChildren(icon(open ? ICON.chevronUp : ICON.chevronDown, 16));
  if (!open) s.chips.scrollLeft = 0;
  fadeChips(s);
}

/** Fades the row's edge(s) where more suggestions are hidden, and offers "show all" only when some are. */
function fadeChips(s: State) {
  const c = s.chips;
  const open = c.parentElement?.classList.contains('is-expanded') ?? false;
  const max = open ? 0 : c.scrollWidth - c.clientWidth;
  c.classList.toggle('has-more-end', max > 2 && c.scrollLeft < max - 2);
  c.classList.toggle('has-more-start', max > 2 && c.scrollLeft > 2);
  s.chipsMore.hidden = !open && max <= 2;
}

function rerender(s: State) {
  s.log.replaceChildren();
  for (const m of s.msgs) m.role === 'user' ? addUser(s, m.text, false) : m.reply && addBot(s, m.reply, m.question, false, m.failed, m);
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
  stopSpeaking();
  s.userScrolled = false;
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
  const paint = () => { frame = 0; fillBot(s, box, m, { streaming: true }); box.prepend(statusEl); reveal(s, box); };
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
  reveal(s, box);
  s.input.focus({ preventScroll: true });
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
  box.classList.add('is-greeting');
  if (generic) {
    const grid = el('div', 'as-actions-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Suggested topics');
    PRIMARY_ACTIONS.forEach((a, i) => {
      const b = el('button', 'as-action');
      b.type = 'button';
      const ico = el('span', 'as-action-ico');
      ico.append(icon(ACTION_ICONS[i] ?? ICON.arrow, 16));
      const txt = el('span', 'as-action-txt');
      txt.append(el('span', 'as-action-label', a.label));
      if (ACTION_HINTS[i]) txt.append(el('span', 'as-action-hint', ACTION_HINTS[i]));
      b.append(ico, txt);
      b.addEventListener('click', () => ask(s, a.q));
      grid.append(b);
    });
    box.append(grid);
  }
}

function setListening(s: State, on: boolean) {
  s.listening = on;
  s.form.classList.toggle('is-listening', on);
  if (!s.mic) return;
  s.mic.setAttribute('aria-pressed', String(on));
  setLabel(s.mic, on ? 'Stop voice input' : 'Ask by voice');
  s.input.placeholder = on ? 'Listening…' : PLACEHOLDER;
  if (!on) s.stopDictation = null;
}
function voiceHint(s: State, text: string) {
  window.clearTimeout(s.hintTimer);
  s.input.placeholder = text;
  announce(s, text);
  s.hintTimer = window.setTimeout(() => { if (!s.listening) s.input.placeholder = PLACEHOLDER; }, 5000);
}
function toggleDictation(s: State) {
  if (s.listening) { s.stopDictation?.(); return; }
  stopSpeaking();
  const before = s.input.value.trim();
  const nav = navigator.language || 'en-US';
  const lang = hasArabic(before) ? 'ar-SA' : nav;
  s.stopDictation = startDictation(lang, {
    onText: text => { s.input.value = (before ? before + ' ' : '') + text; autosize(s.input); },
    onEnd: finalText => {
      setListening(s, false);
      if (finalText && !s.busy) { track('assistant_voice_question'); ask(s, s.input.value); }
      else s.input.focus();
    },
    onError: msg => { setListening(s, false); voiceHint(s, msg); },
  });
  if (s.stopDictation) { setListening(s, true); announce(s, 'Listening. Speak your question.'); }
}

function close(s: State) {
  s.busy?.abort();
  cancelDictation();
  stopSpeaking();
  s.panel.hidden = true;
  s.launcher.hidden = false;
  s.launcher.setAttribute('aria-expanded', 'false');
  s.launcher.focus();
}

function autosize(t: HTMLTextAreaElement) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 132) + 'px'; t.style.overflowY = t.scrollHeight > 132 ? 'auto' : 'hidden'; }

const PLACEHOLDER = 'Ask Voilà a question…';

function build(root: HTMLElement, launcher: HTMLButtonElement): State {
  const name = root.dataset.name || 'Voilà';
  const api = (root.dataset.api || '').trim();
  const feedbackApi = (root.dataset.feedback || '').trim();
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
    copy.setAttribute('viewBox', '30 4 140 140'); // the whole head, antenna included
    avatar.append(copy);
    avatar.innerHTML = avatar.innerHTML.replace(/wvg-/g, 'wvg-av-'); // cloned static launcher SVG; ids renamed to stay unique
  }
  avatar.setAttribute('aria-hidden', 'true');
  const titles = el('div', 'as-titles');
  const title = el('h2', 'as-title', name);
  title.id = 'as-title';
  titles.append(title, el('p', 'as-sub', 'AI technical assistant'));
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
  chips.id = 'as-chips';
  const sugg = el('div', 'as-sugg');
  sugg.hidden = true;
  const chipsMore = iconButton('Show all suggestions', ICON.chevronDown, 'as-chips-more');
  chipsMore.setAttribute('aria-controls', chips.id);
  chipsMore.setAttribute('aria-expanded', 'false');
  chipsMore.hidden = true;
  sugg.append(chips, chipsMore);
  const foot = el('div', 'as-foot');
  const form = el('form', 'as-form');
  const label = el('label', 'as-sr', 'Ask a question');
  label.htmlFor = 'as-input';
  const input = el('textarea', 'as-input');
  input.id = 'as-input'; input.rows = 1; input.maxLength = MAX_INPUT; input.autocomplete = 'off'; input.placeholder = PLACEHOLDER;
  input.setAttribute('enterkeyhint', 'send');
  const mic = canDictate ? iconButton('Ask by voice', ICON.mic, 'as-mic') : null;
  mic?.setAttribute('aria-pressed', 'false');
  const send = iconButton('Send question', ICON.send, 'as-send');
  send.type = 'submit';
  form.append(label, input, ...(mic ? [mic] : []), send);
  const note = el('p', 'as-note');
  note.append(api ? 'Voilà uses AI and can make mistakes. ' : 'Answers come from this website’s content. ');
  const privacy = el('a', '', 'Privacy');
  privacy.href = (root.dataset.privacy || '/privacy/') + '#voila';
  note.append(privacy);
  foot.append(form, note);
  body.append(log, sugg, foot, live);
  panel.append(head, body);
  root.append(panel);

  const s: State = { root, launcher, panel, log, chips, chipsMore, live, input, send, minBtn, wideBtn, index: null, local: new LocalProvider(() => (knowledge ??= fetch(root.dataset.knowledge || '/voila/search.json', { credentials: 'omit' }).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(loadIndex))), api, feedback: feedbackApi, busy: null, msgs: [], lastIntent: '', form, mic, listening: false, stopDictation: null, hintTimer: 0, userScrolled: false };
  // Scrolling by wheel, touch or keyboard means the visitor is reading: don't move the view under them.
  const manual = () => { s.userScrolled = true; };
  log.addEventListener('wheel', manual, { passive: true });
  log.addEventListener('touchmove', manual, { passive: true });
  log.addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) manual(); });
  // Suggestions row: a plain mouse wheel scrolls it sideways; the edge fades follow the position and panel size.
  chips.addEventListener('scroll', () => fadeChips(s), { passive: true });
  chipsMore.addEventListener('click', () => expandChips(s, chipsMore.getAttribute('aria-expanded') !== 'true'));
  chips.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || chips.scrollWidth <= chips.clientWidth) return;
    e.preventDefault();
    chips.scrollLeft += e.deltaY;
  }, { passive: false });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fadeChips(s)).observe(chips);

  form.addEventListener('submit', e => { e.preventDefault(); ask(s, input.value); });
  send.addEventListener('click', e => { if (s.busy) { e.preventDefault(); s.busy.abort(); } });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!s.busy) ask(s, input.value); } });
  input.addEventListener('input', () => autosize(input));
  mic?.addEventListener('click', () => toggleDictation(s));
  resetBtn.addEventListener('click', () => {
    s.busy?.abort();
    cancelDictation();
    stopSpeaking();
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
  // A fresh conversation starts at the greeting; a restored one at the beginning of the last answer.
  const last = s.log.lastElementChild as HTMLElement | null;
  if (!s.msgs.length) s.log.scrollTop = 0;
  else if (last?.classList.contains('as-bot')) { s.userScrolled = false; reveal(s, last); }
  else scroll(s);
  s.input.focus();
}
