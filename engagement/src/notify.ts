// Email notification to the site owner when a visitor submits a comment (it waits in the moderation queue).
// Sent through the Cloudflare send_email binding (NOTIFY_EMAIL) as plain text. The recipient and sender come from the
// NOTIFY_TO and NOTIFY_FROM secrets, so no personal address is stored in the repository. If any of the three is
// missing, nothing is sent. A failed send is logged (without comment content) and never affects the comment itself.
import { type Env, splitList } from './util';

export interface NewComment {
  id: string;
  contentId: string;
  title: string;
  path: string;
  parentId: string | null;
  parentName: string | null;
  name: string;
  body: string;
  at: string;
}

/** One line, no control characters, bounded length: safe for a subject line. */
const oneLine = (s: string, max: number) => {
  const t = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return [...t].length > max ? [...t].slice(0, max - 1).join('') + '…' : t;
};

export function commentEmail(env: Env, c: NewComment): { subject: string; text: string } {
  const site = splitList(env.SITE_ORIGINS)[0] ?? '';
  const subject = oneLine(`${c.parentId ? 'New reply' : 'New comment'} awaiting approval: “${c.title}” from ${c.name}`, 200);
  const text = [
    `${c.name} (name entered by the visitor) ${c.parentId ? `replied to ${c.parentName ?? 'a comment'}` : 'commented'} on “${c.title}”.`,
    'It is not public until you approve it.',
    '',
    c.body,
    '',
    `Page: ${site}${c.path}`,
    `Approve, reply or delete: https://${env.ADMIN_HOST}/#moderation`,
    '(Approve first; Reply as author appears on approved comments.)',
    `Submitted: ${c.at} (UTC) · Comment ID: ${c.id}`,
  ].join('\n');
  return { subject, text };
}

export async function notifyNewComment(env: Env, c: NewComment): Promise<void> {
  if (!env.NOTIFY_EMAIL || !env.NOTIFY_TO || !env.NOTIFY_FROM) { console.log('engagement: comment notification skipped (not configured)'); return; }
  const { subject, text } = commentEmail(env, c);
  try {
    await env.NOTIFY_EMAIL.send({ from: { email: env.NOTIFY_FROM, name: 'Website comments' }, to: env.NOTIFY_TO, subject, text });
    console.log('engagement: comment notification sent', c.id);
  } catch (e) {
    console.error('engagement: comment notification failed', e instanceof Error ? e.message : String(e));
  }
}
