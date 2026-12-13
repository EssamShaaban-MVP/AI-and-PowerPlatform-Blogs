// SEO helpers: absolute URLs on the production domain (site + base from astro.config.mjs), and JSON-LD builders.
// Structured data uses only facts already published on this site (no ratings, reviews or invented organizations).
import { site, experience } from '../data/site';
import { mvp, certifications } from '../data/credentials';

const SITE = (import.meta.env.SITE as string | undefined) ?? 'https://essamshaaban.com';
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Absolute URL for a site-relative path, e.g. abs('/about/') -> https://host/base/about/ */
export const abs = (path = '/') => new URL(BASE + (path.startsWith('/') ? path : '/' + path), SITE).toString();

export const homeUrl = abs('/');
export const personId = `${homeUrl}#person`;
export const websiteId = `${homeUrl}#website`;

/** Short reference used wherever the author/publisher is needed. */
export const personRef = { '@type': 'Person', '@id': personId, name: site.name, url: homeUrl };

const issuerOrg: Record<string, { name: string; url: string }> = {
  Microsoft: { name: 'Microsoft', url: 'https://www.microsoft.com' },
  GitHub: { name: 'GitHub', url: 'https://github.com' },
};
/** Active certifications as EducationalOccupationalCredential nodes (shared by the home page and /credentials/). */
export const activeCredentials = certifications.filter(c => c.status === 'active').map(c => ({
  '@type': 'EducationalOccupationalCredential',
  name: c.name,
  credentialCategory: 'Professional certification',
  ...(c.level ? { educationalLevel: c.level } : {}),
  recognizedBy: { '@type': 'Organization', ...(issuerOrg[c.issuer] ?? { name: c.issuer }) },
  ...(c.verifyUrl ? { url: c.verifyUrl } : {}),
}));

/** Current employer from the published experience list (src/data/site.ts). */
const current = experience.find(e => e.end === null);

/** Full Person entity (home page). Every value comes from data already published on this site. */
export const person = {
  '@type': 'Person',
  '@id': personId,
  name: site.name,
  url: homeUrl,
  image: abs('/essam-shaaban-cutout.webp'),
  jobTitle: 'Senior Software Engineer',   // official employment title
  description: 'Power Platform Solution Architect, Agentic AI Engineer and Microsoft MVP in Business Applications; Senior Software Engineer designing secure, scalable enterprise solutions with Microsoft Power Platform, Microsoft Foundry, Copilot Studio and Azure.',
  hasOccupation: [{ '@type': 'Occupation', name: 'Power Platform Solution Architect' }, { '@type': 'Occupation', name: 'Agentic AI Engineer' }],
  award: `Microsoft Most Valuable Professional (MVP), ${mvp.category}`,
  knowsAbout: ['Microsoft Power Platform', 'Power Apps', 'Power Automate', 'Dataverse', 'Copilot Studio', 'Microsoft Foundry', 'Agentic AI', 'Model Context Protocol', 'Microsoft Azure', 'Azure Logic Apps', 'Azure Functions', 'Microsoft Entra ID'],
  ...(current ? { worksFor: { '@type': 'Organization', name: current.company, url: current.url } } : {}),
  hasCredential: activeCredentials,
  // Public profiles. GitHub (and any other profile) is added only when its URL is set in src/data/site.ts.
  sameAs: [site.links.linkedin, site.links.mvp, site.links.learnTranscript, site.links.github].filter(Boolean),
};

export const website = {
  '@type': 'WebSite',
  '@id': websiteId,
  name: `${site.name} — AI & Power Platform`,
  url: homeUrl,
  inLanguage: 'en-US',
  author: { '@id': personId },
  publisher: { '@id': personId },
};

export const breadcrumbs = (items: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })),
});

/** Wrap one or more entities into a single JSON-LD document. */
export const graph = (...nodes: object[]) => ({ '@context': 'https://schema.org', '@graph': nodes });
