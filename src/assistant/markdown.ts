// Safe Markdown renderer for assistant answers. Builds DOM nodes with createElement/textContent only — no innerHTML,
// no HTML passthrough, no images, no scripts — so model output can never inject markup. Supported: headings,
// paragraphs, bullet/numbered lists, tables, block quotes, fenced code (with copy button and light highlighting),
// inline code, bold, italic and citation markers ([W1], [M2]) that link to source cards. Links are rendered only for
// URLs on the allowlist (this site and official Microsoft hosts); anything else stays plain text.

export interface RenderOptions {
  /** Citation labels that exist for this answer; other [X#] markers are removed. */
  citations?: Set<string>;
  onCite?: (id: string) => void;
  isAllowedUrl?: (url: string) => boolean;
  onCopy?: (text: string) => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function defaultAllowedUrl(u: string): boolean {
  try {
    const url = new URL(u, location.href);
    if (url.origin === location.origin) return true;
    return url.protocol === 'https:' && /^(learn|docs|techcommunity|azure|devblogs)\.microsoft\.com$/.test(url.hostname);
  } catch { return false; }
}

const KW = /\b(const|let|var|function|return|if|else|for|while|await|async|import|from|export|class|new|try|catch|throw|def|self|None|True|False|public|private|static|void|string|int|bool|using|namespace|var|Set|Patch|Collect|Filter|LookUp|If|Navigate|true|false|null|undefined)\b/g;

/** Minimal, safe highlighting: comments, strings, numbers and common keywords, as text spans. */
function highlight(code: string, into: HTMLElement) {
  const re = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)/g;
  let last = 0;
  const plain = (s: string) => {
    let i = 0;
    for (const m of s.matchAll(KW)) { into.append(s.slice(i, m.index)); into.append(el('span', 'tk-k', m[0])); i = m.index! + m[0].length; }
    into.append(s.slice(i));
  };
  for (const m of code.matchAll(re)) {
    plain(code.slice(last, m.index));
    into.append(el('span', m[1] ? 'tk-c' : m[2] ? 'tk-s' : 'tk-n', m[0]));
    last = m.index! + m[0].length;
  }
  plain(code.slice(last));
}

function inline(text: string, into: HTMLElement, o: RenderOptions) {
  // Tokens: `code`, **bold**, *italic*/_italic_, [label](url), [W1]-style citations, bare https URLs.
  const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*|_[^_\n]+_)|(\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\))|(\[([WM]\d{1,2}(?:\s*[,;]\s*[WM]\d{1,2})*)\])|(https:\/\/[^\s)<>\]]+)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    into.append(text.slice(last, m.index));
    last = m.index! + m[0].length;
    if (m[1]) into.append(el('code', '', m[1].slice(1, -1)));
    else if (m[2]) { const b = el('strong'); inline(m[2].slice(2, -2), b, o); into.append(b); }
    else if (m[3]) { const i = el('em'); inline(m[3].slice(1, -1), i, o); into.append(i); }
    else if (m[4]) {
      const url = m[6];
      if ((o.isAllowedUrl ?? defaultAllowedUrl)(url)) into.append(link(m[5], url));
      else into.append(m[5]); // unknown destination: keep the words, drop the link
    } else if (m[7]) {
      // "[W1]" or a group "[W1, W2]": one button per label that has a validated source
      for (const id of m[8].split(/\s*[,;]\s*/)) {
        if (o.citations?.has(id)) {
          const b = el('button', 'as-cite', id);
          b.type = 'button';
          b.setAttribute('aria-label', `Source ${id}`);
          b.addEventListener('click', () => o.onCite?.(id));
          into.append(b);
        } else if (!o.citations) into.append(el('span', 'as-cite is-pending', id)); // still streaming
        // else: marker without a retrieved source → removed
      }
    } else if (m[9]) {
      const url = m[9].replace(/[.,;:]+$/, '');
      if ((o.isAllowedUrl ?? defaultAllowedUrl)(url)) { into.append(link(url, url)); into.append(m[9].slice(url.length)); }
      else into.append(m[9]);
    }
  }
  into.append(text.slice(last));
}

/** Anchor for an allowlisted URL; anything else (javascript:, data:, other hosts) becomes plain text in a span. */
export function link(label: string, url: string): HTMLAnchorElement {
  const a = el('a', '', label);
  let u: URL;
  try { u = new URL(url, location.href); } catch { return el('span', '', label) as unknown as HTMLAnchorElement; }
  if (!defaultAllowedUrl(u.href) || !/^https?:$/.test(u.protocol)) return el('span', '', label) as unknown as HTMLAnchorElement;
  a.href = u.href;
  if (u.origin !== location.origin) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  return a;
}

function codeBlock(code: string, lang: string, o: RenderOptions): HTMLElement {
  const wrap = el('div', 'as-code');
  wrap.dir = 'ltr';
  const bar = el('div', 'as-code-bar');
  bar.append(el('span', 'as-code-lang', lang || 'code'));
  const copy = el('button', 'as-code-copy', 'Copy');
  copy.type = 'button';
  copy.setAttribute('aria-label', 'Copy code');
  copy.addEventListener('click', () => { o.onCopy?.(code); copy.textContent = 'Copied'; setTimeout(() => (copy.textContent = 'Copy'), 1500); });
  bar.append(copy);
  const pre = el('pre');
  const c = el('code');
  highlight(code, c);
  pre.append(c);
  wrap.append(bar, pre);
  return wrap;
}

/** Render Markdown into a fragment. Safe for untrusted input. */
export function renderMarkdown(src: string, o: RenderOptions = {}): DocumentFragment {
  const frag = document.createDocumentFragment();
  const lines = src.replace(/\r/g, '').split('\n');
  let i = 0;
  const isTableSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^\s*(```|~~~)\s*([\w#+.-]*)/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++; // closing fence (or end while streaming)
      frag.append(codeBlock(body.join('\n'), fence[2], o));
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { const n = el(h[1].length <= 2 ? 'h3' : 'h4', 'as-h'); inline(h[2], n, o); frag.append(n); i++; continue; }
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const table = el('table', 'as-table');
      const thead = el('thead'), tr = el('tr');
      cells(line).forEach(c => { const th = el('th'); inline(c, th, o); tr.append(th); });
      thead.append(tr); table.append(thead);
      const tbody = el('tbody');
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        const r = el('tr');
        cells(lines[i]).forEach(c => { const td = el('td'); inline(c, td, o); r.append(td); });
        tbody.append(r); i++;
      }
      table.append(tbody);
      const scroller = el('div', 'as-table-wrap'); scroller.append(table); frag.append(scroller);
      continue;
    }
    const li = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const list = el(ordered ? 'ol' : 'ul', 'as-list');
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m || /\d/.test(m[2]) !== ordered) break;
        const item = el('li');
        inline(m[3], item, o);
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) { item.append(' '); inline(lines[i].trim(), item, o); i++; }
        list.append(item);
      }
      frag.append(list);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const q = el('blockquote');
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      inline(buf.join(' '), q, o);
      frag.append(q);
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*(```|~~~)|\s*([-*+]|\d+[.)])\s+|\s*>)/.test(lines[i])) buf.push(lines[i++].trim());
    if (!buf.length) { buf.push(lines[i++]); }
    const p = el('p');
    inline(buf.join(' '), p, o);
    frag.append(p);
  }
  return frag;
}

/** Plain text of an answer for "Copy response": markdown kept, citation markers removed. */
export const plainAnswer = (md: string) => md.replace(/\s?\[[WM]\d{1,2}(?:\s*[,;]\s*[WM]\d{1,2})*\]/g, '').trim();
