// Browser-side local provider (the production path while AI is off): which questions are answered instantly without
// AI, which go to the AI Worker / local search, and what local search returns. Uses the built site index files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalProvider, contextualSuggestions } from '../../src/assistant/local-provider.ts';
import { loadIndex } from '../../src/assistant/retrieval.ts';
import type { Context, Index } from '../../src/assistant/types.ts';
import { dataset } from './helpers.ts';

const index: Index = JSON.parse(readFileSync('dist/assistant-index.json', 'utf8'));
const k = loadIndex(JSON.parse(readFileSync('dist/voila/search.json', 'utf8')));
const ctx = (page: Context['page'] = { path: '/', type: 'home' }): Context => ({ index, path: page.path, page, current: index.articles.find(a => a.url === page.path) });
const lp = new LocalProvider(async () => k);

test('profile, credential and navigation questions are answered instantly (no AI)', () => {
  for (const q of ['Who is Essam Shaaban?', 'What certifications does Essam hold?', 'Is Essam a Microsoft MVP?', 'Where can I find the Pattern Explorer?', 'How can I contact Essam?', 'Show me the latest articles', 'hi', 'AB-100']) {
    assert.ok(lp.quick(q, ctx()), q);
  }
});

test('technical, architecture and learning questions are not short-circuited by quick answers', () => {
  const ids = new Set(['ms-01', 'ms-02', 'ms-03', 'ms-04', 'ms-05', 'ms-06', 'arch-01', 'arch-02', 'arch-03', 'arch-04', 'arch-05', 'learn-01', 'learn-02', 'sec-06', 'web-04', 'web-06', 'web-07']);
  for (const c of dataset.filter(x => ids.has(x.id))) assert.equal(lp.quick(c.q, ctx()), null, c.id);
  for (const q of ['Help me design a multi-agent architecture with independent validation and human approval', 'How do I connect Power Apps to Dataverse?', 'How many agents can a Copilot Studio solution have?']) assert.equal(lp.quick(q, ctx()), null, q);
});

test('local architecture advisor returns a validated card from the catalog', async () => {
  const r = await lp.respond('Help me design a multi-agent architecture with independent validation and human approval', ctx());
  assert.equal(r.intent, 'architecture');
  assert.ok(r.card && r.card.patterns.some(p => p.id === 'makerchecker') && r.card.patterns.some(p => p.id === 'human'));
});

test('local passage search returns anchored website passages', async () => {
  const r = await lp.respond('How do I convert email files in SharePoint to PDF?', ctx());
  assert.ok(r.passages?.length, r.intent);
  assert.match(r.passages![0].url, /^\/blog\/converting-email-files-in-sharepoint\/(#[a-z0-9-]+)?$/);
});

test('named patterns are explained with reference and explorer links', async () => {
  const r = await lp.respond('Explain the Maker-Checker pattern', ctx());
  assert.equal(r.intent, 'pattern');
  assert.deepEqual(r.links?.map(l => l.url), ['/tools/agent-orchestration/maker-checker/', '/tools/agentic-ai-patterns/?pattern=maker-checker']);
});

test('suggestions follow the page the visitor is on', () => {
  assert.match(contextualSuggestions(ctx({ path: '/tools/agent-orchestration/sequential/', type: 'pattern', id: 'sequential' })).join('|'), /Sequential/);
  assert.match(contextualSuggestions(ctx({ path: '/credentials/', type: 'credentials' })).join('|'), /certification/);
  const art = index.articles[0];
  assert.match(contextualSuggestions(ctx({ path: art.url, type: 'article', id: art.id })).join('|'), /Summarize this article/);
});

test('unknown questions fall back to site navigation, never invented content', async () => {
  const r = await lp.respond('qwertyuiop zxcvbnm', ctx());
  assert.equal(r.intent, 'fallback');
});
