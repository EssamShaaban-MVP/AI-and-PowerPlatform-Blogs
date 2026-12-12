// Newsletter email templates: confirmation (double opt-in), welcome, and new-article announcement.
// Email-client safe: table layout, inline styles, no scripts, no web fonts, no external CSS, a plain-text version for
// every message. Every value is HTML-escaped; URLs are limited to https (or the Sender.net unsubscribe merge tag).
// The full article is never included: only its title, cover, summary, category, date, reading time and a link.
import type { Env } from './util';

export interface ArticleItem {
  id: string; title: string; summary: string; url: string; cover: string | null; category: string; date: string; readingMinutes: number;
}
export interface Rendered { subject: string; preheader: string; html: string; text: string }

const AUTHOR = 'Essam Shaaban';
const ROLE = 'Power Platform Solution Architect & Agentic AI Engineer';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Links are built server-side from configuration; this only guarantees an http(s) URL (never javascript: and the like).
const safeUrl = (u: string) => (/^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : '#');
const oneLine = (s: string, max: number) => { const t = s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim(); return [...t].length > max ? [...t].slice(0, max - 1).join('') + '…' : t; };
const fmtDate = (d: string) => { const t = Date.parse(d + 'T00:00:00Z'); return Number.isNaN(t) ? d : new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }); };
const siteUrl = (env: Env) => (env.NEWSLETTER_SITE_URL || 'https://essamshaaban.com').replace(/\/+$/, '');
const siteHost = (env: Env) => siteUrl(env).replace(/^https?:\/\//, '');

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const C = { bg: '#eef2f8', card: '#ffffff', ink: '#0f2440', ink2: '#3d5573', ink3: '#5b7390', line: '#d5deea', accent: '#0f6cbd', head: '#0a1424', headInk: '#eef4fc', headInk2: '#a9bace' };

function button(href: string, label: string) {
  // "Bulletproof" button: a padded link inside a table cell (works without images and in Outlook).
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px"><tr><td style="border-radius:10px;background:${C.accent}">
<a href="${href}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:16px;font-weight:700;line-height:1;color:#ffffff;text-decoration:none;border-radius:10px">${esc(label)}</a></td></tr></table>`;
}

function layout(env: Env, o: { preheader: string; title: string; body: string; footer: string }) {
  const site = siteUrl(env);
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(o.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};font-size:1px;line-height:1px">${esc(o.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="background:${C.head};border-radius:16px 16px 0 0;padding:22px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td valign="middle" style="padding-right:14px"><a href="${site}/" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;border-radius:12px;background:#4cb8ff;font-family:${FONT};font-size:17px;font-weight:800;color:#06121f;letter-spacing:.5px">ES</td></tr></table></a></td>
    <td valign="middle" style="font-family:${FONT}"><a href="${site}/" style="text-decoration:none;color:${C.headInk};font-size:18px;font-weight:800;line-height:1.2">${AUTHOR}</a><br><span style="color:${C.headInk2};font-size:13px;line-height:1.4">${esc(ROLE)}</span></td>
  </tr></table>
</td></tr>
<tr><td style="background:${C.card};padding:30px 28px 26px;font-family:${FONT};color:${C.ink};font-size:16px;line-height:1.6">
${o.body}
</td></tr>
<tr><td style="background:${C.card};border-top:1px solid ${C.line};border-radius:0 0 16px 16px;padding:20px 28px 24px;font-family:${FONT};color:${C.ink3};font-size:12.5px;line-height:1.6">
${o.footer}
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

/**
 * The sender's postal address in the footer, resolved by the caller (never read here, never logged):
 *   text  the address itself (only when the owner stored it as the NEWSLETTER_POSTAL_ADDRESS Worker secret)
 *   tag   a Sender.net merge tag (e.g. {{ account.address }}) that Sender.net replaces with the Company info address
 *         of the account when it sends a campaign; the address then never passes through this system
 * Neither: no address line (no placeholder is ever printed).
 */
export interface FooterAddress { text?: string | null; tag?: string | null }
const TAG_RE = /^\{\{?\s*\$?[A-Za-z_][\w.]*\s*\}\}?$/;
export const isMergeTag = (t: string) => TAG_RE.test(t.trim());
const addrLine = (f: FooterAddress, html: boolean) => {
  if (f.tag && isMergeTag(f.tag)) return f.tag.trim();
  const t = (f.text ?? '').trim();
  return t ? (html ? esc(t).replace(/\r?\n/g, '<br>') : t) : '';
};
function identity(env: Env, f: FooterAddress) {
  const a = addrLine(f, true);
  return `Sent by ${AUTHOR} · <a href="${siteUrl(env)}/" style="color:${C.ink3}">${esc(siteHost(env))}</a> · ${esc(env.NEWSLETTER_FROM_EMAIL || '')}` + (a ? `<br>${a}` : '');
}
const identityText = (env: Env, f: FooterAddress) => {
  const a = addrLine(f, false);
  return `Sent by ${AUTHOR} · ${siteHost(env)} · ${env.NEWSLETTER_FROM_EMAIL || ''}${a ? `\n${a}` : ''}`;
};
const privacyUrl = (env: Env) => `${siteUrl(env)}/privacy/#newsletter`;

// ---------- 1. confirmation (double opt-in) ----------
export function confirmationEmail(env: Env, confirmUrl: string, f: FooterAddress = {}): Rendered {
  const url = safeUrl(confirmUrl);
  const subject = 'Please confirm your subscription';
  const preheader = 'One click to start receiving new articles from Essam Shaaban.';
  const body = `<h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:${C.ink}">Confirm your subscription</h1>
<p style="margin:0 0 14px;color:${C.ink2}">Thanks for signing up to receive new articles, technical insights and practical guides on Power Platform, Agentic AI and modern solution architecture.</p>
<p style="margin:0 0 18px;color:${C.ink2}">Please confirm that you want to subscribe. You won't receive anything until you do.</p>
${button(url, 'Confirm subscription')}
<p style="margin:18px 0 0;font-size:13px;color:${C.ink3}">The link is valid for 48 hours. If the button doesn't work, copy this address into your browser:<br><a href="${url}" style="color:${C.accent};word-break:break-all">${esc(url)}</a></p>`;
  const footer = `You're receiving this one-time email because this address was entered in the subscription form on ${esc(siteHost(env))}. If that wasn't you, ignore this email: you won't be subscribed and won't hear from us again.<br><a href="${privacyUrl(env)}" style="color:${C.ink3}">Privacy Notice</a><br>${identity(env, f)}`;
  const text = `Confirm your subscription

Thanks for signing up to receive new articles, technical insights and practical guides on Power Platform, Agentic AI and modern solution architecture.

Please confirm that you want to subscribe (valid for 48 hours):
${url}

You won't receive anything until you confirm. If you didn't sign up, ignore this email: you won't be subscribed.

Privacy Notice: ${privacyUrl(env)}
${identityText(env, f)}
`;
  return { subject, preheader, html: layout(env, { preheader, title: subject, body, footer }), text };
}

// ---------- 2. welcome ----------
export function welcomeEmail(env: Env, unsubscribeUrl: string, f: FooterAddress = {}): Rendered {
  const site = siteUrl(env), unsub = safeUrl(unsubscribeUrl);
  const subject = "You're subscribed: welcome!";
  const preheader = "Your subscription is confirmed. Here's what to expect.";
  const body = `<h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:${C.ink}">Welcome, and thank you for subscribing</h1>
<p style="margin:0 0 14px;color:${C.ink2}">Your subscription is confirmed. When I publish a new article, you'll get a short email with its title, a summary and a link to read it on the website.</p>
<p style="margin:0 0 18px;color:${C.ink2}">Expect practical guides and technical insights on Microsoft Power Platform, agentic AI, Microsoft Foundry and modern solution architecture. No spam, and you can unsubscribe at any time.</p>
${button(`${site}/blog/`, 'Browse the articles')}
<p style="margin:18px 0 0;color:${C.ink2}">${AUTHOR}</p>`;
  const footer = `You're receiving this because you subscribed and confirmed your address on ${esc(siteHost(env))}.<br><a href="${unsub}" style="color:${C.ink3}">Unsubscribe</a> · <a href="${privacyUrl(env)}" style="color:${C.ink3}">Privacy Notice</a><br>${identity(env, f)}`;
  const text = `Welcome, and thank you for subscribing

Your subscription is confirmed. When I publish a new article, you'll get a short email with its title, a summary and a link to read it on the website.

Expect practical guides and technical insights on Microsoft Power Platform, agentic AI, Microsoft Foundry and modern solution architecture. No spam, and you can unsubscribe at any time.

Browse the articles: ${site}/blog/

${AUTHOR}

Unsubscribe: ${unsub}
Privacy Notice: ${privacyUrl(env)}
${identityText(env, f)}
`;
  return { subject, preheader, html: layout(env, { preheader, title: subject, body, footer }), text };
}

/** Sent instead of a confirmation when the address is already an active subscriber. */
export function alreadySubscribedEmail(env: Env, unsubscribeUrl: string, f: FooterAddress = {}): Rendered {
  const site = siteUrl(env), unsub = safeUrl(unsubscribeUrl);
  const subject = "You're already subscribed";
  const preheader = 'No action needed: this address already receives new articles.';
  const body = `<h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:${C.ink}">You're already subscribed</h1>
<p style="margin:0 0 14px;color:${C.ink2}">Someone, probably you, entered this address in the subscription form on ${esc(siteHost(env))}. It is already subscribed, so there is nothing to confirm and nothing has changed.</p>
<p style="margin:0 0 18px;color:${C.ink2}">You'll keep receiving a short email when a new article is published.</p>
${button(`${site}/blog/`, 'Browse the articles')}
<p style="margin:18px 0 0;color:${C.ink2}">${AUTHOR}</p>`;
  const footer = `You're receiving this one-time note because this address was entered in the subscription form on ${esc(siteHost(env))}.<br><a href="${unsub}" style="color:${C.ink3}">Unsubscribe</a> · <a href="${privacyUrl(env)}" style="color:${C.ink3}">Privacy Notice</a><br>${identity(env, f)}`;
  const text = `You're already subscribed

Someone, probably you, entered this address in the subscription form on ${siteHost(env)}. It is already subscribed, so there is nothing to confirm and nothing has changed.

You'll keep receiving a short email when a new article is published.

Browse the articles: ${site}/blog/

${AUTHOR}

Unsubscribe: ${unsub}
Privacy Notice: ${privacyUrl(env)}
${identityText(env, f)}
`;
  return { subject, preheader, html: layout(env, { preheader, title: subject, body, footer }), text };
}

// ---------- 3. new article (Sender.net campaign) ----------
/** `unsubscribe` is Sender.net's unsubscribe merge tag (replaced per recipient by Sender.net), or a plain URL in previews. */
export function articleEmail(env: Env, a: ArticleItem, unsubscribe: string, f: FooterAddress = {}): Rendered {
  const site = siteUrl(env), url = safeUrl(a.url), cover = a.cover ? safeUrl(a.cover) : null;
  const unsub = isMergeTag(unsubscribe) ? unsubscribe.trim() : safeUrl(unsubscribe);
  const title = oneLine(a.title, 200), summary = oneLine(a.summary, 600), category = oneLine(a.category, 60);
  const meta = [category, fmtDate(a.date), `${a.readingMinutes} min read`].filter(Boolean);
  const subject = oneLine(`New article: ${title}`, 150);
  const preheader = oneLine(summary, 140);
  const body = `<p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.accent}">New article</p>
<h1 style="margin:0 0 10px;font-size:26px;line-height:1.25;color:${C.ink}"><a href="${url}" style="color:${C.ink};text-decoration:none">${esc(title)}</a></h1>
<p style="margin:0 0 18px;font-size:13px;color:${C.ink3}">${meta.map(esc).join(' &nbsp;·&nbsp; ')}</p>
${cover ? `<a href="${url}" style="text-decoration:none"><img src="${cover}" width="544" alt="${esc(`Cover image for ${title}`)}" style="display:block;width:100%;max-width:544px;height:auto;border:0;border-radius:12px;margin:0 0 20px;background:${C.bg}"></a>` : ''}
<p style="margin:0 0 20px;color:${C.ink2}">${esc(summary)}</p>
${button(url, 'Read Article')}
<p style="margin:22px 0 0;font-size:14px;color:${C.ink3}">More articles and tools at <a href="${site}/" style="color:${C.accent}">${esc(siteHost(env))}</a></p>`;
  const footer = `You're receiving this because you subscribed to new articles on ${esc(siteHost(env))}.<br><a href="${unsub}" style="color:${C.ink3}">Unsubscribe</a> · <a href="${privacyUrl(env)}" style="color:${C.ink3}">Privacy Notice</a><br>${identity(env, f)}`;
  const text = `New article: ${title}
${meta.join(' · ')}

${summary}

Read the article: ${url}

More articles and tools: ${site}/

You're receiving this because you subscribed to new articles on ${siteHost(env)}.
Unsubscribe: ${unsub}
Privacy Notice: ${privacyUrl(env)}
${identityText(env, f)}
`;
  return { subject, preheader, html: layout(env, { preheader, title: subject, body, footer }), text };
}
