// Browser side of the Website Engagement System. One module drives every engagement element on a page:
//   [data-eng-bar]         article/tool page counters + Love toggle; registers the page view
//   [data-eng-counts]      read-only counters on cards (one batched request per page; never counts a view)
//   [data-eng-discussion]  comments (approved only), comment form with Turnstile, replies and reports
//   [data-eng-consent]     visitor-statistics choice on the Privacy page
//   [data-eng-total]       site-wide views total (Home): baselines + live views of every article and tool
// Views earned before this site counted them come from data-eng-base-views (src/data/view-baselines.ts) and are
// added to the live count when shown; the service itself only stores views counted here.
// Failures are silent for counters (the elements simply stay hidden) and explained in words for comments.

type Stats = { views: number; loves: number; comments: number };
type Comment = { id: string; parentId: string | null; name: string; body: string; isAuthor: boolean; publishedAt: string };

// Two independent random identifiers, never derived from each other and never sent together:
//   REACTION_KEY  functional: created only when this browser presses Love or reports a comment, so a Love can be
//                 undone and counted once. Never sent with page views; not used for statistics.
//   VISITOR_KEY   optional analytics: created only after the visitor allows visitor statistics (and no GPC/DNT
//                 signal), sent only with page views, and deleted as soon as the choice is switched off.
// View counting itself needs neither: every page opening is counted with a one-off event id.
const REACTION_KEY = 'eng-reaction-id';
const VISITOR_KEY = 'eng-visitor-id';
const CONSENT_KEY = 'eng-visitor-stats';  // 'yes' | 'no'

// ---------- storage (every access guarded: storage can be blocked or unavailable) ----------
const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)));

function storedId(key: string, create: boolean): string | null {
  const v = store.get(key);
  if (v && UUID_RE.test(v)) return v;
  if (!create) return null;
  const id = uuid();
  store.set(key, id);
  return store.get(key) === id ? id : null;
}
/** Functional identifier for Love and reports only. */
const reactionId = (create: boolean) => storedId(REACTION_KEY, create);

const privacySignal = () => (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true || navigator.doNotTrack === '1';
export const visitorStatsAllowed = () => store.get(CONSENT_KEY) === 'yes' && !privacySignal();
/** Analytics identifier: exists only while visitor statistics are allowed; removed otherwise. */
function visitorId(): string | null {
  if (!visitorStatsAllowed()) { store.del(VISITOR_KEY); return null; }
  return storedId(VISITOR_KEY, true);
}

// ---------- API ----------
let apiBase = '';
class ApiError extends Error { constructor(public status: number, public data: any) { super(data?.message || `HTTP ${status}`); } }

async function api<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(apiBase + path, {
      ...init, signal: ctl.signal, credentials: 'omit', mode: 'cors',
      headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers || {}) } : init.headers,
    });
    let data: any = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) throw new ApiError(res.status, data);
    return data as T;
  } finally { clearTimeout(timer); }
}
const retriable = (e: unknown) => !(e instanceof ApiError) || e.status >= 500 || e.status === 429;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---------- formatting ----------
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en');
/** Exact below 10,000 (1,468), compact above (12.4K) so counters stay narrow. */
const short = (n: number) => (n < 10_000 ? full : compact).format(n);
const plural = (n: number, one: string, many: string) => `${full.format(n)} ${n === 1 ? one : many}`;

// Visible numbers are short (1,468 or 12.4K) and aria-hidden; a visually hidden sibling carries the full wording.
function paintCounts(root: Element, s: Stats) {
  const words: Record<keyof Stats, [string, string]> = { views: ['view', 'views'], loves: ['love', 'loves'], comments: ['comment', 'comments'] };
  for (const k of Object.keys(words) as (keyof Stats)[]) {
    root.querySelectorAll<HTMLElement>(`[data-eng-n="${k}"]`).forEach(el => { el.textContent = short(s[k]); });
    root.querySelectorAll<HTMLElement>(`[data-eng-sr="${k}"]`).forEach(el => { el.textContent = plural(s[k], ...words[k]); });
  }
  root.querySelectorAll<HTMLButtonElement>('button[data-eng-love]').forEach(updateLoveLabel);
}

// The button's name is the action ("Love this article" / "Remove Love"); its pressed state is aria-pressed, and the
// current total ("12 loves") is its description (aria-describedby -> the bar's visually hidden loves count).
function updateLoveLabel(btn: HTMLButtonElement) {
  const on = btn.getAttribute('aria-pressed') === 'true';
  const what = btn.closest<HTMLElement>('[data-content-id]')?.dataset.contentId?.startsWith('tool:') ? 'tool' : 'article';
  const label = on ? 'Remove Love' : `Love this ${what}`;
  btn.setAttribute('aria-label', label);
  btn.title = label;
}

// ---------- page views ----------
declare global { interface Window { __engViews?: Record<string, { eventId: string; sent: boolean }> } }

/** Resolves when the page is really being shown: not prerendered, and visible at least once. */
function whenShown(): Promise<void> {
  return new Promise(resolve => {
    const doc = document as Document & { prerendering?: boolean };
    const checkVisible = () => {
      if (document.visibilityState === 'visible') return resolve();
      const on = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', on); resolve(); } };
      document.addEventListener('visibilitychange', on);
    };
    if (doc.prerendering) document.addEventListener('prerenderingchange', checkVisible, { once: true });
    else checkVisible();
  });
}

async function registerView(contentId: string): Promise<Stats | null> {
  if (navigator.webdriver) return null; // automated browsers are not counted
  // One event id per page opening, kept for this document only. Re-running the component code (or a retry) reuses
  // it; a new page load creates a new one. The server stores each id once.
  const views = (window.__engViews ??= {});
  const entry = (views[contentId] ??= { eventId: uuid(), sent: false });
  if (entry.sent) return null;
  entry.sent = true;
  await whenShown();
  const vid = visitorId(); // only present while visitor statistics are allowed; counting never depends on it
  const body = JSON.stringify({ contentId, eventId: entry.eventId, ...(vid ? { visitorId: vid } : {}) });
  for (const delay of [0, 1500, 5000]) {
    if (delay) await wait(delay);
    try {
      const r = await api<{ counted: boolean; stats: Stats }>('/v1/views', { method: 'POST', body, keepalive: true });
      return r.stats;
    } catch (e) { if (!retriable(e)) return null; }
  }
  return null;
}

async function fetchStats(ids: string[]): Promise<Record<string, Stats>> {
  const out: Record<string, Stats> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const r = await api<{ stats: Record<string, Stats> }>(`/v1/stats?ids=${encodeURIComponent(chunk.join(','))}`);
    Object.assign(out, r.stats);
  }
  return out;
}

/** Adds the element's earlier views (data-eng-base-views) to the live count. */
function withBase(el: HTMLElement, s: Stats): Stats {
  const base = Number(el.dataset.engBaseViews) || 0;
  return base > 0 ? { ...s, views: s.views + base } : s;
}

// ---------- page bar (counters + Love) ----------
async function initBar(bar: HTMLElement) {
  const contentId = bar.dataset.contentId!;
  let stats = bar.dataset.track === 'true' ? await registerView(contentId) : null;
  try { if (!stats) stats = (await fetchStats([contentId]))[contentId] ?? null; } catch { stats = null; }
  if (!stats) return; // stay hidden
  stats = withBase(bar, stats);
  paintCounts(bar, stats);
  bar.hidden = false;
  const love = bar.querySelector<HTMLButtonElement>('button[data-eng-love]');
  if (!love) return;
  const id = reactionId(false);
  if (id) {
    try {
      const r = await api<{ loved: boolean }>('/v1/reactions/state', { method: 'POST', body: JSON.stringify({ contentId, browserId: id }) });
      love.setAttribute('aria-pressed', String(r.loved));
    } catch { /* keep default */ }
  }
  updateLoveLabel(love);
  let busy = false;
  love.addEventListener('click', async () => {
    if (busy) return;
    const bid = reactionId(true);
    const note = bar.querySelector<HTMLElement>('[data-eng-note]');
    if (!bid) { if (note) note.textContent = 'Love needs browser storage, which is blocked here.'; return; }
    busy = true;
    const next = love.getAttribute('aria-pressed') !== 'true';
    const before = stats!.loves;
    love.setAttribute('aria-pressed', String(next));
    stats = { ...stats!, loves: Math.max(0, before + (next ? 1 : -1)) };
    paintCounts(bar, stats);
    try {
      const r = await api<{ loved: boolean; loves: number }>('/v1/reactions/love', { method: 'PUT', body: JSON.stringify({ contentId, browserId: bid, active: next }) });
      stats = { ...stats, loves: r.loves };
      love.setAttribute('aria-pressed', String(r.loved));
      if (note) note.textContent = '';
    } catch (e) {
      love.setAttribute('aria-pressed', String(!next));
      stats = { ...stats, loves: before };
      if (note) note.textContent = e instanceof ApiError && e.status === 429 ? 'Too many changes. Please try again later.' : 'Could not save your Love. Please try again.';
    }
    paintCounts(bar, stats);
    busy = false;
  });
}

// ---------- cards ----------
async function initCards(els: HTMLElement[]) {
  const ids = [...new Set(els.map(el => el.dataset.contentId!).filter(Boolean))];
  if (!ids.length) return;
  let stats: Record<string, Stats>;
  try { stats = await fetchStats(ids); } catch { return; }
  for (const el of els) {
    const s = stats[el.dataset.contentId!];
    if (!s) continue;
    paintCounts(el, withBase(el, s));
    el.hidden = false;
  }
}

// ---------- site-wide total (Home) ----------
// The number is rendered at build time (sum of the baselines), then replaced with baselines + live views, and
// refreshed while the page stays open and visible. Failures keep the last number shown.
async function initTotal(el: HTMLElement) {
  const ids = (el.dataset.engIds || '').split(',').filter(Boolean);
  const base = Number(el.dataset.engBase) || 0;
  if (!ids.length) return;
  let shown = Number((el.textContent || '').replace(/[^0-9]/g, '')) || base;
  const paint = (n: number) => {
    if (n === shown) return;
    const from = shown, start = performance.now(), dur = 900;
    shown = n;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || n < from) { el.textContent = full.format(n); return; }
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = full.format(Math.round(from + (n - from) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const refresh = async () => {
    try {
      const stats = await fetchStats(ids);
      paint(base + Object.values(stats).reduce((a, s) => a + (s?.views || 0), 0));
    } catch { /* keep the last number */ }
  };
  await refresh();
  const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 120_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  window.addEventListener('pagehide', () => window.clearInterval(timer), { once: true });
}

// ---------- discussion ----------
let turnstileLoading: Promise<void> | null = null;
declare global { interface Window { turnstile?: any } }
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return (turnstileLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { turnstileLoading = null; reject(new Error('turnstile')); };
    document.head.append(s);
  }));
}

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: (Node | string | null)[]) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k === 'class' ? (n.className = v) : k === 'text' ? (n.textContent = v) : n.setAttribute(k, v);
  for (const k of kids) if (k !== null) n.append(k);
  return n;
}

function initDiscussion(root: HTMLElement) {
  const contentId = root.dataset.contentId!;
  const siteKey = root.dataset.sitekey || '';
  const list = root.querySelector<HTMLElement>('[data-eng-list]')!;
  const countEl = root.querySelector<HTMLElement>('[data-eng-ccount]');
  const form = root.querySelector<HTMLFormElement>('form[data-eng-form]');
  const status = root.querySelector<HTMLElement>('[data-eng-status]')!;
  const replyBox = root.querySelector<HTMLElement>('[data-eng-replying]')!;
  const thanks = root.querySelector<HTMLDialogElement>('dialog[data-eng-thanks]');
  let parentId: string | null = null;
  // Confirmation pop-up after a successful submission. A modal <dialog> traps focus, closes with Esc or "Got it" (or a
  // click on the backdrop), and focus returns to where it was. Without <dialog> support the status line still says it.
  let thanksReturn: HTMLElement | null = null;
  if (thanks) {
    thanks.addEventListener('click', e => { if (e.target === thanks) thanks.close(); });
    thanks.addEventListener('close', () => { (thanksReturn?.isConnected ? thanksReturn : form?.querySelector<HTMLElement>('textarea'))?.focus(); thanksReturn = null; });
  }
  const showThanks = (returnTo: HTMLElement | null) => {
    if (!thanks || typeof thanks.showModal !== 'function' || thanks.open) return;
    thanksReturn = returnTo;
    try { thanks.showModal(); thanks.querySelector<HTMLElement>('[data-eng-thanks-close]')?.focus(); } catch { /* status line remains */ }
  };

  const renderComment = (c: Comment, replies: Comment[]) => {
    const head = el('div', { class: 'eng-c-head' },
      el('span', { class: 'eng-c-name', text: c.name }),
      c.isAuthor ? el('span', { class: 'eng-badge', text: 'Author' }) : null,
      el('time', { class: 'eng-c-date', datetime: c.publishedAt, text: dateFmt.format(new Date(c.publishedAt)) }));
    const body = el('p', { class: 'eng-c-body', text: c.body });
    const actions = el('div', { class: 'eng-c-actions' });
    if (form) {
      const reply = el('button', { type: 'button', class: 'eng-link', text: 'Reply', 'aria-label': `Reply to ${c.name}` });
      reply.addEventListener('click', () => startReply(c, reply));
      actions.append(reply);
    }
    if (!c.isAuthor) {
      const report = el('button', { type: 'button', class: 'eng-link eng-muted', text: 'Report', 'aria-label': `Report comment by ${c.name}`, 'aria-expanded': 'false' });
      report.addEventListener('click', () => openReport(item, report, c));
      actions.append(report);
    }
    const item = el('li', { class: 'eng-c' + (c.isAuthor ? ' is-author' : ''), id: `comment-${c.id}` },
      el('article', { 'aria-label': `Comment by ${c.name}` }, head, body, actions));
    if (replies.length) item.append(el('ul', { class: 'eng-replies', 'aria-label': `Replies to ${c.name}` }, ...replies.map(r => renderComment(r, []))));
    return item;
  };

  async function load() {
    try {
      const r = await api<{ comments: Comment[]; count: number }>(`/v1/comments?contentId=${encodeURIComponent(contentId)}`);
      const top = r.comments.filter(c => !c.parentId);
      const kids = (id: string) => r.comments.filter(c => c.parentId === id);
      if (countEl) countEl.textContent = r.count ? `(${full.format(r.count)})` : '';
      list.replaceChildren(...(top.length ? top.map(c => renderComment(c, kids(c.id))) : [el('li', { class: 'eng-empty', text: 'Be the first to share your thoughts.' })]));
    } catch {
      list.replaceChildren(el('li', { class: 'eng-empty', text: 'Comments could not be loaded right now. Please try again later.' }));
    }
    list.setAttribute('aria-busy', 'false');
  }

  function openReport(item: HTMLElement, btn: HTMLButtonElement, c: Comment) {
    const existing = item.querySelector('.eng-report');
    if (existing) { existing.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    btn.setAttribute('aria-expanded', 'true');
    const select = el('select', { 'aria-label': 'Reason for reporting' },
      el('option', { value: 'spam', text: 'Spam or advertising' }), el('option', { value: 'abuse', text: 'Abusive or harmful' }),
      el('option', { value: 'off-topic', text: 'Off-topic' }), el('option', { value: 'other', text: 'Something else' }));
    const send = el('button', { type: 'button', class: 'eng-btn-sm', text: 'Send report' });
    const msg = el('span', { class: 'eng-report-msg', role: 'status' });
    const box = el('div', { class: 'eng-report' }, select, send, msg);
    send.addEventListener('click', async () => {
      send.setAttribute('disabled', '');
      try {
        await api('/v1/comments/' + encodeURIComponent(c.id) + '/report', { method: 'POST', body: JSON.stringify({ reason: (select as HTMLSelectElement).value, browserId: reactionId(true) }) });
        box.replaceChildren(el('span', { class: 'eng-report-msg', role: 'status', text: 'Thanks. The report was sent for review.' }));
      } catch (e) {
        msg.textContent = e instanceof ApiError && e.status === 429 ? 'Too many reports. Please try again later.' : 'Could not send the report. Please try again.';
        send.removeAttribute('disabled');
      }
    });
    item.querySelector('article')!.append(box);
    (select as HTMLSelectElement).focus();
  }

  function startReply(c: Comment, from: HTMLElement) {
    if (!form) return;
    parentId = c.id;
    replyBox.replaceChildren(el('span', { text: `Replying to ${c.name}` }));
    const cancel = el('button', { type: 'button', class: 'eng-link', text: 'Cancel reply' });
    // Cancelling returns focus to the Reply button that started it, so keyboard users keep their place.
    cancel.addEventListener('click', () => { parentId = null; replyBox.hidden = true; replyBox.replaceChildren(); if (from.isConnected) from.focus(); });
    replyBox.append(cancel);
    replyBox.hidden = false;
    form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    form.querySelector<HTMLTextAreaElement>('textarea')!.focus({ preventScroll: true });
  }

  // Load comments when the section approaches the viewport (most readers never scroll that far).
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io!.disconnect(); load(); } }, { rootMargin: '600px' }) : null;
  io ? io.observe(root) : load();

  if (!form) return;
  if (!siteKey) {
    form.replaceWith(el('p', { class: 'eng-closed', text: 'Commenting is temporarily unavailable.' }));
    return;
  }
  const name = form.querySelector<HTMLInputElement>('input[name="displayName"]')!;
  const text = form.querySelector<HTMLTextAreaElement>('textarea[name="body"]')!;
  const counter = form.querySelector<HTMLElement>('[data-eng-counter]');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const widgetBox = form.querySelector<HTMLElement>('[data-eng-turnstile]')!;
  let widgetId: string | null = null;
  let token = '';
  let submissionId = uuid();
  let sending = false;
  let checkFailed = false; // the widget reported an error or timeout since the last attempt
  let tokenWaiters: (() => void)[] = [];
  const wake = () => { tokenWaiters.forEach(f => f()); tokenWaiters = []; };
  const setToken = (t: string) => { token = t; if (t) { checkFailed = false; wake(); } };
  /** Resolves when the spam check has produced a token, or after timeoutMs (then token is still ''). */
  const waitForToken = (timeoutMs: number) => token ? Promise.resolve() :
    new Promise<void>(resolve => { const t = setTimeout(resolve, timeoutMs); tokenWaiters.push(() => { clearTimeout(t); resolve(); }); });
  const MSG = {
    checkLoad: 'The spam check could not load. Check your connection, allow challenges.cloudflare.com in any content blocker, then reload the page.',
    checkFailed: 'The spam check could not be completed. Please try posting again. If this keeps happening, reload the page.',
    checkSlow: 'The spam check is taking longer than usual. Please wait a moment, then select Post Comment again.',
    checkDown: 'The spam check is temporarily unavailable. Please try again in a few minutes.',
    generic: 'Your comment could not be sent. Please check your connection and try again.',
  };

  text.addEventListener('input', () => { if (counter) counter.textContent = `${[...text.value].length} / 2000`; submissionId = uuid(); });
  name.addEventListener('input', () => { submissionId = uuid(); });

  const ensureWidget = async () => {
    if (widgetId !== null) return;
    try {
      await loadTurnstile();
      if (widgetId !== null) return;
      widgetId = window.turnstile.render(widgetBox, {
        sitekey: siteKey, action: 'comment', size: 'flexible', appearance: 'interaction-only',
        theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
        callback: (t: string) => { setToken(t); if (status.dataset.kind === 'check') status.textContent = ''; },
        'expired-callback': () => { setToken(''); }, // Turnstile refreshes it automatically
        'timeout-callback': () => { setToken(''); checkFailed = true; wake(); if (!sending) say(MSG.checkFailed, 'check'); },
        'error-callback': () => { setToken(''); checkFailed = true; wake(); if (!sending) say(MSG.checkFailed, 'check'); return true; },
      });
    } catch { say(MSG.checkLoad, 'check'); }
  };
  form.addEventListener('focusin', ensureWidget, { once: true });
  new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); ensureWidget(); } }, { rootMargin: '200px' }).observe(form);

  /** Status line under the form (role=status, announced). kind marks spam-check messages so a later token clears them. */
  function say(msg: string, kind = '') { status.textContent = msg; status.dataset.kind = kind; }
  const label = submit.textContent || 'Post Comment';
  const setBusy = (on: boolean, what = 'Posting…') => {
    sending = on;
    submit.disabled = on;
    submit.textContent = on ? what : label;
    form.setAttribute('aria-busy', String(on));
  };
  /** Plain-language message for an API error (codes from engagement/src/public.ts and turnstile.ts; not changed). */
  const explain = (e: unknown) => {
    if (!(e instanceof ApiError)) return MSG.generic;
    const code = e.data?.error;
    if (code === 'verification_required' || code === 'verification_failed') return MSG.checkFailed;
    if (code === 'verification_unavailable' || code === 'not_configured') return MSG.checkDown;
    if (code === 'rate_limited' || code === 'invalid_parent') return e.data.message;
    if (code === 'automated') return 'This comment could not be accepted from this browser. Please try a different browser.';
    return e.status >= 500 ? 'The comment service is temporarily unavailable. Please try again in a few minutes.' : MSG.generic;
  };

  const fieldError = (input: HTMLElement, msg: string) => {
    const id = input.getAttribute('aria-describedby')?.split(' ').find(x => x.endsWith('-err'));
    const box = id ? document.getElementById(id) : null;
    if (box) box.textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (sending) return; // one submission at a time (Enter or repeated clicks while posting)
    fieldError(name, ''); fieldError(text, ''); say('');
    const n = name.value.trim(), b = text.value.trim();
    let bad: HTMLElement | null = null;
    if ([...n].length < 2 || [...n].length > 50) { fieldError(name, 'Enter a name between 2 and 50 characters.'); bad = name; }
    if ([...b].length < 2 || [...b].length > 2000) { fieldError(text, 'Enter a comment between 2 and 2000 characters.'); bad ??= text; }
    if (bad) { bad.focus(); return; }
    setBusy(true, 'Checking…');
    await ensureWidget();
    if (!token) {
      if (widgetId === null) { setBusy(false); say(MSG.checkLoad, 'check'); return; }
      // After an earlier error, ask the widget for a fresh attempt instead of waiting on a failed one.
      if (checkFailed) { checkFailed = false; try { window.turnstile.reset(widgetId); } catch { /* ignore */ } }
      say('Running a quick spam check…', 'check');
      await waitForToken(15000);
      if (!token) { setBusy(false); say(checkFailed ? MSG.checkFailed : MSG.checkSlow, 'check'); return; }
    }
    setBusy(true);
    say('Posting your comment…');
    const honeypot = form.querySelector<HTMLInputElement>('input[name="website"]')?.value ?? '';
    const payload = JSON.stringify({ contentId, parentId, displayName: n, body: b, turnstileToken: token, submissionId, website: honeypot });
    try {
      let done = false, last: unknown = null;
      for (const delay of [0, 1500]) {
        if (delay) await wait(delay);
        try { await api('/v1/comments', { method: 'POST', body: payload }); done = true; break; }
        catch (e) { last = e; if (!retriable(e) || (e instanceof ApiError && e.status === 429)) throw e; }
      }
      if (!done) throw last ?? new Error('network'); // keep the last error so the message can explain it
      text.value = ''; if (counter) counter.textContent = '0 / 2000';
      parentId = null; replyBox.hidden = true; replyBox.replaceChildren();
      submissionId = uuid();
      say('Your comment has been submitted for review.');
      showThanks(submit);
    } catch (e) {
      if (e instanceof ApiError && e.status === 422 && e.data?.fields) {
        say('');
        if (e.data.fields.displayName) fieldError(name, e.data.fields.displayName);
        if (e.data.fields.body) fieldError(text, e.data.fields.body);
        (e.data.fields.displayName ? name : text).focus();
      } else say(explain(e));
    } finally {
      setToken('');
      if (widgetId !== null) try { window.turnstile.reset(widgetId); } catch { /* ignore */ }
      setBusy(false);
    }
  });
}

// ---------- privacy choice ----------
function initConsent(box: HTMLElement) {
  const input = box.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const msg = box.querySelector<HTMLElement>('[data-eng-consent-msg]')!;
  const clear = box.querySelector<HTMLButtonElement>('[data-eng-clear]');
  const paint = () => {
    input.checked = visitorStatsAllowed();
    if (privacySignal()) { input.disabled = true; msg.textContent = 'Your browser sends a privacy signal (Global Privacy Control or Do Not Track), so visitor statistics stay off.'; }
  };
  paint();
  box.hidden = false;
  input.addEventListener('change', () => {
    store.set(CONSENT_KEY, input.checked ? 'yes' : 'no');
    if (!input.checked) store.del(VISITOR_KEY); // withdrawing consent removes the statistics identifier at once
    msg.textContent = input.checked ? 'Thank you. Visitor statistics are on for this browser.' : 'Visitor statistics are off, and the statistics identifier was removed from this browser.';
  });
  clear?.addEventListener('click', () => {
    store.del(VISITOR_KEY); store.del(CONSENT_KEY);
    paint();
    msg.textContent = 'The visitor-statistics identifier and your choice were removed from this browser.';
  });
  const clearLove = box.querySelector<HTMLButtonElement>('[data-eng-clear-love]');
  clearLove?.addEventListener('click', () => {
    store.del(REACTION_KEY);
    msg.textContent = 'The Love identifier was removed. Existing Loves stay counted but can no longer be linked to this browser or undone from it.';
  });
}

// ---------- boot ----------
function boot() {
  const first = document.querySelector<HTMLElement>('[data-eng-api]');
  if (!first) return;
  apiBase = first.dataset.engApi!.replace(/\/+$/, '');
  document.querySelectorAll<HTMLElement>('[data-eng-bar]').forEach(b => { if (!b.dataset.engInit) { b.dataset.engInit = '1'; initBar(b); } });
  const cards = [...document.querySelectorAll<HTMLElement>('[data-eng-counts]')].filter(c => !c.dataset.engInit);
  cards.forEach(c => (c.dataset.engInit = '1'));
  if (cards.length) initCards(cards);
  document.querySelectorAll<HTMLElement>('[data-eng-discussion]').forEach(d => { if (!d.dataset.engInit) { d.dataset.engInit = '1'; initDiscussion(d); } });
  document.querySelectorAll<HTMLElement>('[data-eng-consent]').forEach(c => { if (!c.dataset.engInit) { c.dataset.engInit = '1'; initConsent(c); } });
  document.querySelectorAll<HTMLElement>('[data-eng-total]').forEach(t => { if (!t.dataset.engInit) { t.dataset.engInit = '1'; initTotal(t); } });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
