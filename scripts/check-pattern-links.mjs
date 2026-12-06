// Checks every documentation link in the Agentic AI Pattern Explorer data (run by hand: `npm run check:links`).
// It only reports; it never edits data and never changes review dates. Not part of the build or deployment.
// Some sites (for example arXiv) can block automated requests from some networks: verify those manually.
import fs from 'node:fs';

const files = ['src/data/agentic-patterns.ts', 'src/data/pattern-implementations.ts'];
const urls = [...new Set(files.flatMap(f => fs.readFileSync(f, 'utf8').match(/https:\/\/[^'"`\s)]+/g) ?? []))]
  .filter(u => !u.includes('your-account'))                                    // placeholder endpoint inside a code sample
  .sort();

let failed = 0;
for (const url of urls) {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'link-check' } });
    const anchor = url.includes('#') ? url.split('#')[1] : '';
    let note = '';
    if (res.ok && anchor) note = (await res.text()).includes(`id="${anchor}"`) ? '' : ` (anchor #${anchor} not found)`;
    if (!res.ok || note) failed++;
    console.log(`${res.ok && !note ? 'ok  ' : 'FAIL'} ${res.status} ${url}${note}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ---  ${url} (${e.name === 'TimeoutError' ? 'timed out' : e.message})`);
  }
}
console.log(`\n${urls.length} links checked, ${failed} need attention.`);
process.exitCode = failed ? 1 : 0;
