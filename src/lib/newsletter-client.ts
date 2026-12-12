// Newsletter sign-up forms (NewsletterSignup.astro) and the confirm / unsubscribe pages.
// Flow: email + Turnstile -> POST /v1/newsletter/subscribe -> "check your inbox" (double opt-in: nothing is subscribed
// until the visitor confirms from the email). The answer never says whether an address is already subscribed.
declare global { interface Window { turnstile?: any } }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)));

let turnstileLoading: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return (turnstileLoading ??= new Promise((resolve, reject) => {
    // The comment form may already be loading the same script: wait for it instead of adding a second copy.
    const existing = document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com/turnstile/"]');
    if (existing) {
      const started = Date.now();
      const poll = () => (window.turnstile ? resolve() : Date.now() - started > 15000 ? (turnstileLoading = null, reject(new Error('turnstile'))) : setTimeout(poll, 100));
      poll();
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { turnstileLoading = null; reject(new Error('turnstile')); };
    document.head.append(s);
  }));
}

async function post(api: string, path: string, body: unknown, timeoutMs = 12000): Promise<{ status: number; data: any }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, credentials: 'omit' });
    let data: any = null;
    try { data = await res.json(); } catch { /* empty */ }
    return { status: res.status, data };
  } finally { clearTimeout(t); }
}

const MSG = {
  invalid: 'Please enter a valid email address, for example name@example.com.',
  empty: 'Please enter your email address.',
  check: 'Completing a quick security check…',
  checkFailed: 'The security check could not be completed. Please try again. If it keeps failing, try another browser or network (some work networks block it).',
  checkLoad: 'The security check could not load. Please check your connection, disable any blocker for challenges.cloudflare.com, and try again.',
  rate: 'Too many attempts from this connection. Please try again later.',
  unavailable: 'Subscriptions are temporarily unavailable. Please try again later.',
  generic: 'Something went wrong. Please check your connection and try again.',
};

function initForm(root: HTMLElement) {
  const api = (root.dataset.nlApi || '').replace(/\/+$/, '');
  const siteKey = root.dataset.sitekey || '';
  const source = root.dataset.source || 'other';
  const form = root.querySelector<HTMLFormElement>('[data-nl-form]')!;
  const input = form.querySelector<HTMLInputElement>('input[name="email"]')!;
  const honeypot = form.querySelector<HTMLInputElement>('input[name="website"]')!;
  const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const label = btn.querySelector<HTMLElement>('.nl-btn-label')!;
  const err = form.querySelector<HTMLElement>('[data-nl-err]')!;
  const box = form.querySelector<HTMLElement>('[data-nl-turnstile]')!;
  const done = root.querySelector<HTMLElement>('[data-nl-done]')!;
  let widgetId: string | null = null, token = '', waiters: (() => void)[] = [], failed = false, sending = false, errCode = '', retried = false;
  let submissionId = uuid();

  const say = (msg: string) => { err.textContent = msg; };
  const invalid = (msg: string) => { say(msg); input.setAttribute('aria-invalid', 'true'); input.focus(); };
  const wake = () => { const w = waiters; waiters = []; w.forEach(f => f()); };

  const ensureWidget = async () => {
    if (widgetId !== null || !siteKey) return;
    try {
      await loadTurnstile();
      if (widgetId !== null) return;
      widgetId = window.turnstile.render(box, {
        sitekey: siteKey, action: 'newsletter', size: 'flexible', appearance: 'interaction-only',
        theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
        callback: (t: string) => { token = t; failed = false; if (err.textContent === MSG.check) say(''); wake(); },
        'expired-callback': () => { token = ''; },
        'timeout-callback': () => { token = ''; failed = true; wake(); },
        'error-callback': (code?: string | number) => {
          token = ''; errCode = code ? String(code) : '';
          // One automatic retry (a fresh challenge) before reporting a failure.
          if (!retried && widgetId !== null) { retried = true; const id = widgetId; setTimeout(() => { try { window.turnstile.reset(id); } catch { failed = true; wake(); } }, 800); return true; }
          failed = true; wake(); return true;
        },
      });
    } catch { failed = true; wake(); }
  };
  // Start the check when the form comes into view (as the comment form does), so it is usually done before Subscribe.
  form.addEventListener('focusin', ensureWidget, { once: true });
  if ('IntersectionObserver' in window) new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); ensureWidget(); } }, { rootMargin: '200px' }).observe(form);
  input.addEventListener('input', () => { if (input.getAttribute('aria-invalid')) { input.removeAttribute('aria-invalid'); say(''); } submissionId = uuid(); });

  const waitToken = (ms: number) => new Promise<void>(resolve => {
    if (token || failed) return resolve();
    waiters.push(resolve);
    setTimeout(resolve, ms);
  });

  const busy = (on: boolean) => {
    sending = on;
    btn.disabled = on;
    form.setAttribute('aria-busy', String(on));
    label.textContent = on ? 'Subscribing…' : 'Subscribe';
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (sending) return;
    const email = input.value.trim();
    if (!email) return invalid(MSG.empty);
    if (email.length > 254 || !EMAIL_RE.test(email)) return invalid(MSG.invalid);
    busy(true);
    say('');
    try {
      await ensureWidget();
      if (!token && !failed) { say(MSG.check); await waitToken(20000); }
      if (!token) {
        say(widgetId === null ? MSG.checkLoad : MSG.checkFailed + (errCode ? ` (Error code ${errCode}.)` : ''));
        failed = false; retried = false; errCode = '';
        if (widgetId !== null) try { window.turnstile.reset(widgetId); } catch { /* ignore */ }
        return;
      }
      const sent = token;
      token = '';
      const r = await post(api, '/v1/newsletter/subscribe', { email, consent: true, source, turnstileToken: sent, submissionId, website: honeypot.value });
      if (widgetId !== null) try { window.turnstile.reset(widgetId); } catch { /* ignore */ }
      if (r.status === 202) {
        form.hidden = true;
        done.hidden = false;
        done.focus();
        return;
      }
      if (r.status === 422) return invalid(r.data?.fields?.email || MSG.invalid);
      if (r.status === 429) return say(MSG.rate);
      if (r.status === 403 && r.data?.error === 'verification_failed') return say(MSG.checkFailed);
      if (r.status === 503) return say(MSG.unavailable);
      say(MSG.generic);
    } catch {
      say(MSG.generic);
    } finally {
      busy(false);
    }
  });
}

// ---------- confirm / unsubscribe pages ----------
function initAction(root: HTMLElement) {
  const api = (root.dataset.nlApi || '').replace(/\/+$/, '');
  const kind = root.dataset.nlAction as 'confirm' | 'unsubscribe';
  // Links carry the token as ?t=… (older emails: #t=…); accept both.
  const token = new URLSearchParams(location.search).get('t') || new URLSearchParams(location.hash.slice(1)).get('t') || '';
  // The token is only needed once: remove it from the address bar (and from history) straight away.
  try { history.replaceState(null, '', location.pathname); } catch { /* ignore */ }
  const btn = root.querySelector<HTMLButtonElement>('[data-nl-go]')!;
  const out = root.querySelector<HTMLElement>('[data-nl-result]')!;
  const intro = root.querySelector<HTMLElement>('[data-nl-intro]');
  const show = (title: string, text: string, ok: boolean, retry = false) => {
    btn.hidden = !retry;
    if (intro) intro.hidden = true;
    out.hidden = false;
    out.dataset.kind = ok ? 'ok' : 'error';
    out.replaceChildren(Object.assign(document.createElement('strong'), { textContent: title }), document.createTextNode(' ' + text));
    out.focus();
  };
  // Same shape check as the server (engagement/src/newsletter.ts, openToken): 'v2.' + base64url (AES-GCM).
  if (!/^v2\.[A-Za-z0-9_-]{40,1400}$/.test(token)) {
    show('This link is incomplete.', kind === 'confirm' ? 'Please open the confirmation link from the email again, or subscribe again on the website.' : 'Please use the unsubscribe link from the email again.', false);
    return;
  }
  btn.disabled = false;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = kind === 'confirm' ? 'Confirming…' : 'Unsubscribing…';
    try {
      const r = await post(api, `/v1/newsletter/${kind}`, { token });
      const s = r.data?.status;
      if (kind === 'confirm') {
        if (r.status === 200 && s === 'confirmed') return show('Your subscription is confirmed.', "Thank you! You'll receive an email when a new article is published. A welcome email is on its way.", true);
        if (r.status === 200 && s === 'already_subscribed') return show("You're already subscribed.", 'Nothing else to do: new articles will arrive in your inbox.', true);
        if (r.status === 200 && s === 'already_confirmed') return show('This link was already used.', 'Your confirmation was received earlier: nothing else to do.', true);
        if (r.status === 200 && s === 'not_reactivated') return show("This address can't be subscribed.", 'Earlier emails to this address could not be delivered or were reported, so it stays blocked to protect it. Please contact me if you think this is a mistake.', false);
        if (r.status === 410) return show('This confirmation link has expired.', 'Links are valid for 48 hours. Please subscribe again on the website.', false);
      } else if (r.status === 200) {
        return show("You're unsubscribed.", "You won't receive any more newsletter emails. You can subscribe again at any time on the website.", true);
      }
      if (r.status === 400) return show('This link is not valid.', 'Please use the link from the most recent email.', false);
      if (r.status === 429) show('Too many attempts.', 'Please try again in a few minutes.', false, true);
      else show('Something went wrong.', 'The service is temporarily unavailable. Please try again later.', false, true);
    } catch {
      show('Something went wrong.', 'Please check your connection and try again.', false, true);
    }
    btn.disabled = false;
    btn.textContent = kind === 'confirm' ? 'Confirm subscription' : 'Unsubscribe';
  });
}

function boot() {
  document.querySelectorAll<HTMLElement>('[data-nl]').forEach(initForm);
  document.querySelectorAll<HTMLElement>('[data-nl-action]').forEach(initAction);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();

export {};
