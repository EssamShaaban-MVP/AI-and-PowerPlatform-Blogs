// Generates the 1200x630 Open Graph (share) images into public/og/, in the site's own design: the hero "silk cloud"
// backdrop (same shader and palettes as src/components/HeroCloud.astro), Urbanist type, the accent gradient on the
// highlighted words and the portrait in the glass frame from the home hero. Light theme by default; --dark for the dark one.
// Run after adding or renaming an article:  npm run og
// Only some images:  npm run og -- tools   (renders the files whose path starts with the given prefix)
// Renders with a locally installed Edge or Chrome through playwright-core (no browser download needed).
// Uses only the portrait, the official MVP badge and real page/article text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const out = path.join(pub, 'og');
const args = process.argv.slice(2);
// The site's light theme is what link previews show. The dark design is kept: npm run og -- --dark
const light = !args.includes('--dark');
const only = args.find((a) => !a.startsWith('--')) || '';
for (const d of ['blog', 'tools', 'patterns']) fs.mkdirSync(path.join(out, d), { recursive: true });
const { tools, TOOLS_PAGE } = await import('../src/data/tools.ts');
const { patternCatalog } = await import('../src/data/agentic-patterns.ts');

const W = 1200, H = 630;
const dataUri = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
const font = dataUri(path.join(root, 'node_modules/@fontsource-variable/urbanist/files/urbanist-latin-wght-normal.woff2'), 'font/woff2');
const portrait = dataUri(path.join(pub, 'essam-shaaban-hero-880.webp'), 'image/webp');
const badge = dataUri(path.join(pub, 'badges', 'microsoft-mvp-2026-2027-128.webp'), 'image/webp');

// The page every card is drawn in. Card text is filled in per image by draw() below.
const page = `<!doctype html><html class="${light ? 'light' : ''}"><head><meta charset="utf-8"><style>
@font-face{font-family:Urbanist;src:url(${font}) format('woff2');font-weight:100 900}
*{box-sizing:border-box;margin:0}
:root{--bg:#080e1b;--ink:#eef4fc;--ink2:#a9bace;--chip:#b9e4fb;--dot:#4cb8ff;--role:#8fcff2;--sh:8,14,27;
  --grad:linear-gradient(100deg,#8fe5ff 0%,#4b9eff 60%,#aea0ff 100%);
  --g1:rgba(255,255,255,.10);--g2:rgba(255,255,255,.035);--gb:rgba(255,255,255,.13);--gr:rgba(255,255,255,.22);--gd:rgba(0,0,0,.8);--grid:#ffffff08;
  --fb:rgba(255,255,255,.06);--fr:rgba(255,255,255,.25);--fe:rgba(255,255,255,.12);--fg:rgba(76,184,255,.45);
  --p1:rgba(76,184,255,.22);--p2:rgba(58,76,102,.55);--p3:rgba(35,50,74,.42);--p4:rgba(18,27,43,.30)}
:root.light{--bg:#f5f7fa;--ink:#0e1f36;--ink2:#44566c;--chip:#0b4f8a;--dot:#0067b8;--role:#0b5fa8;--sh:245,247,250;
  --grad:linear-gradient(100deg,#0067b8 0%,#1d6fe0 55%,#4f46d6 100%);
  --g1:rgba(255,255,255,.78);--g2:rgba(255,255,255,.5);--gb:rgba(255,255,255,.9);--gr:rgba(255,255,255,1);--gd:rgba(14,31,54,.30);--grid:#0e1f360a;
  --fb:rgba(255,255,255,.55);--fr:rgba(255,255,255,1);--fe:rgba(14,31,54,.08);--fg:rgba(0,103,184,.35);
  --p1:rgba(0,103,184,.16);--p2:rgba(240,246,253,.66);--p3:rgba(214,228,245,.50);--p4:rgba(184,205,232,.40)}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:var(--bg);font-family:Urbanist,sans-serif;color:var(--ink)}
canvas{position:absolute;inset:0;width:${W}px;height:${H}px}
/* Darker on the left so the text always reads, like the hero's text column. */
.shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(var(--sh),.78) 0%,rgba(var(--sh),.5) 48%,rgba(var(--sh),.08) 78%,transparent),
  linear-gradient(to top,rgba(var(--sh),.55),transparent 32%)}
.grid{position:absolute;inset:0;background:linear-gradient(var(--grid) 1px,transparent 1px) 0 0/72px 72px,linear-gradient(90deg,var(--grid) 1px,transparent 1px) 0 0/72px 72px;
  -webkit-mask-image:radial-gradient(ellipse 60% 70% at 30% 40%,#000 30%,transparent 80%)}
.glass{background:linear-gradient(180deg,var(--g1),var(--g2));border:1px solid var(--gb);
  box-shadow:inset 0 1px 0 var(--gr),inset 0 -1px 0 rgba(255,255,255,.05),0 24px 48px -30px var(--gd)}
.copy{position:absolute;left:72px;top:64px;bottom:58px;width:600px;display:flex;flex-direction:column}
.eyebrow{align-self:flex-start;display:inline-flex;align-items:center;gap:10px;padding:9px 18px 9px 14px;border-radius:999px;
  font-size:16px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--chip)}
.eyebrow:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--dot);box-shadow:0 0 10px var(--dot)}
.title{margin-top:30px;font-weight:700;line-height:1.1;letter-spacing:-.03em;text-wrap:balance}
.accent{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{margin-top:22px;font-size:23px;line-height:1.45;color:var(--ink2);font-weight:500}
.by{margin-top:auto;align-self:flex-start;display:flex;align-items:center;gap:14px;padding:9px 24px 9px 9px;border-radius:999px}
.by img{width:48px;height:48px;border-radius:50%}
.by b{display:block;font-size:20px;font-weight:700;color:var(--ink)}
.by span{display:block;margin-top:2px;font-size:15px;font-weight:500;color:var(--role)}
/* The portrait in the hero's glass frame: a thin, mostly clear rim and a faint accent glow behind the head. */
.frame{position:absolute;right:72px;top:58px;width:410px;height:514px;padding:7px;border-radius:28px;
  box-shadow:inset 0 1px 0 var(--fr),inset 0 0 0 1px var(--fe),0 30px 60px -30px var(--fg);
  background:var(--fb)}
.frame img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 18%;border-radius:22px;
  background:radial-gradient(40% 32% at 52% 26%,var(--p1),transparent 100%),
             radial-gradient(85% 85% at 52% 30%,var(--p2) 0%,var(--p3) 50%,var(--p4) 100%)}
</style></head><body>
<canvas width="${W}" height="${H}"></canvas><div class="shade"></div><div class="grid"></div>
<div class="copy"><span class="eyebrow glass" id="eyebrow"></span><h1 class="title" id="title"></h1><p class="sub" id="sub"></p>
  <div class="by glass"><img src="${badge}" alt=""><div><b>Essam Shaaban</b><span>Power Platform Solution Architect · Agentic AI Engineer · Microsoft MVP</span></div></div></div>
<figure class="frame"><img src="${portrait}" alt=""></figure>
<script>
  // Same shader and palettes as the home hero (src/components/HeroCloud.astro), drawn once as a still frame.
  const cv = document.querySelector('canvas'), gl = cv.getContext('webgl', { preserveDrawingBuffer: true });
  const FRAG = \`precision mediump float;uniform vec2 R;uniform float T,L;uniform vec3 C1,C2,C3,BG;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
    void main(){vec2 p=(gl_FragCoord.xy-.5*R)/R.y*1.5;float t=T*.05;
      float f=fbm(p+vec2(fbm(p+t),fbm(p-t+3.))*1.7);float g=fbm(p*1.25+f*2.2+t);float sp=pow(smoothstep(.42,.78,g),3.);
      vec3 dark=(mix(BG,C2,f*.8)+C1*sp*.55+C3*pow(sp,4.)*.45)*(1.-.35*length(p*.55));
      vec3 light=mix(mix(BG,C2,f*.95),C1,sp*.5);light=mix(light,C3,pow(sp,4.)*.22);light=mix(light,BG,.18*length(p*.45));
      gl_FragColor=vec4(mix(dark,light,L),1);}\`;
  if (gl) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (k) => gl.getUniformLocation(pr, k), rgb = (x) => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255);
    const [bg, c2, c1, c3] = ${light ? "['#f5f7fa', '#bdd6f2', '#7cbcf5', '#0067b8']" : "['#080e1b', '#12305a', '#4cb8ff', '#86d5ff']"};
    gl.uniform3fv(U('BG'), rgb(bg)); gl.uniform3fv(U('C2'), rgb(c2)); gl.uniform3fv(U('C1'), rgb(c1)); gl.uniform3fv(U('C3'), rgb(c3));
    gl.uniform2f(U('R'), ${W}, ${H}); gl.uniform1f(U('T'), 12); gl.uniform1f(U('L'), ${light ? 1 : 0}); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Fill one card; the title shrinks step by step until it fits in its lines and the column.
  window.draw = ({ eyebrow, title, accent, subtitle, size, minSize, maxLines }) => {
    document.getElementById('eyebrow').textContent = eyebrow;
    const t = document.getElementById('title');
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const i = accent ? title.lastIndexOf(accent) : -1;
    t.innerHTML = i < 0 ? esc(title) : esc(title.slice(0, i)) + '<span class="accent">' + esc(accent) + '</span>' + esc(title.slice(i + accent.length));
    const sub = document.getElementById('sub'); sub.textContent = subtitle || ''; sub.hidden = !subtitle;
    for (let s = size; s >= minSize; s -= 2) {
      t.style.fontSize = s + 'px';
      if (t.scrollHeight <= Math.ceil(s * 1.1 * maxLines) + 2) break;
    }
  };
</script></body></html>`;

let browser;
for (const channel of ['msedge', 'chrome', undefined]) {
  try { browser = await chromium.launch({ channel, headless: true }); break; } catch { /* try the next browser */ }
}
if (!browser) throw new Error('No Edge or Chrome found for rendering the share images.');
const tab = await browser.newPage({ viewport: { width: W, height: H } });
await tab.setContent(page, { waitUntil: 'load' });
await tab.evaluate(() => document.fonts.ready);

async function render({ file, eyebrow, title, accent = '', subtitle = '', size = 60, minSize = 40, maxLines = 3 }) {
  if (only && !file.startsWith(only)) return;
  await tab.evaluate((c) => window.draw(c), { eyebrow, title, accent, subtitle, size, minSize, maxLines });
  const png = await tab.screenshot({ type: 'png' });
  await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(out, file));
  console.log('og/' + file);
}

function frontmatter(file) {
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const data = {};
  if (m) for (const l of m[1].split(/\r?\n/)) {
    const kv = l.match(/^(\w+):\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1');
  }
  return data;
}

try {
  // Page titles and highlighted words as they appear on the pages themselves.
  await render({ file: 'home.jpg', eyebrow: 'Microsoft MVP · Business Applications', title: 'Power Platform Solution Architect & Agentic AI Engineer', accent: 'Agentic AI Engineer', subtitle: 'Microsoft Foundry · Copilot Studio · Azure', size: 56, maxLines: 4 });
  await render({ file: 'certifications.jpg', eyebrow: 'Microsoft credentials', title: 'Verified credentials, at a glance', accent: 'at a glance', subtitle: 'Certifications and badges, verified on Microsoft Learn' });
  await render({ file: 'blog.jpg', eyebrow: 'Technical blog', title: 'Technical Articles & Insights', accent: 'Insights', subtitle: 'Power Apps · Power Automate · Dataverse · Agentic AI' });

  // Tools: the landing page and every available tool (from src/data/tools.ts).
  await render({ file: TOOLS_PAGE.ogImage.replace(/^\/og\//, ''), eyebrow: 'Tools', title: TOOLS_PAGE.title, accent: 'AI Labs', subtitle: TOOLS_PAGE.ogSubtitle });
  for (const t of tools.filter((t) => t.status === 'available' && !t.href)) {   // tools with an href use their page's image
    await render({ file: t.seo.ogImage.replace(/^\/og\//, ''), eyebrow: 'Interactive tool', title: t.name, accent: t.name.split(' ').at(-1), subtitle: t.seo.ogSubtitle ?? t.category });
  }

  // Agentic AI pattern reference pages (/tools/agent-orchestration/<slug>/): one image per pattern, from the central dataset.
  for (const p of patternCatalog) {
    await render({ file: `patterns/${p.slug}.jpg`, eyebrow: 'Agentic AI pattern', title: p.title, subtitle: p.kind, size: 58 });
  }

  // Articles: category, title and publish date with the reading time.
  const blogDir = path.join(root, 'src', 'content', 'blog');
  for (const f of fs.readdirSync(blogDir).filter((f) => f.endsWith('.md'))) {
    const d = frontmatter(path.join(blogDir, f));
    if (d.draft === 'true') continue;
    const date = d.date ? new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
    const sub = [date, d.readingMinutes && `${d.readingMinutes} min read`].filter(Boolean).join(' · ');
    await render({ file: `blog/${f.replace(/\.md$/, '')}.jpg`, eyebrow: d.category || 'Article', title: d.title, subtitle: sub, size: 50, minSize: 36, maxLines: 4 });
  }
} finally {
  await browser.close();
}
