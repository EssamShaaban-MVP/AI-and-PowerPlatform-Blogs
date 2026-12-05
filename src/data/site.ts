export const site = {
  name: 'Essam Shaaban',
  role: 'Senior Software Engineer • Microsoft MVP',
  headline: 'Designing practical AI systems. Building business solutions that last.',
  intro: 'I work at the intersection of agentic AI, Microsoft Power Platform, and enterprise architecture—turning complex processes into reliable, human-centered solutions.',
  // Add only public profiles that you have verified and wish to share.
  links: {
    linkedin: 'https://www.linkedin.com/in/essam-shaaban-37a4371b1',
    email: 'essam.shaaban77777@gmail.com',
    mvp: 'https://mvp.microsoft.com/en-US/MVP/profile/480e02e6-5d73-4ace-bf70-43c208560dcd',
    github: '',
    learnTranscript: 'https://learn.microsoft.com/en-us/users/essamshaaban-4407/transcript/deg5ka2qg3pjj68',
  },
  // Optional: paste the verification codes from Google Search Console / Bing Webmaster Tools (HTML tag method).
  seo: {
    googleSiteVerification: '',
    bingSiteVerification: '',
  },
};

// Work experience, newest first, shown on the About page. Dates are 'YYYY-MM'; end: null means current.
// logo – file in public/logos/ (official artwork from each company's website).
export const experience: { company: string; logo: string; url: string; start: string; end: string | null }[] = [
  { company: "St. Jude Children's Research Hospital", logo: 'st-jude.svg', url: 'https://www.stjude.org', start: '2024-08', end: null },
  { company: 'BP Egypt', logo: 'bp.svg', url: 'https://www.bp.com', start: '2018-10', end: '2024-07' },
];

// Microsoft MVP recognition. Keep to verified facts only.
export const mvp = {
  category: 'Business Applications',
  firstAwarded: 2024,
  currentAward: '2026–2027', // matches the official award badge in public/badges/
  badge: '/badges/microsoft-mvp-2026-2027.webp',
  badgeSmall: '/badges/microsoft-mvp-2026-2027-128.webp',
  // Shown on the Credentials highlights. The program facts come from Microsoft's own MVP description.
  summary: 'Microsoft’s award for a global community of around 4,000 technical experts in 90 countries who share deep product knowledge with others. MVPs work directly with Microsoft product teams through early previews, private briefings and the annual MVP Summit, bringing real-world customer insight back into the products. The award is reviewed and renewed every year based on community impact.',
};

// Single source of truth for certifications. Verified against the public Microsoft Learn transcript
// (site.links.learnTranscript). Badges are official artwork from each certification's Microsoft Learn page (public/badges/).
//   title     – official name without the "Microsoft Certified:" prefix (pages add the prefix)
//   prefix    – optional: overrides that prefix ('' for credentials Microsoft Learn lists without it, e.g. GitHub certifications)
//   type      – 'role-based' (Associate / Expert), 'fundamentals', 'business' (AI business credentials) or 'github'
//   expires   – only when shown on the Microsoft Learn transcript; null otherwise
//   verifyUrl – individual Microsoft Learn credential link; leave '' until you copy the real share URL
//   summary / prerequisites – optional: description and the prerequisite certifications you hold (Credentials highlights)
export const certifications = [
  { code: 'AB-100', title: 'Agentic AI Business Solutions Architect Expert', level: 'Expert', type: 'role-based', category: 'AI & Agentic AI', earned: 'Oct 11, 2026', expires: 'Oct 11, 2027', status: 'active', badge: 'microsoft-certified-expert-badge', featured: true, verifyUrl: '', summary: 'Microsoft’s expert certification for architects who plan, design and deploy agentic-first business solutions: multi-agent orchestration across Copilot Studio, Microsoft Foundry, Dynamics 365 and Power Platform, with MCP and A2A, responsible AI, ALM and ROI analysis.', prerequisites: ['AI-103', 'AB-410'] },
  { code: 'AB-410', title: 'Intelligent Applications Builder Associate', level: 'Associate', type: 'role-based', category: 'AI & Agentic AI', earned: 'Aug 9, 2026', expires: 'Aug 10, 2027', status: 'active', badge: 'microsoft-certified-associate-badge', verifyUrl: '' },
  { code: 'AI-103', title: 'Azure AI Apps and Agents Developer Associate', level: 'Associate', type: 'role-based', category: 'AI & Agentic AI', earned: 'Sep 13, 2026', expires: 'Sep 13, 2027', status: 'active', badge: 'microsoft-certified-associate-badge', verifyUrl: '' },
  { code: 'GH-300', title: 'GitHub Copilot', prefix: '', level: 'Intermediate', type: 'github', category: 'AI & Agentic AI', earned: 'Nov 29, 2026', expires: 'Nov 29, 2028', status: 'active', badge: 'github-copilot', verifyUrl: 'https://learn.microsoft.com/en-us/users/essamshaaban-4407/credentials/bf3e2c3b5d19b475' },
  { code: 'PL-100', title: 'Power Platform App Maker Associate', level: 'Associate', type: 'role-based', category: 'Power Platform', earned: 'Feb 11, 2023', expires: 'Feb 11, 2024', status: 'expired', badge: 'microsoft-certified-associate-badge', verifyUrl: '' },
  { code: 'AB-730', title: 'AI Business Professional', level: 'Professional', type: 'business', category: 'AI & Agentic AI', earned: 'Mar 12, 2026', expires: null, status: 'active', badge: 'ai-business-professional', verifyUrl: '' },
  { code: 'AB-731', title: 'AI Transformation Leader', level: 'Professional', type: 'business', category: 'AI & Agentic AI', earned: 'Mar 2, 2026', expires: null, status: 'active', badge: 'ai-transformation-leader', verifyUrl: '' },
  { code: 'AI-900', title: 'Azure AI Fundamentals', level: 'Fundamentals', type: 'fundamentals', category: 'AI & Agentic AI', earned: 'Sep 27, 2025', expires: null, status: 'active', badge: 'microsoft-certified-fundamentals-badge', verifyUrl: '' },
  { code: 'PL-900', title: 'Power Platform Fundamentals', level: 'Fundamentals', type: 'fundamentals', category: 'Power Platform', earned: 'Feb 17, 2022', expires: null, status: 'active', badge: 'microsoft-certified-fundamentals-badge', verifyUrl: '' },
];

// Skill badges (not exam certifications), each verified on Credly. Kept separate so certification counts stay accurate.
//   image – file in public/badges/ (official Credly artwork); imageSmall – 110px copy for the home page chip
//   short – label on the home page chip
//   expires – optional, only when Credly lists one
//   afterMvp – optional: show this chip right after MVP on the home page (others follow the certifications, in this order)
//   kind – 'community' for community recognition (e.g. event organizer awards); defaults to 'skill'
//   summary – optional: what the badge proves (from its Credly description), shown on the Credentials highlights
//   requires – optional: certification codes the badge requires; shown as chips when they are in `certifications`
export const skillBadges: { title: string; short: string; level: string; issuer: string; earned: string; expires?: string; image: string; imageSmall: string; verifyUrl: string; afterMvp?: boolean; kind?: 'skill' | 'community'; summary?: string; requires?: string[] }[] = [
  { title: 'Frontier Transformation Engineer', short: 'Frontier Engineer', level: 'Advanced', issuer: 'Microsoft', earned: 'Dec 3, 2026', expires: 'Dec 3, 2027', image: 'credly-frontier-transformation-engineer.png', imageSmall: 'credly-frontier-transformation-engineer-110.png', verifyUrl: 'https://www.credly.com/badges/37630f08-d834-4f9e-8404-be3402536ebb/public_url', afterMvp: true, summary: 'Microsoft’s advanced badge for engineers who design, build and ship production-ready agentic AI across Copilot Studio, Microsoft Foundry, Fabric and Agent 365. It takes three certifications plus six project-ready courses, including Microsoft IQ, Fabric data agents, Agent 365 governance and the Hypervelocity Engineering Framework.', requires: ['GH-300', 'AI-103', 'AB-100'] },
  { title: 'Enable AI-driven transformation with Agentic AI in Azure AI Foundry – Titan', short: 'Titan', level: 'Intermediate', issuer: 'Microsoft', earned: 'Dec 3, 2026', image: 'credly-agentic-ai-foundry-titan.png', imageSmall: 'credly-agentic-ai-foundry-titan-110.png', verifyUrl: 'https://www.credly.com/badges/accf444a-6fb2-473c-8a67-c9f4be3528ed/public_url' },
  { title: 'Lead the conversation: Enable AI-driven transformation with Agentic AI in Azure AI Foundry', short: 'Proficient', level: 'Proficient', issuer: 'Microsoft', earned: 'Dec 1, 2026', image: 'credly-agentic-ai-foundry.png', imageSmall: 'credly-agentic-ai-foundry-110.png', verifyUrl: 'https://www.credly.com/badges/8e465e39-fce3-4f63-81a2-3a627ea303c8/public_url' },
  { title: 'AI Skills Fest 2026', short: 'AI Skills Fest', level: 'Foundational', issuer: 'Microsoft', earned: 'Jun 19, 2026', image: 'credly-ai-skills-fest-2026.png', imageSmall: 'credly-ai-skills-fest-2026-110.png', verifyUrl: 'https://www.credly.com/badges/76823e76-ece9-4dd2-9de2-3f62815def82/public_url' },
  { title: 'Community Impact: Global Power Platform Bootcamp Hero 2024', short: 'Hero 2024', level: 'Community', issuer: 'Global Power Platform & Agent Bootcamp', earned: 'Jun 21, 2024', image: 'credly-gppb-hero-2024.png', imageSmall: 'credly-gppb-hero-2024-110.png', verifyUrl: 'https://www.credly.com/badges/2f1a5be3-9559-4dae-888a-f23fba242293/public_url', kind: 'community' },
  { title: 'Community Impact: Global Power Platform & Agent Bootcamp Hero 2026', short: 'Hero 2026', level: 'Community', issuer: 'Global Power Platform & Agent Bootcamp', earned: 'May 27, 2026', image: 'credly-gppb-hero-2026.png', imageSmall: 'credly-gppb-hero-2026-110.png', verifyUrl: 'https://www.credly.com/badges/67e513e5-c5a2-4e5c-a12a-bfa1a92bfbba/public_url', kind: 'community' },
];

// Public-safe summaries. Replace with approved case studies before publication.
export const projects = [
  { number: '01', type: 'Agentic AI / Architecture', title: 'Enterprise AI Solution Assessment', description: 'Evaluating agent frameworks, data access patterns and governance tradeoffs to choose the right technology for each business scenario.', tags: ['Microsoft Foundry', 'Copilot Studio', 'Architecture'], icon: 'sparkles' },
  { number: '02', type: 'Power Platform / Business Apps', title: 'Faculty Workflow Modernization', description: 'A multi-stage digital approval experience that makes complex review processes easier to navigate, audit and maintain.', tags: ['Power Apps', 'Dataverse', 'Power Automate'], icon: 'workflow' },
  { number: '03', type: 'AI / Integration', title: 'Data-grounded Agent Prototypes', description: 'Exploring secure integration patterns between agent experiences, enterprise data sources and low-code front ends.', tags: ['Azure AI', 'Databricks', 'Logic Apps'], icon: 'network' },
  { number: '04', type: 'Automation / Scale', title: 'Document Processing at Scale', description: 'Automating document conversion and orchestration with operational visibility and exception handling.', tags: ['Power Automate', 'SharePoint', 'Integration'], icon: 'files' },
];
