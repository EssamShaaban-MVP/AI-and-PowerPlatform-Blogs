// Engagement admin portal (vanilla JS, served under a strict CSP). All data is rendered with textContent / DOM
// nodes, never innerHTML, so comment text and names cannot inject markup.
'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => [...document.querySelectorAll(sel)];
  const state = { csrf: '', tab: 'overview', metric: 'views', commentStatus: 'pending', commentOffset: 0, eventsOffset: 0, contentOffset: 0, auditOffset: 0, selected: new Set(), trend: null, fbRating: '', fbStatus: '', fbOffset: 0, fbSelected: new Set() };
  const fmt = n => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-US'));
  const when = iso => (iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC' : '—');

  // ---- theme ----
  const THEME_KEY = 'adm-theme';
  try { const t = localStorage.getItem(THEME_KEY); if (t) document.documentElement.dataset.theme = t; } catch {}
  $('#theme-toggle').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    const next = cur === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    if (state.trend) drawChart();
  });

  // ---- DOM helper ----
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }
  const svg = (tag, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v)); return el; };

  // ---- status + API ----
  function say(msg, isError) { const s = $('#status'); s.textContent = msg || ''; s.classList.toggle('error', !!isError); }
  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.headers['X-CSRF-Token'] = state.csrf; init.body = JSON.stringify(opts.body); }
    const res = await fetch('api/' + path, init);
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const err = new Error((data && (data.message || data.error)) || `Request failed (${res.status})`);
      err.status = res.status; err.data = data;
      throw err;
    }
    return data;
  }
  const fail = e => say(e.status === 401 ? 'Your session has expired. Reload the page to sign in again.' : e.message, true);

  // ---- date range ----
  const iso = d => d.toISOString().slice(0, 10);
  function setPreset(days) {
    const to = new Date(), from = new Date(Date.now() - (days - 1) * 864e5);
    $('#range-from').value = iso(from); $('#range-to').value = iso(to);
  }
  const range = () => `from=${encodeURIComponent($('#range-from').value)}&to=${encodeURIComponent($('#range-to').value)}`;
  setPreset(30);
  $('#range-preset').addEventListener('change', e => { if (e.target.value !== 'custom') { setPreset(Number(e.target.value)); refresh(); } else $('#range-from').focus(); });
  for (const id of ['#range-from', '#range-to']) $(id).addEventListener('change', () => { $('#range-preset').value = 'custom'; refresh(); });

  // ---- tabs ----
  function showTab(tab) {
    state.tab = tab;
    for (const b of $$('.tabs button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    for (const p of $$('.panel')) p.hidden = p.id !== 'tab-' + tab;
    try { history.replaceState(null, '', '#' + tab); } catch {}
    say('');
    refresh();
  }
  for (const b of $$('.tabs button')) b.addEventListener('click', () => showTab(b.dataset.tab));

  function refresh() {
    const t = state.tab;
    if (t === 'overview') loadOverview();
    else if (t === 'analytics') { loadTrends(); loadEvents(); }
    else if (t === 'moderation') loadComments();
    else if (t === 'feedback') loadFeedback();
    else if (t === 'content') loadContent();
    else if (t === 'newsletter') loadNewsletter();
    else if (t === 'audit') { state.auditOffset = 0; loadAudit(state.auditTarget); state.auditTarget = null; }
  }

  function pager(total, offset, size, onPage) {
    if (total <= size) return h('div', { class: 'pager' }, `${fmt(total)} item${total === 1 ? '' : 's'}`);
    const page = Math.floor(offset / size) + 1, pages = Math.ceil(total / size);
    return h('div', { class: 'pager' },
      `Page ${page} of ${pages} · ${fmt(total)} items`,
      h('button', { type: 'button', class: 'btn', disabled: offset === 0, onclick: () => onPage(Math.max(0, offset - size)) }, '← Previous'),
      h('button', { type: 'button', class: 'btn', disabled: offset + size >= total, onclick: () => onPage(offset + size) }, 'Next →'));
  }
  const empty = msg => h('div', { class: 'empty' }, msg);
  function table(head, rows, numCols = []) {
    return h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, head.map((t, i) => h('th', { scope: 'col', class: numCols.includes(i) ? 'num' : null }, t)))),
      h('tbody', {}, rows.map(r => h('tr', {}, r.map((c, i) => h('td', { class: numCols.includes(i) ? 'num' : null }, c)))))));
  }

  // ---- overview ----
  async function loadOverview() {
    try {
      const o = await api('overview?' + range());
      const kpi = (k, v, s) => h('div', { class: 'kpi' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
      $('#kpis').replaceChildren(...[
        kpi('Views', fmt(o.views), `${fmt(o.lifetime.views)} all time`),
        kpi('Unique visitors', fmt(o.uniqueVisitors), 'consented browsers only'),
        kpi('Views per visitor', o.viewsPerVisitor === null ? '—' : o.viewsPerVisitor.toFixed(2), `${fmt(o.newVisitors)} new · ${fmt(o.returningVisitors)} returning`),
        kpi('Loves', fmt(o.lifetime.loves), `${fmt(o.lovesInRange)} in this period`),
        kpi('Pending comments', fmt(o.comments.pending), `${fmt(o.comments.newInRange)} received in this period`),
        kpi('Reported', fmt(o.comments.reported), 'published comments with reports'),
        o.feedback ? kpi('Voilà feedback', fmt(o.feedback.total), `${fmt(o.feedback.up)} helpful · ${fmt(o.feedback.down)} not helpful`) : null].filter(Boolean));
      if (o.feedback) setFbBadge(o.feedback.downNew);
      $('#top-list').replaceChildren(o.top.length
        ? h('div', {}, o.top.map(t => h('div', { class: 'top-item' }, h('span', {}, h('span', { class: 'pill' }, t.kind), ' ', t.title), h('strong', {}, fmt(t.views)))))
        : empty('No views in this period.'));
      $('#comment-summary').replaceChildren(table(['Status', 'Comments'], [
        ['Pending review', fmt(o.comments.pending)], ['Approved (published)', fmt(o.comments.approved)], ['Reported', fmt(o.comments.reported)],
        ['Rejected', fmt(o.comments.rejected)], ['Spam', fmt(o.comments.spam)], ['Deleted', fmt(o.comments.deleted)]], [1]));
      setBadge(o.comments.pending);
      $('#overview-note').textContent = `Tracking ${o.content.article} articles and ${o.content.tool} tools. Individual view events are kept for ${o.retentionDays} days` +
        (o.eventsRetainedSince ? ` (currently from ${o.eventsRetainedSince})` : '') + '; daily totals are kept permanently. Unique visitors count only browsers whose visitors allowed visitor statistics, so they are a lower bound. Newsletter: ' + (o.newsletterEnabled ? 'enabled' : 'disabled') + '.';
    } catch (e) { fail(e); }
  }
  function setFbBadge(n) { const b = $('#feedback-badge'); b.hidden = !n; b.textContent = n ? String(n) : ''; b.setAttribute('aria-label', `${n} new not helpful`); }
  function setBadge(n) { const b = $('#pending-badge'); b.hidden = !n; b.textContent = n ? String(n) : ''; b.setAttribute('aria-label', `${n} pending`); }

  // ---- analytics ----
  for (const b of $$('[data-metric]')) b.addEventListener('click', () => {
    state.metric = b.dataset.metric;
    for (const x of $$('[data-metric]')) x.setAttribute('aria-pressed', String(x === b));
    drawChart();
  });
  $('#grain').addEventListener('change', loadTrends);
  $('#trend-kind').addEventListener('change', loadTrends);

  async function loadTrends() {
    try {
      const kind = $('#trend-kind').value;
      state.trend = await api(`trends?${range()}&grain=${$('#grain').value}${kind ? '&kind=' + kind : ''}`);
      drawChart();
      $('#export-events').href = 'api/export/events.csv?' + range();
      $('#export-daily').href = 'api/export/daily.csv?' + range();
    } catch (e) { fail(e); }
  }

  function niceMax(v) { if (v <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

  function drawChart() {
    const t = state.trend; if (!t) return;
    const metric = state.metric, label = metric === 'views' ? 'Views' : 'Unique visitors';
    $('#chart-title').textContent = `${label} per ${t.grain}`;
    const box = $('#chart');
    const W = Math.max(320, box.clientWidth || 800), H = 260, m = { l: 44, r: 12, t: 12, b: 28 };
    const data = t.series, max = niceMax(Math.max(1, ...data.map(d => d[metric])));
    const iw = W - m.l - m.r, ih = H - m.t - m.b, step = iw / Math.max(1, data.length), bw = Math.max(2, Math.min(28, step - 2));
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label} per ${t.grain}, ${t.range.from} to ${t.range.to}. Use the table view for exact values.` });
    const grid = svg('g', { class: 'grid' }), axis = svg('g', { class: 'axis' });
    for (let i = 0; i <= 4; i++) {
      const y = m.t + ih - (ih * i) / 4;
      grid.append(svg('line', { x1: m.l, x2: W - m.r, y1: y, y2: y }));
      const tx = svg('text', { x: m.l - 6, y: y + 4, 'text-anchor': 'end' }); tx.textContent = fmt((max * i) / 4); axis.append(tx);
    }
    const every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 70)));
    const bars = svg('g', {});
    data.forEach((d, i) => {
      const x = m.l + i * step + (step - bw) / 2, v = d[metric], bh = (ih * v) / max;
      // Bars: rounded data end (top), square at the baseline.
      const r = Math.min(4, bw / 2, bh);
      const y0 = m.t + ih, y1 = y0 - bh;
      const path = bh > 0 ? svg('path', { d: `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + bw - r} Q${x + bw},${y1} ${x + bw},${y1 + r} V${y0} Z`, class: 'bar', fill: 'var(--bar)' }) : null;
      if (path) bars.append(path);
      const hit = svg('rect', { x: m.l + i * step, y: m.t, width: step, height: ih, class: 'hit' });
      hit.addEventListener('mousemove', ev => { if (path) path.setAttribute('fill', 'var(--bar-hover)'); tip(ev, d.period, `${label}: ${fmt(v)}`); });
      hit.addEventListener('mouseleave', () => { if (path) path.setAttribute('fill', 'var(--bar)'); tip(); });
      bars.append(hit);
      if (i % every === 0) { const tx = svg('text', { x: x + bw / 2, y: H - 8, 'text-anchor': 'middle' }); tx.textContent = d.period.length === 10 ? d.period.slice(5) : d.period; axis.append(tx); }
    });
    s.append(grid, bars, axis);
    box.replaceChildren(s);
    $('#trend-table').replaceChildren(table(['Period', 'Views', 'Unique visitors'], data.map(d => [d.period, fmt(d.views), fmt(d.visitors)]), [1, 2]));
  }
  function tip(ev, title, line) {
    const el = $('#tooltip');
    if (!ev) { el.hidden = true; return; }
    el.replaceChildren(h('strong', {}, title), line);
    el.hidden = false;
    const vw = document.documentElement.clientWidth;
    const x = ev.clientX + 14 + el.offsetWidth > vw - 8 ? ev.clientX - el.offsetWidth - 14 : ev.clientX + 14;
    el.style.left = Math.max(8, x) + 'px'; el.style.top = Math.max(8, ev.clientY - el.offsetHeight - 10) + 'px';
  }
  window.addEventListener('resize', () => { if (state.tab === 'analytics') drawChart(); });

  async function loadEvents() {
    try {
      const size = 50;
      const r = await api(`events?${range()}&limit=${size}&offset=${state.eventsOffset}`);
      $('#events').replaceChildren(r.items.length
        ? table(['Time', 'Content', 'Visitor'], r.items.map(e => [when(e.at), e.title, e.visitor || 'not consented']))
        : empty('No view events in this period.'),
        pager(r.total, state.eventsOffset, size, o => { state.eventsOffset = o; loadEvents(); }));
    } catch (e) { fail(e); }
  }

  // ---- moderation ----
  for (const b of $$('[data-status]')) b.addEventListener('click', () => {
    state.commentStatus = b.dataset.status; state.commentOffset = 0; state.selected.clear();
    for (const x of $$('[data-status]')) x.setAttribute('aria-pressed', String(x === b));
    loadComments();
  });
  let qTimer;
  $('#comment-q').addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.commentOffset = 0; loadComments(); }, 300); });
  for (const b of $$('[data-bulk]')) b.addEventListener('click', () => moderate([...state.selected], b.dataset.bulk));

  function updateBulk() {
    const n = state.selected.size;
    $('#bulk').hidden = n === 0;
    $('#bulk-count').textContent = `${n} selected`;
  }

  async function moderate(ids, action) {
    if (!ids.length) return;
    if (action === 'delete' && !confirm(`Delete ${ids.length} comment(s)? Deleted comments are purged after 90 days.`)) return;
    try {
      const r = await api('comments/moderate', { method: 'POST', body: { ids, action } });
      say(`${r.updated} comment(s) set to ${r.status}.`);
      state.selected.clear();
      loadComments();
    } catch (e) { fail(e); }
  }

  async function loadComments() {
    try {
      const size = 25, q = $('#comment-q').value.trim();
      const params = `status=${state.commentStatus}&limit=${size}&offset=${state.commentOffset}${q ? '&q=' + encodeURIComponent(q) : ''}`;
      $('#export-comments').href = `api/export/comments.csv?status=${state.commentStatus}${q ? '&q=' + encodeURIComponent(q) : ''}`;
      const r = await api('comments?' + params);
      if (state.commentStatus === 'pending') setBadge(r.total);
      const list = r.items.map(c => {
        const box = h('input', { type: 'checkbox', 'aria-label': `Select comment by ${c.name}`, onchange: e => { e.target.checked ? state.selected.add(c.id) : state.selected.delete(c.id); updateBulk(); } });
        box.checked = state.selected.has(c.id);
        const actions = h('div', { class: 'row-actions' });
        const act = (label, action, cls) => h('button', { type: 'button', class: cls, onclick: () => moderate([c.id], action) }, label);
        if (c.status !== 'approved') actions.append(act('Approve', 'approve'));
        if (c.status === 'pending' || c.status === 'approved') actions.append(act('Reject', 'reject'), act('Spam', 'spam'));
        if (c.status !== 'deleted') actions.append(act('Delete', 'delete', 'danger'));
        if (c.status !== 'pending') actions.append(act('Back to pending', 'restore'));
        if (c.reports > 0) actions.append(h('button', { type: 'button', onclick: async () => { try { await api(`comments/${c.id}/dismiss-reports`, { method: 'POST', body: {} }); say('Reports dismissed.'); loadComments(); } catch (e) { fail(e); } } }, 'Dismiss reports'));
        const replyWrap = h('div');
        if (c.status === 'approved') actions.append(h('button', { type: 'button', onclick: () => openReply(replyWrap, c) }, 'Reply as author'));
        actions.append(h('button', { type: 'button', onclick: () => { state.auditTarget = c.id; showTab('audit'); } }, 'History'));
        return h('article', { class: 'comment' }, box, h('div', {},
          h('div', { class: 'meta' }, h('strong', {}, c.name), c.isAuthor ? h('span', { class: 'pill author' }, 'Author') : h('span', { class: 'muted' }, 'self-reported name'),
            h('span', { class: 'pill ' + c.status }, c.status), h('span', {}, when(c.createdAt)), h('span', {}, 'on ', h('a', { href: 'https://essamshaaban.com' + c.contentPath, target: '_blank', rel: 'noopener' }, c.contentTitle))),
          c.parentId ? h('div', { class: 'parent' }, `Reply to ${c.parentName || 'a removed comment'}: ${c.parentExcerpt || ''}`) : null,
          h('p', { class: 'body' }, c.body),
          c.reports > 0 ? h('div', { class: 'reports' }, `⚑ ${c.reports} report${c.reports === 1 ? '' : 's'}: ${c.reportReasons || ''}`) : null,
          actions, replyWrap));
      });
      $('#comments').replaceChildren(...(list.length ? list : [empty('No comments here.')]), pager(r.total, state.commentOffset, size, o => { state.commentOffset = o; loadComments(); }));
      updateBulk();
    } catch (e) { fail(e); }
  }

  function openReply(wrap, c) {
    if (wrap.firstChild) { wrap.replaceChildren(); return; }
    const ta = h('textarea', { maxlength: '4000', 'aria-label': `Reply to ${c.name}` });
    const send = h('button', { type: 'button', class: 'primary', onclick: async () => {
      send.disabled = true;
      try { await api(`comments/${c.id}/reply`, { method: 'POST', body: { body: ta.value } }); say('Reply published.'); loadComments(); }
      catch (e) { fail(e); send.disabled = false; }
    } }, 'Publish reply');
    wrap.replaceChildren(h('div', { class: 'reply-form' }, h('label', {}, 'Your reply (published immediately with the Author badge)', ta), h('div', { class: 'actions' }, send)));
    ta.focus();
  }

  // ---- Voilà feedback ----
  const REASONS = { inaccurate: 'Inaccurate', not_helpful: 'Not helpful', incomplete: 'Incomplete', off_topic: 'Off topic', other: 'Other' };
  const INTENTS = { 'ai-grounded': 'AI answer', ai: 'AI answer' };
  for (const b of $$('[data-fb-rating]')) b.addEventListener('click', () => {
    state.fbRating = b.dataset.fbRating; state.fbOffset = 0; state.fbSelected.clear();
    for (const x of $$('[data-fb-rating]')) x.setAttribute('aria-pressed', String(x === b));
    loadFeedback();
  });
  for (const b of $$('[data-fb-status]')) b.addEventListener('click', () => {
    state.fbStatus = b.dataset.fbStatus; state.fbOffset = 0; state.fbSelected.clear();
    for (const x of $$('[data-fb-status]')) x.setAttribute('aria-pressed', String(x === b));
    loadFeedback();
  });
  let fTimer;
  $('#feedback-q').addEventListener('input', () => { clearTimeout(fTimer); fTimer = setTimeout(() => { state.fbOffset = 0; loadFeedback(); }, 300); });
  for (const b of $$('[data-fb-bulk]')) b.addEventListener('click', () => feedbackAct([...state.fbSelected], b.dataset.fbBulk));
  function updateFbBulk() { const n = state.fbSelected.size; $('#fb-bulk').hidden = n === 0; $('#fb-bulk-count').textContent = `${n} selected`; }

  async function feedbackAct(ids, action) {
    if (!ids.length) return;
    if (action === 'delete' && !confirm(`Delete ${ids.length} feedback item(s) permanently?`)) return;
    try {
      const r = await api('feedback/action', { method: 'POST', body: { ids, action } });
      say(action === 'delete' ? `${r.updated} feedback item(s) deleted.` : `${r.updated} feedback item(s) marked ${action}.`);
      state.fbSelected.clear();
      loadFeedback();
    } catch (e) { fail(e); }
  }

  async function loadFeedback() {
    try {
      const size = 25, q = $('#feedback-q').value.trim();
      const filter = `${range()}${state.fbRating ? '&rating=' + state.fbRating : ''}${state.fbStatus ? '&status=' + state.fbStatus : ''}${q ? '&q=' + encodeURIComponent(q) : ''}`;
      $('#export-feedback').href = 'api/export/feedback.csv?' + filter;
      const r = await api(`feedback?${filter}&limit=${size}&offset=${state.fbOffset}`);
      const sm = r.summary || {};
      const rate = sm.total ? Math.round((sm.up / sm.total) * 100) + '%' : '—';
      const kpi = (k, v, s) => h('div', { class: 'kpi' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
      $('#feedback-kpis').replaceChildren(
        kpi('Ratings', fmt(sm.total), 'in this period'),
        kpi('Helpful', rate, `${fmt(sm.up)} helpful · ${fmt(sm.down)} not helpful`),
        kpi('Needs review', fmt(sm.downNew), 'not helpful, not yet reviewed'),
        kpi('With comments', fmt(sm.withComment), 'visitor explained the rating'));
      const list = r.items.map(f => {
        const box = h('input', { type: 'checkbox', 'aria-label': 'Select feedback on: ' + f.question.slice(0, 60), onchange: e => { e.target.checked ? state.fbSelected.add(f.id) : state.fbSelected.delete(f.id); updateFbBulk(); } });
        box.checked = state.fbSelected.has(f.id);
        const act = (label, action, cls) => h('button', { type: 'button', class: cls, onclick: () => feedbackAct([f.id], action) }, label);
        const actions = h('div', { class: 'row-actions' },
          f.status === 'new' ? act('Mark reviewed', 'reviewed') : act('Mark new', 'new'),
          act('Delete', 'delete', 'danger'));
        const up = f.rating === 'up';
        return h('article', { class: 'comment fb ' + (up ? 'fb-up' : 'fb-down') }, box, h('div', {},
          h('div', { class: 'meta' },
            h('span', { class: 'pill ' + (up ? 'approved' : 'rejected') }, up ? '👍 Helpful' : '👎 Not helpful'),
            f.reason ? h('span', { class: 'pill' }, REASONS[f.reason] || f.reason) : null,
            h('span', { class: 'pill ' + (f.status === 'new' ? 'pending' : '') }, f.status),
            h('span', {}, when(f.updatedAt)),
            f.pagePath ? h('span', {}, 'on ', h('a', { href: 'https://essamshaaban.com' + f.pagePath, target: '_blank', rel: 'noopener' }, f.pagePath)) : null,
            f.intent ? h('span', { class: 'muted' }, INTENTS[f.intent] || f.intent) : null,
            f.lang && f.lang !== 'en' ? h('span', { class: 'muted' }, f.lang.toUpperCase()) : null),
          h('p', { class: 'fb-q' }, h('span', { class: 'fb-label' }, 'Question'), f.question),
          f.comment ? h('blockquote', { class: 'fb-comment' }, f.comment) : null,
          h('details', { class: 'fb-answer' }, h('summary', {}, 'Show the answer that was rated'), h('p', { class: 'body' }, f.answer)),
          actions));
      });
      $('#feedback').replaceChildren(...(list.length ? list : [empty('No feedback matches these filters.')]),
        pager(r.total, state.fbOffset, size, o => { state.fbOffset = o; loadFeedback(); }));
      setFbBadge(sm.downNew);
      updateFbBulk();
    } catch (e) { fail(e); }
  }

  // ---- content ----
  let cTimer;
  $('#content-q').addEventListener('input', () => { clearTimeout(cTimer); cTimer = setTimeout(() => { state.contentOffset = 0; loadContent(); }, 300); });
  for (const id of ['#content-kind', '#content-sort']) $(id).addEventListener('change', () => { state.contentOffset = 0; loadContent(); });

  async function loadContent() {
    try {
      const size = 50, q = $('#content-q').value.trim(), kind = $('#content-kind').value, sort = $('#content-sort').value;
      const params = `${range()}&sort=${sort}${kind ? '&kind=' + kind : ''}${q ? '&q=' + encodeURIComponent(q) : ''}`;
      $('#export-content').href = 'api/export/content.csv?' + params;
      const r = await api(`content?${params}&limit=${size}&offset=${state.contentOffset}`);
      $('#content-table').replaceChildren(r.items.length
        ? table(['Title', 'Type', 'Views (period)', 'Visitors (period)', 'Lifetime views', 'Loves', 'Comments', 'Pending', 'Status'],
          r.items.map(c => [h('span', {}, h('a', { href: 'https://essamshaaban.com' + c.path, target: '_blank', rel: 'noopener' }, c.title), h('br'), h('span', { class: 'muted small' }, c.id)),
            c.kind, fmt(c.rangeViews), fmt(c.visitors), fmt(c.totalViews), fmt(c.loves), fmt(c.comments), fmt(c.pending), c.active ? 'Active' : 'Inactive']), [2, 3, 4, 5, 6, 7])
        : empty('No content matches. Run a sync to register the website content.'),
        pager(r.total, state.contentOffset, size, o => { state.contentOffset = o; loadContent(); }));
    } catch (e) { fail(e); }
  }

  $('#sync-btn').addEventListener('click', async () => {
    try {
      const preview = await api('content/sync', { method: 'POST', body: { dryRun: true } });
      if (!preview.added && !preview.updated && !preview.deactivated) { say(`Already in sync (${preview.total} items).`); return; }
      if (!confirm(`Sync content from the website manifest?\n\nNew: ${preview.added}\nUpdated: ${preview.updated}\nDeactivated: ${preview.deactivated}\n\nCounters are never reset.`)) return;
      const r = await api('content/sync', { method: 'POST', body: {} });
      say(`Synced: ${r.added} new, ${r.updated} updated, ${r.deactivated} deactivated.`);
      loadContent();
    } catch (e) {
      if (e.data && e.data.error === 'sync_guard' && confirm(e.message + '\n\nForce the sync?')) {
        try { const r = await api('content/sync', { method: 'POST', body: { force: true } }); say(`Synced (forced): ${r.added} new, ${r.updated} updated, ${r.deactivated} deactivated.`); loadContent(); } catch (e2) { fail(e2); }
      } else fail(e);
    }
  });

  // ---- audit ----
  async function loadAudit(target) {
    try {
      const size = 50;
      const r = await api(`audit?limit=${size}&offset=${state.auditOffset}${typeof target === 'string' ? '&target=' + encodeURIComponent(target) : ''}`);
      $('#audit').replaceChildren(r.items.length
        ? table(['When', 'Action', 'Change', 'Target', 'By', 'Note'], r.items.map(a => [when(a.at), a.action.replace(/_/g, ' '),
          a.fromStatus || a.toStatus ? `${a.fromStatus || '—'} → ${a.toStatus || '—'}` : '',
          a.commentName ? `${a.commentName}: ${a.commentExcerpt || ''}` : a.target, a.actor, a.note || '']))
        : empty('No audit entries yet.'),
        pager(r.total, state.auditOffset, size, o => { state.auditOffset = o; loadAudit(target); }));
    } catch (e) { fail(e); }
  }

  // ---- newsletter ----
  const NL_STATUS = { baseline: 'history', held: 'waiting', queued: 'queued', sending: 'sending', sent: 'sent', failed: 'failed', skipped: 'skipped' };
  state.nlPage = 1; state.nlCampPage = 1; state.nlQuery = ''; state.nl = null;
  const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);
  function meter(used, limit) {
    const p = pct(used, limit);
    const bar = h('span');
    bar.style.width = p + '%'; // CSSOM, allowed by the portal's CSP (inline style attributes are not)
    return h('div', { class: 'meter' + (p >= 95 ? ' bad' : p >= 80 ? ' warn' : ''), role: 'img', 'aria-label': `${p}% used` }, bar);
  }
  const ADDRESS_LABEL = { secret: 'Worker secret (NEWSLETTER_POSTAL_ADDRESS)', sender: 'Sender.net Company info (merge tag)', none: 'not configured' };
  async function loadNewsletter() {
    try {
      const o = await api('newsletter/overview');
      state.nl = o;
      const kpi = (k, v, s, extra) => h('div', { class: 'kpi' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null, extra || null);
      const active = o.group ? o.group.active : null, st = o.settings;
      $('#nl-kpis').replaceChildren(
        kpi('Public subscriptions', o.enabled && st.subscriptions ? 'On' : 'Off', o.enabled ? (st.automation ? 'Automatic article emails on' : 'Automatic article emails off') : 'Backend switched off'),
        kpi('Active subscribers', active === null ? '—' : fmt(active), `of ${fmt(o.limits.subscribers)} (free plan)`, active === null ? null : meter(active, o.limits.subscribers)),
        kpi('Emails this month (estimate)', fmt(o.usage.total), `${fmt(o.usage.remaining)} of ${fmt(o.limits.emails)} left · ${o.usage.month} UTC`, meter(o.usage.total, o.limits.emails)),
        kpi('Confirmations today', fmt(o.usage.confirmationsToday), `daily cap ${fmt(o.limits.dailyConfirmations)} (UTC)`),
        kpi('Unsubscribed / bounced', o.group ? `${fmt(o.group.unsubscribed)} / ${fmt(o.group.bounced)}` : '—', 'in the production group'),
        kpi('Confirmed sign-ups', fmt(o.consents), 'consent records (hashed)'));
      const warn = o.warnings || [];
      const b = $('#nl-badge'); b.hidden = !warn.length; b.textContent = warn.length ? String(warn.length) : ''; b.setAttribute('aria-label', `${warn.length} warnings`);
      $('#nl-warnings').replaceChildren(warn.length ? h('div', { class: 'warnings', role: 'list' }, warn.map(w => h('div', { class: 'warning', role: 'listitem' }, '⚠ ', w))) : '');
      $('#nl-subs').checked = !!st.subscriptions; $('#nl-automation').checked = !!st.automation;
      const sel = $('#nl-group');
      sel.replaceChildren(h('option', { value: '' }, o.groups.length ? 'Select a group…' : 'No groups found'),
        ...o.groups.filter(g => g.id !== st.testGroupId).map(g => h('option', { value: g.id }, `${g.title} (id ${g.id}, ${fmt(g.active)} active)`)));
      sel.value = st.groupId || '';
      $('#nl-testgroup-state').textContent = o.testGroup ? `Test group: ${o.testGroup.title} (id ${o.testGroup.id}), ${fmt(o.testGroup.active)} active member${o.testGroup.active === 1 ? '' : 's'}.` : st.testGroupId ? 'Test group: configured id not found.' : 'Test group: not set up.';
      const addr = $('#nl-address');
      addr.value = o.configured.addressSource === 'sender' ? 'sender' : 'none';
      addr.disabled = $('#nl-address-save').disabled = o.configured.addressSource === 'secret';
      $('#nl-unsub-tag').replaceChildren(...st.unsubscribeTags.map(t => h('option', { value: t }, t)));
      $('#nl-unsub-tag').value = st.unsubscribeTag;
      const c = o.configured, yes = v => (v ? h('span', { class: 'ok' }, '✓ set') : h('span', { class: 'bad' }, '✗ missing'));
      $('#nl-config').replaceChildren(h('dl', { class: 'health' },
        h('dt', {}, 'Sender'), h('dd', {}, `${c.fromName || '—'} <${c.fromEmail || '—'}>`),
        h('dt', {}, 'Postal address'), h('dd', {}, c.addressSource === 'none' ? h('span', { class: 'bad' }, ADDRESS_LABEL.none) : ADDRESS_LABEL[c.addressSource] + (c.addressSource === 'sender' ? ` · ${c.addressTag}` : '')),
        h('dt', {}, 'Deploy webhook secret'), h('dd', {}, yes(c.publishSecret)),
        h('dt', {}, 'History recorded'), h('dd', {}, o.baselineDone ? 'yes' : 'not yet (the first check records existing articles without sending)'),
        h('dt', {}, 'Email estimate'), h('dd', {}, `confirmation ${fmt(o.usage.byKind.confirmation)} · welcome ${fmt(o.usage.byKind.welcome)} · test ${fmt(o.usage.byKind.test)} · campaign ${fmt(o.usage.byKind.campaign)}`)));
      $('#nl-health').replaceChildren(h('dl', { class: 'health' },
        h('dt', {}, 'Backend switch'), h('dd', {}, c.enabledFlag ? h('span', { class: 'ok' }, '✓ on') : h('span', { class: 'bad' }, 'off (NEWSLETTER_ENABLED)')),
        h('dt', {}, 'API token'), h('dd', {}, yes(c.apiToken)),
        h('dt', {}, 'Link secret'), h('dd', {}, yes(c.linkSecret)),
        h('dt', {}, 'Sender.net API'), h('dd', {}, !c.apiToken ? '—' : o.api.ok ? h('span', { class: 'ok' }, `✓ reachable (${o.api.ms} ms)`) : h('span', { class: 'bad' }, o.api.error || 'failed')),
        h('dt', {}, 'Production group'), h('dd', {}, o.group ? `${o.group.title} (id ${o.group.id})` : st.groupId ? h('span', { class: 'bad' }, 'selected id not found') : h('span', { class: 'bad' }, 'not selected')),
        h('dt', {}, 'Test group'), h('dd', {}, o.testGroup ? `${o.testGroup.title} (id ${o.testGroup.id})` : 'not set up'),
        h('dt', {}, 'Last background error'), h('dd', {}, o.lastError || 'none')),
        o.groups.length ? h('div', {}, h('p', { class: 'small muted' }, 'Groups in the Sender.net account:'),
          table(['Group', 'Id', 'Active', 'Unsubscribed', 'Bounced'], o.groups.map(g => [g.title, g.id, fmt(g.active), fmt(g.unsubscribed), fmt(g.bounced)]), [2, 3, 4])) : '');
      $('#nl-articles').replaceChildren(o.articles.length ? table(['Article', 'Status', 'Recipients', 'Found', 'Note', ''], o.articles.map(a => [
        h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.title),
        h('span', { class: 'pill ' + a.status }, NL_STATUS[a.status] || a.status),
        a.recipients === null ? '—' : fmt(a.recipients),
        when(a.seenAt) + (a.sentAt ? ` · sent ${when(a.sentAt)}` : ''),
        a.note || '',
        ['held', 'failed', 'queued'].includes(a.status) ? h('div', { class: 'row-actions' },
          h('button', { type: 'button', onclick: () => previewArticle(a.id) }, 'Preview'),
          h('button', { type: 'button', onclick: () => articleAct(a, 'send') }, 'Send now'),
          h('button', { type: 'button', class: 'danger', onclick: () => articleAct(a, 'skip') }, 'Skip')) : '']), [2])
        : empty(o.baselineDone ? 'No new articles since the newsletter started.' : 'The first check will record existing articles as history (nothing is sent).'));
      $('#nl-runs').replaceChildren(o.runs.length ? table(['Started', 'Trigger', 'Result'], o.runs.map(r => [when(r.startedAt), r.trigger + (r.ref ? ` ${r.ref.slice(0, 7)}` : ''),
        r.result ? (r.result.message || `new ${r.result.discovered}, sent ${r.result.sent.length}, held ${r.result.held}, failed ${r.result.failed.length}${r.result.paused ? `, paused: ${r.result.paused}` : ''}`) : 'running or interrupted'])) : empty('No runs yet.'));
      $('#nl-notes').replaceChildren(...o.notes.map(n => h('li', {}, n)));
      const L = o.links;
      $('#nl-links').replaceChildren('Sender.net: ', ...[['Dashboard', L.dashboard], ['API tokens', L.apiTokens], ['API documentation', L.apiDocs], ['Free plan limits', L.freePlan], ['Tracking settings', L.tracking], ['Compliance', L.compliance]]
        .flatMap(([t, u], i) => [i ? ' · ' : '', h('a', { href: u, target: '_blank', rel: 'noopener' }, t)]));
      sendPickerState();
      if (!$('#nl-article').dataset.loaded) loadArticleOptions();
      if (c.apiToken && st.groupId) loadSubscribers();
      else $('#nl-subscribers').replaceChildren(empty('Select the production subscriber group to list subscribers.'));
      if (c.apiToken) loadCampaigns(); else $('#nl-campaigns').replaceChildren(empty('SENDER_API_TOKEN is not set.'));
    } catch (e) { fail(e); }
  }
  async function loadArticleOptions() {
    try {
      const r = await api('newsletter/articles');
      state.nlArticles = r.items;
      $('#nl-article').append(...r.items.slice(0, 40).map(i => h('option', { value: i.id }, i.title)));
      $('#nl-article').dataset.loaded = '1';
      fillSendPicker();
    } catch { $('#nl-send-article').replaceChildren(h('option', { value: '' }, 'Could not load the articles')); }
  }
  function fillSendPicker() {
    const sel = $('#nl-send-article'), keep = sel.value, items = state.nlArticles || [];
    sel.replaceChildren(h('option', { value: '' }, items.length ? 'Select an article…' : 'No published articles'),
      ...items.map(i => {
        const busy = i.status === 'sending' || i.status === 'queued';
        const tag = i.status === 'sent' ? ` · sent${i.sentAt ? ' ' + when(i.sentAt) : ''}` : busy ? ' · sending…' : '';
        return h('option', { value: i.id, disabled: busy || null }, `${i.title} (${i.date})${tag}`);
      }));
    if (keep && items.some(i => i.id === keep && i.status !== 'sending' && i.status !== 'queued')) sel.value = keep;
    sendPickerState();
  }
  function sendPickerState() {
    const o = state.nl, id = $('#nl-send-article').value, msg = $('#nl-send-state');
    const ready = o && o.enabled && o.group;
    $('#nl-send-btn').disabled = !ready || !id;
    $('#nl-send-preview').disabled = !id;
    if (state.nlSendNote) msg.textContent = state.nlSendNote;
    else if (!o) msg.textContent = '';
    else if (!o.enabled) msg.textContent = 'The newsletter backend is switched off.';
    else if (!o.group) msg.textContent = 'Select the production subscriber group (in "Setup and switches" below) first.';
    else msg.textContent = `Goes to "${o.group.title}": ${fmt(o.group.active)} active subscriber${o.group.active === 1 ? '' : 's'}.` +
      (o.configured.addressSource === 'none' ? ' Note: a postal address source must be set (below) before a campaign can go out.' : '');
  }
  $('#nl-send-article').addEventListener('change', () => { state.nlSendNote = ''; sendPickerState(); });
  $('#nl-send-preview').addEventListener('click', () => { const id = $('#nl-send-article').value; if (id) previewArticle(id); });
  $('#nl-send-btn').addEventListener('click', async () => {
    const o = state.nl, id = $('#nl-send-article').value;
    const a = (state.nlArticles || []).find(i => i.id === id);
    if (!a || !o || !o.group) return;
    const again = a.status === 'sent';
    const who = `${fmt(o.group.active)} active subscriber${o.group.active === 1 ? '' : 's'} in "${o.group.title}"`;
    if (!confirm(again
      ? `"${a.title}" was already emailed to subscribers${a.sentAt ? ' on ' + when(a.sentAt) : ''}.\n\nSend it AGAIN to ${who} now? Everyone in the group receives it, including people who got it before. This cannot be undone.`
      : `Send "${a.title}" to ${who} now?\n\nThis sends a real email campaign and cannot be undone.`)) return;
    const btn = $('#nl-send-btn'); btn.disabled = true; $('#nl-send-state').textContent = 'Sending…';
    try {
      const r = await api('newsletter/articles/action', { method: 'POST', body: { id, action: 'send', again: again || undefined } });
      const res = r.result || {};
      const text = res.sent && res.sent.length ? `Sent "${a.title}" to the subscribers.` : `Not sent: ${res.paused || (res.failed && res.failed.length ? 'the send failed (see "New-article announcements")' : 'nothing to send')}.`;
      say(text);
      state.nlSendNote = text;
      $('#nl-article').dataset.loaded = ''; $('#nl-article').replaceChildren(h('option', { value: '' }, 'Latest article'));
      await loadNewsletter();
    } catch (e) { fail(e); sendPickerState(); }
  });
  async function setSetting(key, value, done) {
    try { await api('newsletter/settings', { method: 'POST', body: { key, value } }); say(done); loadNewsletter(); }
    catch (e) { fail(e); loadNewsletter(); }
  }
  async function articleAct(a, action) {
    if (action === 'send' && !confirm(`Send "${a.title}" to all active subscribers now?\n\nThis sends a real email campaign and cannot be undone.`)) return;
    if (action === 'skip' && !confirm(`Skip "${a.title}"? It will never be emailed.`)) return;
    try {
      const r = await api('newsletter/articles/action', { method: 'POST', body: { id: a.id, action } });
      say(action === 'skip' ? 'Skipped.' : r.result && r.result.sent.length ? 'Campaign sent.' : `Not sent: ${(r.result && (r.result.paused || (r.result.failed.length ? 'failed, see the note' : 'nothing to send'))) || 'see the note'}.`);
      loadNewsletter();
    } catch (e) { fail(e); }
  }
  $('#nl-subs').addEventListener('change', e => {
    const on = e.target.checked;
    if (on && !confirm('Turn on public subscriptions?\n\nThe sign-up form on the website starts accepting addresses and sends confirmation emails.')) { e.target.checked = false; return; }
    setSetting('subscriptions', on, on ? 'Public subscriptions are on.' : 'Public subscriptions are off.');
  });
  $('#nl-automation').addEventListener('change', e => {
    const on = e.target.checked;
    if (on && !confirm('Turn on automatic new-article emails?\n\nFrom now on, every new article is emailed to all active subscribers after it is deployed.')) { e.target.checked = false; return; }
    setSetting('automation', on, on ? 'Automatic article emails are on.' : 'Automatic article emails are off.');
  });
  $('#nl-group-save').addEventListener('click', () => {
    const v = $('#nl-group').value;
    if (!v) return say('Select a group first.', true);
    if (!confirm(`Use "${$('#nl-group').selectedOptions[0].textContent}" as the production subscriber group?\n\nConfirmed subscribers are added to it and article campaigns are sent to it.`)) return;
    setSetting('group_id', v, 'Production group saved.');
  });
  $('#nl-testgroup-btn').addEventListener('click', async () => {
    if (!confirm('Set up the isolated test group?\n\nThe group is found or created in Sender.net and contains only your own signed-in address. No email is sent.')) return;
    try { const r = await api('newsletter/test-group', { method: 'POST', body: {} }); say(`Test group ready: ${r.group.title} (id ${r.group.id})${r.created ? ', created' : ''}; member ${r.member}.`); loadNewsletter(); }
    catch (e) { fail(e); }
  });
  $('#nl-address-save').addEventListener('click', () => {
    const v = $('#nl-address').value;
    if (v === 'sender' && !confirm('Use the postal address from your Sender.net Company info?\n\nSender.net inserts it in the footer of every campaign; every recipient sees it. Check that Account settings → Company info holds the address you want to show, then verify it with a test campaign.')) return;
    setSetting('address_source', v, 'Postal address source saved.');
  });
  $('#nl-unsub-save').addEventListener('click', () => setSetting('unsubscribe_tag', $('#nl-unsub-tag').value, 'Unsubscribe merge tag saved.'));
  $('#nl-refresh').addEventListener('click', loadNewsletter);
  $('#nl-run').addEventListener('click', async () => {
    try {
      const r = await api('newsletter/run', { method: 'POST', body: {} });
      say(r.message || `Checked: ${r.discovered} new, ${r.sent.length} sent, ${r.held} waiting, ${r.skipped} skipped${r.notReachable ? `, ${r.notReachable} not reachable yet` : ''}${r.paused ? `; paused: ${r.paused}` : ''}.`);
      loadNewsletter();
    } catch (e) { fail(e); }
  });
  async function loadSubscribers() {
    try {
      const q = state.nlQuery, s = $('#nl-status').value;
      const r = await api(q ? `newsletter/subscribers?email=${encodeURIComponent(q)}` : `newsletter/subscribers?page=${state.nlPage}&limit=25${s ? '&status=' + s : ''}`);
      const rows = r.items.map(x => [x.email, h('span', { class: 'pill ' + x.status }, x.status.replace('_', ' ')),
        x.transactional ? h('span', { class: 'pill ' + x.transactional }, x.transactional.replace('_', ' ')) : '—',
        when(x.created), x.unsubscribedAt ? when(x.unsubscribedAt) : x.bouncedAt ? 'bounced ' + when(x.bouncedAt) : '',
        h('div', { class: 'row-actions' },
          x.status === 'active' ? h('button', { type: 'button', onclick: () => subAct(x.email, 'unsubscribe') }, 'Unsubscribe') : null,
          x.transactional === 'unsubscribed' ? h('button', { type: 'button', onclick: () => subAct(x.email, 'transactional_on') }, 'Allow confirmation emails') : null,
          h('button', { type: 'button', class: 'danger', onclick: () => subAct(x.email, 'delete') }, 'Delete'))]);
      $('#nl-subscribers').replaceChildren(rows.length ? table(['Email', 'Newsletter', 'Confirmation emails', 'Subscribed', 'Unsubscribed / bounced', ''], rows) : empty(q ? 'No subscriber with this address.' : r.filtered ? 'No subscriber with this status on this page.' : 'No subscribers yet.'),
        q ? '' : h('div', { class: 'pager' }, `Page ${r.page} of ${r.pages} · ${fmt(r.total)} ${r.filtered ? 'with this status' : 'website subscribers'}`,
          h('button', { type: 'button', class: 'btn', disabled: r.page <= 1, onclick: () => { state.nlPage--; loadSubscribers(); } }, '← Previous'),
          h('button', { type: 'button', class: 'btn', disabled: r.page >= r.pages, onclick: () => { state.nlPage++; loadSubscribers(); } }, 'Next →')),
        q || !r.counts ? '' : h('p', { class: 'muted small' }, Object.entries(r.counts).map(([k, n]) => `${k.replace('_', ' ')}: ${fmt(n)}`).join(' · ') + (r.truncated ? ' · only the first 2,500 contacts in the Sender.net account were checked' : '')));
    } catch (e) { $('#nl-subscribers').replaceChildren(empty(e.message)); }
  }
  async function subAct(email, action) {
    const msg = action === 'delete' ? `Delete ${email} from Sender.net?\n\nThis removes the contact and its history and deletes the consent record. It cannot be undone.`
      : action === 'transactional_on' ? `Allow confirmation and welcome emails to ${email} again?\n\nOnly do this if the person asked for it (for example, to subscribe again). It does not subscribe them: they still have to sign up and confirm.`
      : `Unsubscribe ${email}?\n\nThey will stop receiving newsletter emails. They can only come back by subscribing and confirming again.`;
    if (!confirm(msg)) return;
    try { const r = await api('newsletter/subscribers/action', { method: 'POST', body: { email, action } }); say(action === 'delete' ? `Deleted. ${r.note || ''}` : action === 'transactional_on' ? 'Confirmation emails allowed again. The person can now sign up on the website.' : 'Unsubscribed.'); loadSubscribers(); }
    catch (e) { fail(e); }
  }
  $('#nl-search-form').addEventListener('submit', e => { e.preventDefault(); state.nlQuery = $('#nl-q').value.trim(); state.nlPage = 1; loadSubscribers(); });
  $('#nl-clear').addEventListener('click', () => { $('#nl-q').value = ''; state.nlQuery = ''; state.nlPage = 1; loadSubscribers(); });
  $('#nl-status').addEventListener('change', () => {
    const s = $('#nl-status').value;
    $('#nl-export').href = 'api/newsletter/subscribers.csv' + (s ? '?status=' + s : '');
    state.nlPage = 1; if (!state.nlQuery) loadSubscribers();
  });
  async function loadCampaigns() {
    try {
      const r = await api(`newsletter/campaigns?page=${state.nlCampPage}`);
      const body = h('tbody');
      const KIND = { article: 'article', test: 'test', other: 'other' };
      for (const c of r.items) {
        const tr = h('tr', {}, ...[c.subject || c.title, KIND[c.kind] || '', h('span', { class: 'pill ' + String(c.status).toLowerCase() }, c.status), c.sentAt ? when(c.sentAt) : c.scheduledAt ? 'scheduled ' + when(c.scheduledAt) : '—',
          fmt(c.recipients), fmt(c.sent), fmt(c.opens), fmt(c.clicks), fmt(c.bounces),
          h('button', { type: 'button', class: 'btn', onclick: async ev => {
            ev.target.disabled = true;
            try {
              const s = await api(`newsletter/campaigns/${encodeURIComponent(c.id)}/stats`);
              tr.after(h('tr', { class: 'stats-row' }, h('td', { colspan: '10' }, `Recipients ${fmt(s.recipients)} · sent ${fmt(s.sent)} · opens ${fmt(s.opens)} · clicks ${fmt(s.clicks)} · hard bounces ${fmt(s.hardBounces)} · soft bounces ${fmt(s.softBounces)} · unsubscribes ${fmt(s.unsubscribes)} · spam complaints ${fmt(s.complaints)}`)));
            } catch (e) { fail(e); ev.target.disabled = false; }
          } }, 'Details')].map((v, i) => h('td', { class: i >= 4 && i <= 8 ? 'num' : null }, v)));
        body.append(tr);
      }
      $('#nl-campaigns').replaceChildren(r.items.length ? h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Campaign', 'Type', 'Status', 'Sent', 'Recipients', 'Sent count', 'Opens', 'Clicks', 'Bounces', ''].map((t, i) => h('th', { scope: 'col', class: i >= 4 && i <= 8 ? 'num' : null }, t)))), body)) : empty('No campaigns yet.'),
        h('p', { class: 'small muted' }, 'Sender.net figures. Sender.net does not confirm delivery, so no delivered figure is shown. Opens and clicks stay empty when tracking is off.'),
        r.pages > 1 ? h('div', { class: 'pager' }, `Page ${r.page} of ${r.pages}`,
          h('button', { type: 'button', class: 'btn', disabled: r.page <= 1, onclick: () => { state.nlCampPage--; loadCampaigns(); } }, '← Previous'),
          h('button', { type: 'button', class: 'btn', disabled: r.page >= r.pages, onclick: () => { state.nlCampPage++; loadCampaigns(); } }, 'Next →')) : '');
    } catch (e) { $('#nl-campaigns').replaceChildren(empty(e.message)); }
  }
  const tplQuery = () => { const t = $('#nl-template').value, a = $('#nl-article').value; return { t, a }; };
  $('#nl-template').addEventListener('change', () => { $('#nl-article').disabled = $('#nl-template').value !== 'article'; });
  async function showPreview(t, a) {
    try {
      const qs = `template=${t}${t === 'article' && a ? '&article=' + encodeURIComponent(a) : ''}`;
      const r = await api(`newsletter/preview?${qs}`);
      $('#nl-subject').textContent = r.subject; $('#nl-preheader').textContent = r.preheader;
      $('#nl-text').textContent = r.text;
      $('#nl-open').href = `api/newsletter/preview.html?${qs}`;
      $('#nl-preview').hidden = false;
      $('#nl-preview').scrollIntoView({ block: 'nearest' });
    } catch (e) { fail(e); }
  }
  function previewArticle(id) {
    $('#nl-template').value = 'article'; $('#nl-article').disabled = false;
    if (![...$('#nl-article').options].some(o => o.value === id)) $('#nl-article').append(h('option', { value: id }, id));
    $('#nl-article').value = id;
    showPreview('article', id);
  }
  $('#nl-preview-btn').addEventListener('click', () => { const { t, a } = tplQuery(); showPreview(t, a); });
  $('#nl-test-btn').addEventListener('click', async () => {
    const { t, a } = tplQuery();
    if (!confirm('Send a test of this template to your own signed-in address?\n\nIt counts toward the monthly email allowance.')) return;
    try { const r = await api('newsletter/test', { method: 'POST', body: { template: t, article: t === 'article' && a ? a : undefined } }); say(`Test email sent to ${r.to}.`); }
    catch (e) { fail(e); }
  });
  $('#nl-testcamp-btn').addEventListener('click', async () => {
    const a = $('#nl-article').value;
    if (!confirm('Send a real Sender.net test campaign of the new-article email to the isolated test group?\n\nOnly the test group (your own address) receives it. It counts toward the monthly allowance.')) return;
    try {
      const r = await api('newsletter/test-campaign', { method: 'POST', body: { article: a || undefined } });
      say(`Test campaign ${r.campaignId} sent to ${r.recipients} test recipient${r.recipients === 1 ? '' : 's'} (unsubscribe tag ${r.unsubscribeTag}). Check the email's unsubscribe link and footer.`);
      loadNewsletter();
    } catch (e) { fail(e); }
  });

  // ---- start ----
  (async () => {
    try {
      const s = await api('session');
      state.csrf = s.csrf;
      $('#who').textContent = s.email + (s.environment !== 'production' ? ` · ${s.environment}` : '');
      const initial = (location.hash || '').slice(1);
      showTab(['overview', 'analytics', 'moderation', 'feedback', 'content', 'newsletter', 'audit'].includes(initial) ? initial : 'overview');
    } catch (e) {
      fail(e);
      for (const p of $$('.panel')) p.hidden = true;
    }
  })();
})();
