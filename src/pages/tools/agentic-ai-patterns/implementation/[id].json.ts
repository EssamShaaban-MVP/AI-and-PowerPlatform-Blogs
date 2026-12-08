// Developer implementation data for one pattern, with code highlighted at build time (Shiki, the same dual
// github-dark / github-light themes as the articles: dark inline, light exposed as --shiki-light* variables). Emitted as static JSON files (/tools/agentic-ai-patterns/implementation/<id>.json) that
// the explorer loads only when a visitor opens the Developer implementation section: no runtime highlighter.
import type { APIRoute, GetStaticPaths } from 'astro';
import { codeToHtml } from 'shiki';
import { patternImplementations, implById, VERIFICATION_LABEL, VERIFICATION_NOTE, VERIFICATION_SHORT, TAB_LABEL } from '../../../../data/pattern-implementations';

export const getStaticPaths: GetStaticPaths = () => patternImplementations.map(p => ({ params: { id: p.id } }));

export const GET: APIRoute = async ({ params }) => {
  const impl = implById.get(String(params.id));
  if (!impl) return new Response('Not found', { status: 404 });
  const tabs = await Promise.all(impl.tabs.map(async t => ({
    ...t,
    label: TAB_LABEL[t.id],
    verificationLabel: VERIFICATION_LABEL[t.verification],
    verificationNote: VERIFICATION_NOTE[t.verification],
    verificationShort: VERIFICATION_SHORT[t.verification],
    html: t.code ? await codeToHtml(t.code.source, { lang: t.code.lang, themes: { dark: 'github-dark', light: 'github-light' }, defaultColor: 'dark' }) : undefined,
  })));
  return new Response(JSON.stringify({ id: impl.id, tabs }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
