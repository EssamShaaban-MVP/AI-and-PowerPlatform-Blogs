// About page (/about/): career milestones and community figures.
//
// Only facts the site can show: the experience in src/data/site.ts, the credentials in src/data/credentials.ts and the
// community counts in src/data/impact.ts. Edit the wording freely; keep each milestone to one or two sentences.
import { experience } from './site';
import { credentials, mvp } from './credentials';
import { impact } from './impact';

const img = (id: string) => credentials.find(c => c.id === id)?.imageSmall ?? credentials.find(c => c.id === id)?.image;
const careerStart = Number(experience.map(j => j.start).sort()[0].slice(0, 4));

export type Milestone = {
  year: number;
  title: string;
  text: string;
  /** a company logo in public/logos/ or a badge image path */
  logo?: string;
  badge?: string;
  /** optional link: a page on this site or the issuer's verification page */
  href?: string;
};

export const milestones: Milestone[] = [
  { year: careerStart, title: 'Started my Power Platform journey', logo: 'power-platform.svg',
    text: 'Began building business apps and automations with Microsoft Power Platform, the foundation of the work I do today.' },
  { year: 2022, title: 'First Microsoft certification', badge: img('PL-900'), href: '/credentials/',
    text: 'Earned Power Platform Fundamentals (PL-900), the first step on my Microsoft certification path.' },
  { year: mvp.firstAwarded, title: 'Microsoft MVP and St. Jude', badge: img('mvp'), href: '/credentials/',
    text: `Received the Microsoft MVP award in ${mvp.category}, joined St. Jude Children's Research Hospital as a Senior Software Engineer, and was named a Global Power Platform Bootcamp Community Impact Hero.` },
  { year: 2025, title: 'MVP renewed, into Azure AI', badge: img('AI-900'), href: '/credentials/',
    text: 'Renewed as a Microsoft MVP and earned Azure AI Fundamentals (AI-900), my first Azure AI certification.' },
  { year: 2026, title: 'Agentic AI', badge: img('AB-100'), href: '/credentials/',
    text: 'Became a Microsoft Certified Agentic AI Business Solutions Architect Expert, earned the Frontier Transformation Engineer badge, was named a Community Impact Hero again, and launched the interactive tools on this site.' },
];

// Community figures (src/data/impact.ts); a figure is left out while its value is null.
export const communityHeroes = credentials.filter(c => c.id.startsWith('gppb-hero-'));
export const communityStats = (articles: number) => [
  impact.speakingSessions != null && { value: String(impact.speakingSessions), label: 'Speaking sessions', sub: 'Microsoft community events' },
  impact.eventsOrganized != null && { value: String(impact.eventsOrganized), label: 'Events organized', sub: 'Community events and meetups' },
  { value: String(articles), label: 'Technical articles', sub: 'Step-by-step guides from real projects' },
  communityHeroes.length > 0 && { value: `${communityHeroes.length}×`, label: 'Community Impact Hero', sub: communityHeroes.map(c => c.issued.slice(-4)).join(' · ') },
].filter(Boolean) as { value: string; label: string; sub: string }[];
