export const site = {
  name: 'Essam Shaaban',
  role: 'Senior Software Engineer • Microsoft MVP',   // official employment title + recognition
  // Professional positioning (expertise, in this order). Never replaces the official title above.
  // Header subtitle under the name (the two expertise roles; the MVP badge has its own place in the hero).
  brandSubtitle: 'Power Platform Solution Architect & Agentic AI Engineer',
  positioning: 'Power Platform Solution Architect · Agentic AI Engineer · Microsoft MVP',
  headline: 'Designing practical AI systems. Building business solutions that last.',
  intro: 'I work at the intersection of agentic AI, Microsoft Power Platform, and enterprise architecture—turning complex processes into reliable, human-centered solutions.',
  // Add only public profiles that you have verified and wish to share.
  links: {
    linkedin: 'https://www.linkedin.com/in/essam-shaaban-37a4371b1',
    email: 'contact@essamshaaban.com',      // public contact address (forwarded by Cloudflare Email Routing)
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

// Credentials (certifications, recognitions, badges, the MVP award): see src/data/credentials.ts.

// Public-safe summaries. Replace with approved case studies before publication.
export const projects = [
  { number: '01', type: 'Agentic AI / Architecture', title: 'Enterprise AI Solution Assessment', description: 'Evaluating agent frameworks, data access patterns and governance tradeoffs to choose the right technology for each business scenario.', tags: ['Microsoft Foundry', 'Copilot Studio', 'Architecture'], icon: 'sparkles' },
  { number: '02', type: 'Power Platform / Business Apps', title: 'Faculty Workflow Modernization', description: 'A multi-stage digital approval experience that makes complex review processes easier to navigate, audit and maintain.', tags: ['Power Apps', 'Dataverse', 'Power Automate'], icon: 'workflow' },
  { number: '03', type: 'AI / Integration', title: 'Data-grounded Agent Prototypes', description: 'Exploring secure integration patterns between agent experiences, enterprise data sources and low-code front ends.', tags: ['Azure AI', 'Databricks', 'Logic Apps'], icon: 'network' },
  { number: '04', type: 'Automation / Scale', title: 'Document Processing at Scale', description: 'Automating document conversion and orchestration with operational visibility and exception handling.', tags: ['Power Automate', 'SharePoint', 'Integration'], icon: 'files' },
];
