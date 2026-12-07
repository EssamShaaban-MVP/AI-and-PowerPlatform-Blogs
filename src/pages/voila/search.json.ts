// Browser copy of the knowledge base for local (no-AI) search: /voila/search.json. Same documents, passage ids,
// anchors and precomputed index as /voila/knowledge.json, but passage text is cut to a short snippet — the browser only
// shows snippets and links, while full passages are needed only by the Voilà Worker for grounded answers.
import { buildKnowledge } from '../../lib/voila-knowledge';
import { buildIndex, serializeIndex } from '../../assistant/retrieval';

const SNIPPET = 260;

export async function GET() {
  const k = await buildKnowledge();
  const built = buildIndex(k); // index built from the full text, so local search quality is unchanged
  const chunks = k.chunks.map(c => ({ ...c, x: c.x.length > SNIPPET ? c.x.slice(0, SNIPPET).replace(/\s+\S*$/, '') + ' …' : c.x }));
  return new Response(JSON.stringify({ ...k, chunks, ix: serializeIndex(built, built.postings) }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
