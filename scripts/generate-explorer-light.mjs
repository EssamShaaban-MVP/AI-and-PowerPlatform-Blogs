// Generates src/styles/explorer-light.css: the light-theme colours for the Agentic AI Pattern Explorer and the
// pattern comparison (selectors .agent-stage, .cmp-*, .ag-*, .rb-* in src/styles/explorer.css).
//
// The Explorer's stylesheet was written for a dark stage with hard-coded colours. Instead of hand-maintaining a
// second copy, this script reads every Explorer rule in explorer.css and emits the same rule, scoped to
// :root[data-theme="light"], with only its colour declarations rewritten through a dark-to-light mapping:
//   - dark surfaces become near-white, light text becomes dark ink, bright accents become deeper accents
//     (lightness is mirrored, hue kept), so every foreground/background pair keeps its contrast;
//   - shadows stay dark but softer.
// Layout, sizes and behaviour are untouched; dark mode is untouched (the output only applies in light mode).
//
// Run after changing Explorer colours in explorer.css:   node scripts/generate-explorer-light.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const SRC = new URL('../src/styles/explorer.css', import.meta.url);
const OUT = new URL('../src/styles/explorer-light.css', import.meta.url);
const SCOPE = ':root[data-theme="light"]';
const IS_EXPLORER = /\.(ag|cmp|rb)-|\.agent-stage/;
// Explorer pieces that sit outside the dark stage (the "how to use" steps, "start from your goal" and the compare
// heading) already follow the site theme through its colour tokens, so they are left alone.
const OUTSIDE_STAGE = /\.(ag-start|ag-steps|ag-goal|cmp-head)/;
const COLOR_PROPS = /^(color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-start|-end)?)?(-color)?|outline(-color)?|box-shadow|text-shadow|fill|stroke|caret-color|accent-color|column-rule(-color)?|text-decoration(-color)?|scrollbar-color|filter|--[\w-]+)$/;
const SHADOW_PROPS = /^(box-shadow|text-shadow|filter)$/;

// ---- colour helpers ----
const NAMED = { white: [255, 255, 255], black: [0, 0, 0] };
const toHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const toRgb = ([h, s, l]) => {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
};
// Mirror lightness. Dark surfaces land in a soft near-white band; bright, saturated accents land at a depth that
// keeps text contrast on white (≈ AA); neutrals simply mirror.
const mapRgb = (rgb, line = false) => {
  const [h, s, l] = toHsl(rgb);
  let L = 1 - l, S = s;
  if (line && l < .45) { L = .8 + (.45 - l) * .1; S = Math.min(s, .35); }  // dark borders → visible light-grey lines
  else if (l < .2) { L = .955 + (.2 - l) * .2; S = Math.min(s, .45); }     // page/stage surfaces
  else if (l < .35) { L = .9 + (.35 - l) * .35; S = Math.min(s, .5); }     // raised surfaces
  else if (l > .88) { L = .13 + (1 - l) * .4; S = Math.min(s, .55); }      // near-white text → ink
  else if (s > .45 && l > .5) {                                              // bright accents → deep accents:
    L = .46;                                                                 // darken until AA (4.5:1, with margin)
    while (L > .15 && contrast(toRgb([h, S, L]), SURFACE) < 4.9) L -= .01;   // on tinted chips as well as white
  } else if (l >= .5) {                                                      // light neutral text → mid/dark neutral
    while (L > .15 && contrast(toRgb([h, S, L]), SURFACE) < 4.9) L -= .01;
  }
  return toRgb([h, S, Math.max(0, Math.min(1, L))]);
};
const SURFACE = [218, 233, 243];                                           // tinted chip surface: the hardest case for accent text
function contrast(a, b) {
  const lum = ([r, g, bb]) => [r, g, bb].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + .05) / (y + .05);
}
const hex = n => n.toString(16).padStart(2, '0');
const fmt = ([r, g, b], a) => a == null || a >= 1 ? `#${hex(r)}${hex(g)}${hex(b)}` : `rgba(${r},${g},${b},${+a.toFixed(3)})`;

const COLOR_RE = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)|\b(white|black)\b/gi;
function parse(m) {
  if (m[1]) {
    let h = m[1]; if (h.length <= 4) h = [...h].map(c => c + c).join('');
    return [[0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : null];
  }
  if (m[2]) { let a = m[5] == null ? null : m[5].endsWith('%') ? parseFloat(m[5]) / 100 : +m[5]; return [[+m[2], +m[3], +m[4]], a]; }
  return [NAMED[m[6].toLowerCase()], null];
}
function mapValue(value, shadow, line) {
  return value.replace(COLOR_RE, (...m) => {
    const [rgb, a] = parse(m);
    if (shadow) {
      const [, , l] = toHsl(rgb);
      if (l < .25) return fmt([14, 31, 54], (a ?? 1) * .3);                 // dark shadow → soft ink shadow
      return fmt(mapRgb(rgb), (a ?? 1) * .5);                               // coloured glow → softer, deeper glow
    }
    return fmt(mapRgb(rgb, line), a);
  });
}

// ---- walk explorer.css ----
const root = postcss.parse(readFileSync(SRC, 'utf8'));
const out = postcss.root();
let rules = 0, decls = 0;
root.walkRules(rule => {
  if (rule.parent.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
  const sels = rule.selectors.filter(s => IS_EXPLORER.test(s) && !OUTSIDE_STAGE.test(s) && !s.includes('data-theme'));
  if (!sels.length) return;
  const colourDecls = [];
  rule.walkDecls(d => {
    if (!COLOR_PROPS.test(d.prop)) return;
    COLOR_RE.lastIndex = 0;
    if (!COLOR_RE.test(d.value)) return;
    const v = mapValue(d.value, SHADOW_PROPS.test(d.prop), /^(border|outline|column-rule)/.test(d.prop));
    colourDecls.push(postcss.decl({ prop: d.prop, value: v, important: d.important }));
  });
  if (!colourDecls.length) return;
  const nr = postcss.rule({ selector: sels.map(s => s.startsWith('html') ? s.replace(/^html/, 'html[data-theme="light"]') : `${SCOPE} ${s.replace(/^:root\s*/, '')}`).join(',') });
  colourDecls.forEach(d => nr.append(d)); rules++; decls += colourDecls.length;
  // keep the rule inside the same @media / @supports wrappers
  let target = out, p = rule.parent; const chain = [];
  while (p && p.type === 'atrule') { chain.unshift(p); p = p.parent; }
  for (const at of chain) {
    let found = target.nodes.find(n => n.type === 'atrule' && n.name === at.name && n.params === at.params && n === target.last);
    if (!found) { found = postcss.atRule({ name: at.name, params: at.params }); target.append(found); }
    target = found;
  }
  target.append(nr);
});

// The three agents' colours are set inline (style="--c:…" / "--dot:…" in AboutRobot.astro), so they are
// overridden here, in agent order (Bolt, Nova, Pixel), with deeper tones that read on white.
const AGENT_LIGHT = ['#076a8f', '#5b3fcc', '#0a6b60'];
AGENT_LIGHT.forEach((c, i) => {
  out.append(postcss.rule({ selector: `${SCOPE} .ag-names .ag-name:nth-child(${i + 1}),${SCOPE} .ag-run-agent[data-agent="${i}"]` }).append(postcss.decl({ prop: '--c', value: c, important: true })));
  out.append(postcss.rule({ selector: `${SCOPE} .ag-roles li:nth-child(${i + 1})` }).append(postcss.decl({ prop: '--dot', value: c, important: true })));
});

const header = `/* GENERATED by scripts/generate-explorer-light.mjs from src/styles/explorer.css. Do not edit by hand.
   Light-theme colours for the Agentic AI Pattern Explorer and pattern comparison (${rules} rules, ${decls} declarations). */\n`;
writeFileSync(OUT, header + out.toString().replace(/\n{3,}/g, '\n\n') + '\n');
console.log(`explorer-light.css: ${rules} rules, ${decls} colour declarations`);
