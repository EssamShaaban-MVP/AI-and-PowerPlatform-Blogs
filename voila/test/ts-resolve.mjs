// Node resolve hook for tests: lets the site's browser modules (extensionless imports, as Vite allows) load in Node.
//   node --import ./voila/test/ts-resolve.mjs --test ...
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) {
    if ((spec.startsWith('.') || spec.startsWith('/')) && !/\\.[cm]?[jt]s$/.test(spec)) return next(spec + '.ts', ctx);
    throw e;
  }
}`));
