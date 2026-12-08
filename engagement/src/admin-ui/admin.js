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

  // ---- start ----
  (async () => {
    try {
      const s = await api('session');
      state.csrf = s.csrf;
      $('#who').textContent = s.email + (s.environment !== 'production' ? ` · ${s.environment}` : '');
      const initial = (location.hash || '').slice(1);
      showTab(['overview', 'analytics', 'moderation', 'feedback', 'content', 'audit'].includes(initial) ? initial : 'overview');
    } catch (e) {
      fail(e);
      for (const p of $$('.panel')) p.hidden = true;
    }
  })();
})();
