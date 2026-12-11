// Single source of truth for every credential on the site: certifications, professional recognitions and
// achievement badges. The Home, About and Credentials pages, the SEO data and the website assistant all read
// from here, and every counter is calculated from `credentials` (see `credentialStats`), so totals always agree.
//
// Classifications were checked against the issuers' own pages (Microsoft Learn certification pages, the public
// Microsoft Learn transcript, Credly badge pages and the Microsoft MVP award). Update a record only from those.
//
// Fields
//   id        – stable key (the exam code for certifications)
//   name      – official name exactly as the issuer publishes it
//   short     – compact label for chips (Home hero, journey timeline)
//   code      – exam code, certifications only
//   issuer    – issuing organization
//   type      – 'microsoft-certification' | 'github-certification' | 'professional-recognition' | 'achievement-badge'
//   level     – the issuer's level, only where one is officially published:
//                 · Microsoft role-based tiers from the certification name: Fundamentals, Associate, Expert
//                 · otherwise the Microsoft Learn level (Beginner / Intermediate / Advanced)
//                 · Credly badges: the Credly level, or the tier in the badge's official name (e.g. Proficient)
//   issued    – issue date ('Mon D, YYYY'); expires – expiry date where the issuer lists one
//   retired   – date the issuer retired the credential itself (it can no longer be earned or renewed)
//   status    – 'active' | 'expired' (lapsed, credential still offered) | 'retired' (credential discontinued)
//   image     – official badge artwork in public/badges/; imageSmall – small copy for the Home hero chip
//   verifyUrl – public verification link: the credential's own Microsoft Learn share page for certifications
//               ('' = verify on the Microsoft Learn transcript)
//   featured  – shown in the Credentials page highlights
//   area      – subject area (AI & Agentic AI / Power Platform / Community)
// Optional presentation fields: summary (highlight text), prerequisites/requires (credential codes), afterMvp
// (Home chip order), award (MVP award details), roundArt (circular badge on a square white image: crop to a circle
// in small chips).

import { site } from './site';

export type CredentialType = 'microsoft-certification' | 'github-certification' | 'professional-recognition' | 'achievement-badge';
export type CredentialStatus = 'active' | 'expired' | 'retired';
export interface Credential {
  id: string; name: string; short: string; code?: string; issuer: string; type: CredentialType; level?: string;
  issued: string; expires?: string; retired?: string; status: CredentialStatus;
  image: string; imageSmall?: string; verifyUrl: string; featured?: boolean; area: string;
  summary?: string; prerequisites?: string[]; requires?: string[]; afterMvp?: boolean; roundArt?: boolean;
  award?: { category: string; firstAwarded: number; currentAward: string };
}

export const credentials: Credential[] = [
  // ---- Microsoft certifications (Microsoft Learn transcript) ----
  { id: 'AB-100', code: 'AB-100', name: 'Microsoft Certified: Agentic AI Business Solutions Architect Expert', short: 'AB-100', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Expert', issued: 'Oct 11, 2026', expires: 'Oct 11, 2027', status: 'active', image: '/badges/microsoft-certified-expert-badge.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/756B61917AACF2E5?sharingId=MVP_347724', featured: true, area: 'AI & Agentic AI',
    summary: 'Microsoft’s expert certification for architects who plan, design and deploy agentic-first business solutions: multi-agent orchestration across Copilot Studio, Microsoft Foundry, Dynamics 365 and Power Platform, with MCP and A2A, responsible AI, ALM and ROI analysis.', prerequisites: ['AI-103', 'AB-410'] },
  { id: 'AB-410', code: 'AB-410', name: 'Microsoft Certified: Intelligent Applications Builder Associate', short: 'AB-410', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Associate', issued: 'Aug 9, 2026', expires: 'Aug 10, 2027', status: 'active', image: '/badges/microsoft-certified-associate-badge.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/AEFE9BF9FFBBA0AF?sharingId=MVP_347724', area: 'AI & Agentic AI' },
  { id: 'AI-103', code: 'AI-103', name: 'Microsoft Certified: Azure AI Apps and Agents Developer Associate', short: 'AI-103', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Associate', issued: 'Sep 13, 2026', expires: 'Sep 13, 2027', status: 'active', image: '/badges/microsoft-certified-associate-badge.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/129AA3A4DE4CF792?sharingId=MVP_347724', area: 'AI & Agentic AI' },
  // PL-100: expired Feb 11, 2024; Microsoft then retired the certification on Jun 30, 2024 (Microsoft Learn).
  { id: 'PL-100', code: 'PL-100', name: 'Microsoft Certified: Power Platform App Maker Associate', short: 'PL-100', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Associate', issued: 'Feb 11, 2023', expires: 'Feb 11, 2024', retired: 'Jun 30, 2024', status: 'retired', image: '/badges/microsoft-certified-associate-badge.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/59A59E3A98079095?sharingId=MVP_347724', area: 'Power Platform' },
  // AB-730 / AB-731: no Fundamentals/Associate/Expert tier; Microsoft Learn lists both as Beginner.
  { id: 'AB-730', code: 'AB-730', name: 'Microsoft Certified: AI Business Professional', short: 'AB-730', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Beginner', issued: 'Mar 12, 2026', status: 'active', image: '/badges/ai-business-professional.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/9EFCBB7651EDF3A4?sharingId=MVP_347724', area: 'AI & Agentic AI' },
  { id: 'AB-731', code: 'AB-731', name: 'Microsoft Certified: AI Transformation Leader', short: 'AB-731', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Beginner', issued: 'Mar 2, 2026', status: 'active', image: '/badges/ai-transformation-leader.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/9F1EE4FACA29B414?sharingId=MVP_347724', area: 'AI & Agentic AI' },
  { id: 'AI-900', code: 'AI-900', name: 'Microsoft Certified: Azure AI Fundamentals', short: 'AI-900', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Fundamentals', issued: 'Sep 27, 2025', status: 'active', image: '/badges/microsoft-certified-fundamentals-badge.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/7B4D6DACF19DF18B?sharingId=MVP_347724', area: 'AI & Agentic AI' },
  { id: 'PL-900', code: 'PL-900', name: 'Microsoft Certified: Power Platform Fundamentals', short: 'PL-900', issuer: 'Microsoft', type: 'microsoft-certification', level: 'Fundamentals', issued: 'Feb 17, 2022', status: 'active', image: '/badges/microsoft-certified-fundamentals-badge.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/20C776D2AF109661?sharingId=MVP_347724', area: 'Power Platform' },

  // ---- GitHub certification (issued by GitHub, delivered and verified through Microsoft Learn; valid 2 years) ----
  { id: 'GH-300', code: 'GH-300', name: 'GitHub Copilot', short: 'GH-300', issuer: 'GitHub', type: 'github-certification', level: 'Intermediate', issued: 'Nov 29, 2026', expires: 'Nov 29, 2028', status: 'active', image: '/badges/github-copilot.svg', verifyUrl: 'https://learn.microsoft.com/api/credentials/share/en-us/EssamShaaban-4407/BF3E2C3B5D19B475?sharingId=MVP_347724', area: 'AI & Agentic AI' },

  // ---- Professional recognitions ----
  { id: 'mvp', name: 'Microsoft Most Valuable Professional (MVP)', short: 'MVP', issuer: 'Microsoft', type: 'professional-recognition', issued: '2024', status: 'active', image: '/badges/microsoft-mvp-2026-2027.webp', imageSmall: '/badges/microsoft-mvp-2026-2027-128.webp', verifyUrl: site.links.mvp, featured: true, area: 'Community',
    award: { category: 'Business Applications', firstAwarded: 2024, currentAward: '2026–2027' },
    summary: 'Microsoft’s award for a global community of around 4,000 technical experts in 90 countries who share deep product knowledge with others. MVPs work directly with Microsoft product teams through early previews, private briefings and the annual MVP Summit, bringing real-world customer insight back into the products. The award is reviewed and renewed every year based on community impact.' },
  { id: 'gppb-hero-2024', name: 'Community Impact: Global Power Platform Bootcamp Hero 2024', short: 'Hero 2024', issuer: 'Global Power Platform & Agent Bootcamp', type: 'professional-recognition', issued: 'Jun 21, 2024', status: 'active', image: '/badges/credly-gppb-hero-2024.png', imageSmall: '/badges/credly-gppb-hero-2024-110.png', verifyUrl: 'https://www.credly.com/badges/2f1a5be3-9559-4dae-888a-f23fba242293/public_url', area: 'Community', roundArt: true },
  { id: 'gppb-hero-2026', name: 'Community Impact: Global Power Platform & Agent Bootcamp Hero 2026', short: 'Hero 2026', issuer: 'Global Power Platform & Agent Bootcamp', type: 'professional-recognition', issued: 'May 27, 2026', status: 'active', image: '/badges/credly-gppb-hero-2026.png', imageSmall: '/badges/credly-gppb-hero-2026-110.png', verifyUrl: 'https://www.credly.com/badges/67e513e5-c5a2-4e5c-a12a-bfa1a92bfbba/public_url', area: 'Community', roundArt: true },

  // ---- Achievement badges (Microsoft skilling programs on Credly; not certifications) ----
  { id: 'frontier-transformation-engineer', name: 'Frontier Transformation Engineer', short: 'Frontier Engineer', issuer: 'Microsoft', type: 'achievement-badge', level: 'Advanced', issued: 'Dec 3, 2026', expires: 'Dec 3, 2027', status: 'active', image: '/badges/credly-frontier-transformation-engineer.png', imageSmall: '/badges/credly-frontier-transformation-engineer-110.png', verifyUrl: 'https://www.credly.com/badges/37630f08-d834-4f9e-8404-be3402536ebb/public_url', featured: true, afterMvp: true, area: 'AI & Agentic AI',
    summary: 'Microsoft’s advanced badge for engineers who design, build and ship production-ready agentic AI across Copilot Studio, Microsoft Foundry, Fabric and Agent 365. It takes three certifications plus six project-ready courses, including Microsoft IQ, Fabric data agents, Agent 365 governance and the Hypervelocity Engineering Framework.', requires: ['GH-300', 'AI-103', 'AB-100'] },
  { id: 'agentic-ai-foundry-titan', name: 'Enable AI-driven transformation with Agentic AI in Azure AI Foundry - Titan', short: 'Titan', issuer: 'Microsoft', type: 'achievement-badge', level: 'Intermediate', issued: 'Dec 3, 2026', status: 'active', image: '/badges/credly-agentic-ai-foundry-titan.png', imageSmall: '/badges/credly-agentic-ai-foundry-titan-110.png', verifyUrl: 'https://www.credly.com/badges/accf444a-6fb2-473c-8a67-c9f4be3528ed/public_url', area: 'AI & Agentic AI' },
  // Credly lists no separate level for this badge; "Proficient" is the tier in its official name.
  { id: 'agentic-ai-foundry-proficient', name: 'Lead the conversation: Enable AI-driven transformation with Agentic AI in Azure AI Foundry - Proficient', short: 'Proficient', issuer: 'Microsoft', type: 'achievement-badge', level: 'Proficient', issued: 'Dec 1, 2026', status: 'active', image: '/badges/credly-agentic-ai-foundry.png', imageSmall: '/badges/credly-agentic-ai-foundry-110.png', verifyUrl: 'https://www.credly.com/badges/8e465e39-fce3-4f63-81a2-3a627ea303c8/public_url', area: 'AI & Agentic AI' },
  { id: 'ai-skills-fest-2026', name: 'AI Skills Fest 2026', short: 'AI Skills Fest', issuer: 'Microsoft', type: 'achievement-badge', level: 'Foundational', issued: 'Jun 19, 2026', status: 'active', image: '/badges/credly-ai-skills-fest-2026.png', imageSmall: '/badges/credly-ai-skills-fest-2026-110.png', verifyUrl: 'https://www.credly.com/badges/76823e76-ece9-4dd2-9de2-3f62815def82/public_url', area: 'AI & Agentic AI' },
];

// ---- Views ----
export const isCertification = (c: Credential) => c.type === 'microsoft-certification' || c.type === 'github-certification';
export const certifications = credentials.filter(isCertification);
export const recognitions = credentials.filter(c => c.type === 'professional-recognition');
export const achievementBadges = credentials.filter(c => c.type === 'achievement-badge');
export const roleBasedLevels = ['Associate', 'Expert'];
/** "Microsoft Certified: Azure AI Fundamentals" → { prefix: 'Microsoft Certified:', title: 'Azure AI Fundamentals' } */
export const splitName = (name: string) => {
  const m = name.match(/^(Microsoft Certified:)\s+(.*)$/);
  return m ? { prefix: m[1], title: m[2] } : { prefix: '', title: name };
};
export const statusLabel: Record<CredentialStatus, string> = { active: 'Active', expired: 'Expired', retired: 'Retired' };

// ---- Microsoft MVP award (derived from its credential record) ----
const mvpRecord = credentials.find(c => c.id === 'mvp')!;
export const mvp = {
  ...mvpRecord.award!,
  badge: mvpRecord.image,
  badgeSmall: mvpRecord.imageSmall!,
  summary: mvpRecord.summary!,
  profileUrl: mvpRecord.verifyUrl,
};

// ---- Counters (every number shown on the site comes from here) ----
const count = (list: Credential[], fn: (c: Credential) => boolean = () => true) => list.filter(fn).length;
export const credentialStats = {
  certifications: certifications.length,
  activeCertifications: count(certifications, c => c.status === 'active'),
  inactiveCertifications: count(certifications, c => c.status !== 'active'),
  retiredCertifications: count(certifications, c => c.status === 'retired'),
  expiredCertifications: count(certifications, c => c.status === 'expired'),
  microsoftCertifications: count(certifications, c => c.type === 'microsoft-certification'),
  activeMicrosoftCertifications: count(certifications, c => c.type === 'microsoft-certification' && c.status === 'active'),
  githubCertifications: count(certifications, c => c.type === 'github-certification'),
  activeGithubCertifications: count(certifications, c => c.type === 'github-certification' && c.status === 'active'),
  roleBased: count(certifications, c => roleBasedLevels.includes(c.level ?? '')),
  expert: count(certifications, c => c.level === 'Expert'),
  associate: count(certifications, c => c.level === 'Associate'),
  fundamentals: count(certifications, c => c.level === 'Fundamentals'),
  achievementBadges: achievementBadges.length,
  recognitions: recognitions.length,
  communityAwards: count(recognitions, c => c.id !== 'mvp'),
  total: credentials.length,
};
