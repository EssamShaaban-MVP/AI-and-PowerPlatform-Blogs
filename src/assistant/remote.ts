// Client for the Voilà AI Worker (POST /v1/chat → NDJSON events). Only called after the visitor sends a message;
// nothing is contacted while the assistant is closed. Sends the message, a bounded slice of recent turns and the
// validated page context — never the DOM, storage, cookies or identifiers.
import { PROTOCOL, type ChatEvent, type ChatRequest } from './protocol';

export class RemoteError extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

const TIMEOUT_MS = 45_000;

export async function streamChat(api: string, body: Omit<ChatRequest, 'v'>, onEvent: (e: ChatEvent) => void, signal: AbortSignal): Promise<void> {
  const ctl = new AbortController();
  const abort = () => ctl.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(abort, TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await fetch(`${api.replace(/\/$/, '')}/v1/chat`, {
        method: 'POST', credentials: 'omit', mode: 'cors', referrerPolicy: 'no-referrer', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ v: PROTOCOL, ...body }),
      });
    } catch { throw new RemoteError(signal.aborted ? 'cancelled' : 'network'); }
    if (res.status === 429) throw new RemoteError('rate_limited');
    if (res.status === 426) throw new RemoteError('upgrade_required');
    if (!res.ok || !res.body) throw new RemoteError('http_' + res.status);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '', sawDone = false;
    for (;;) {
      let chunk: ReadableStreamReadResult<string>;
      try { chunk = await reader.read(); } catch { throw new RemoteError(signal.aborted ? 'cancelled' : 'interrupted'); }
      if (chunk.done) break;
      buf += chunk.value;
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let e: ChatEvent;
        try { e = JSON.parse(line); } catch { continue; }
        if (!e || typeof e !== 'object' || typeof (e as { t?: unknown }).t !== 'string') continue;
        if (e.t === 'done') sawDone = true;
        onEvent(e);
      }
    }
    if (!sawDone) throw new RemoteError('interrupted');
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
