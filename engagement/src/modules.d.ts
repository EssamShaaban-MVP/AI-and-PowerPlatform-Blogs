// Admin portal files are bundled as text modules (see `rules` in wrangler.toml).
declare module '*.html' { const text: string; export default text; }
declare module '*.css' { const text: string; export default text; }
declare module '*/admin.js' { const text: string; export default text; }
