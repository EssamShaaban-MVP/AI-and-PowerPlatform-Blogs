// Views each article had already collected where it was first published, before this site counted views itself.
// The engagement service counts new views from zero, so the site shows baseline + live count: nothing earned
// earlier is lost, and every new opening still adds +1.
//
// Keys are article slugs (src/content/blog/<slug>.md). Tools started on this site, so they have no baseline; add one
// here as `tool:<id>` only if a tool ever had views elsewhere. Numbers recorded 2026-12-10; don't update them
// later with current figures, or views would be counted twice.
import { articleContentId } from './engagement';

const articleBaselines: Record<string, number> = {
  'microsoft-agentic-ai-learning-paths': 1466,
  'converting-email-files-in-sharepoint': 167,
  'changing-power-apps-owner-using-power': 197,
  'power-apps-pdf-function-step-by-step': 390,
  'tracking-power-apps-canvas-usage-using': 213,
  'create-dependent-drop-down-lists-in': 301,
  'enhancing-customer-service-with-ai': 145,
  'customize-approval-requests-there-are': 229,
  'send-notification-from-app-you-can-send': 236,
  'measuring-business-value-of-power': 288,
  'applying-row-number-to-gallery-items': 246,
  'power-apps-patch-update-and-collect-in': 260,
  'power-apps-patch-function': 196,
  'trigger-cloud-flow-from-any-power-bi': 125,
  'build-and-run-flows-from-excel-with-new': 134,
  'named-formulas-power-apps-lets-delve': 150,
  'create-canvas-app-with-deep-link-to': 534,
  'tips-and-tricks-enhance-your-power': 456,
  'best-practices-to-optimize-your-power': 891,
  'export-and-email-power-bi-report-with': 515,
  'reference-guide-to-workflow-expression': 385,
  'how-to-set-up-instant-microsoft-teams': 161,
  'learning-catalog-for-power-apps-find': 273,
  'use-text-generation-model-in-power-apps': 169,
  'ai-features-in-power-apps-bringing': 259,
  'configuration-and-development-of': 259,
  'create-cloud-flow-from-description-with': 128,
  'elevating-app-design-to-perfection': 184,
  'are-you-power-apps-maker-looking-to': 486,
  'unlocking-business-potential': 118,
};

const byContentId: Record<string, number> = Object.fromEntries(
  Object.entries(articleBaselines).map(([slug, views]) => [articleContentId(slug), views]),
);

/** Views earned before this site counted them, for an engagement content id (0 when there are none). */
export const baselineViews = (contentId: string): number => byContentId[contentId] ?? 0;

/** Sum of every baseline: the starting point of the site-wide views total. */
export const baselineTotal: number = Object.values(byContentId).reduce((a, b) => a + b, 0);

/** Slugs that have a baseline (used by a build-time check that every key is a real article). */
export const baselineSlugs = Object.keys(articleBaselines);
