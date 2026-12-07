// Voilà website knowledge base: /voila/knowledge.json — regenerated on every build from the published content
// (see src/lib/voila-knowledge.ts). The Voilà Worker reads it from the live site, so new, updated and removed
// articles are reflected after each successful deployment without any manual step.
import { createHash } from 'node:crypto';
import { buildKnowledge } from '../../lib/voila-knowledge';
import { buildIndex, serializeIndex } from '../../assistant/retrieval';

export async function GET() {
  const k = await buildKnowledge();
  k.version = createHash('sha256').update(JSON.stringify([k.docs, k.chunks])).digest('hex').slice(0, 16);
  // Precomputed search index (the Worker decodes only the terms of each question; see retrieval.ts).
  const built = buildIndex(k);
  return new Response(JSON.stringify({ ...k, ix: serializeIndex(built, built.postings) }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
