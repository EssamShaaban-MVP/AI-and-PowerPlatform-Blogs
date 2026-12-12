// Per-page render state shared by components (Astro.locals).
declare namespace App {
  interface Locals {
    /** Set by EngagementAssets.astro so the engagement stylesheet and script are emitted once per page. */
    engagementAssetsRendered?: boolean;
    /** Set by NewsletterSignup.astro so the newsletter stylesheet is emitted once per page. */
    newsletterAssetsRendered?: boolean;
  }
}
