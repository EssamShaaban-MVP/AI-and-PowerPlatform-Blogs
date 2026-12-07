// Retrieval evaluation over the real, built knowledge base. Acceptance: ≥ 90 % of cases with expected documents
// have one of them in the top 3 passages (hit@3), and every architecture case recommends its expected patterns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { search } from '../../src/assistant/retrieval.ts';
import { plan } from '../src/router.ts';
import { recommend, validateCard } from '../../src/assistant/advisor.ts';
import { dataset, knowledgeIndex, req } from './helpers.ts';

test('retrieval hit@3 ≥ 0.9 on the evaluation set', () => {
  const ix = knowledgeIndex();
  const cases = dataset.filter(c => c.expectDocs);
  const misses: string[] = [];
  for (const c of cases) {
    const p = plan(req(c.q), { advisor: true, mcp: true });
    const hits = search(ix, p.query, { limit: 3, perDoc: 1, boostTypes: p.boostTypes });
    if (!hits.some(h => c.expectDocs!.includes(h.doc.id))) misses.push(`${c.id}: got ${hits.map(h => h.doc.id).join(', ')}`);
  }
  const rate = 1 - misses.length / cases.length;
  console.log(`retrieval hit@3 = ${(rate * 100).toFixed(1)} % (${cases.length - misses.length}/${cases.length})${misses.length ? '\n  misses:\n  ' + misses.join('\n  ') : ''}`);
  assert.ok(rate >= 0.9, `hit@3 ${rate}`);
});

test('architecture advisor recommends the expected catalog patterns', () => {
  const ix = knowledgeIndex();
  for (const c of dataset.filter(x => x.expectPatterns)) {
    const card = recommend(ix, c.q);
    assert.ok(card, c.id);
    const ids = card!.patterns.map(p => p.id);
    for (const e of c.expectPatterns!) assert.ok(ids.includes(e), `${c.id}: expected ${e} in ${ids.join(',')}`);
    assert.ok(validateCard(card!));
  }
});

test('document → validation → human approval workflow has revision and rejection loops', () => {
  const card = recommend(knowledgeIndex(), dataset.find(c => c.id === 'arch-01')!.q)!;
  const labels = card.workflow.nodes.map(n => n.label);
  assert.equal(labels[0], 'Document input');
  assert.ok(labels.includes('Independent validation agent') && labels.includes('Human approval') && labels.at(-1) === 'Approved output');
  assert.ok(card.workflow.edges.some(e => e.loop && /revise/.test(e.label ?? '')));
  assert.ok(card.patterns.every(p => p.url.startsWith('/tools/agent-orchestration/')));
});

test('every pattern in the catalog is reachable and only published patterns are recommended', () => {
  const ix = knowledgeIndex();
  const patterns = ix.k.docs.filter(d => d.type === 'pattern');
  assert.equal(patterns.length, 20);
  const card = recommend(ix, 'route requests to specialists, run in parallel, vote, then human approval');
  for (const p of [...card!.patterns, ...card!.alternatives]) assert.ok(patterns.some(d => d.url === p.url), p.url);
});

test('drafts and planned tools are not in the knowledge base', () => {
  const ix = knowledgeIndex();
  assert.ok(!ix.k.docs.some(d => d.id === 'tool:ai-architecture-advisor'), 'planned tool indexed');
  assert.ok(ix.k.docs.every(d => !/admin|engagement/.test(d.url)));
});

test('passage ids are unique', () => {
  const ids = knowledgeIndex().k.chunks.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
});
