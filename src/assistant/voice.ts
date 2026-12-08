// Voice for Voilà, using only the browser's built-in Web Speech API (no library, no service of this site):
// - Dictation (SpeechRecognition): offered only where the browser supports it. Some browsers (for example Chrome)
//   send the audio to their own speech service to turn it into text; the privacy notice says so. Nothing is recorded
//   or sent to this website: only the resulting text ends up in the question box.
// - Read aloud (speechSynthesis): runs in the browser with the voices installed on the device.

type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type RecognitionCtor = new () => Recognition;

const Ctor: RecognitionCtor | undefined = typeof window !== 'undefined'
  ? ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition)
  : undefined;

export const canDictate = !!Ctor;
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

export interface DictationHandlers {
  onText(text: string, final: boolean): void;
  onEnd(finalText: string): void;
  onError(message: string): void;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings to ask by voice.',
  'service-not-allowed': 'Voice input isn’t available in this browser.',
  'no-speech': 'I didn’t hear anything. Try again.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice input needs an internet connection.',
  'language-not-supported': 'Voice input isn’t available for this language.',
};

let active: { rec: Recognition; cancel(): void } | null = null;

/** Starts dictation. Returns a stop function (which keeps what was heard), or null when unsupported. */
export function startDictation(lang: string, h: DictationHandlers): (() => void) | null {
  if (!Ctor) return null;
  active?.cancel();
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';
  let failed = false;
  let cancelled = false;
  rec.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    h.onText((finalText + interim).trim(), !interim);
  };
  rec.onerror = e => {
    if (e.error === 'aborted') return;
    failed = true;
    h.onError(ERRORS[e.error] ?? 'Voice input stopped. Please try again.');
  };
  rec.onend = () => { if (active === handle) active = null; h.onEnd(failed || cancelled ? '' : finalText.trim()); };
  const handle = { rec, cancel() { cancelled = true; try { rec.abort(); } catch { /* ignore */ } } };
  active = handle;
  try { rec.start(); } catch { active = null; h.onError('Voice input couldn’t start. Please try again.'); return null; }
  return () => { try { rec.stop(); } catch { /* already stopped */ } };
}

/** Stops dictation and discards what was heard (used when the panel closes or the conversation is reset). */
export function cancelDictation(): void { const a = active; active = null; a?.cancel(); }

// ------------------------------------------------------------------ read aloud
let speakingId: string | null = null;
let generation = 0;
let onStop: (() => void) | null = null;

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices();
  const base = lang.slice(0, 2).toLowerCase();
  const match = voices.filter(v => v.lang.toLowerCase().startsWith(base));
  // Prefer the natural / online voices browsers ship (Edge "Online (Natural)", Chrome "Google"), then the default.
  return match.find(v => /natural|online/i.test(v.name)) ?? match.find(v => /google/i.test(v.name)) ?? match.find(v => v.default) ?? match[0];
}

/** Splits long text into sentence-sized parts: some browsers stop a single long utterance after ~15 seconds. */
function chunks(text: string): string[] {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?؟。\n]+[.!?؟。]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > 220 && cur) { out.push(cur.trim()); cur = ''; }
    cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function isSpeaking(id: string): boolean { return speakingId === id; }

/** Reads `text` aloud. `done` runs when it finishes or is stopped (including by another message starting). */
export function speak(id: string, text: string, lang: 'en' | 'ar', done: () => void): void {
  stopSpeaking();
  if (!canSpeak || !text.trim()) { done(); return; }
  speakingId = id;
  onStop = done;
  const gen = ++generation;
  const voice = pickVoice(lang === 'ar' ? 'ar' : 'en');
  const list = chunks(text);
  list.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice?.lang ?? (lang === 'ar' ? 'ar-SA' : 'en-US');
    if (voice) u.voice = voice;
    u.rate = 1;
    if (i === list.length - 1) u.onend = () => { if (gen === generation) finish(); };
    u.onerror = () => { if (gen === generation) finish(); };
    speechSynthesis.speak(u);
  });
}

function finish() { const cb = onStop; speakingId = null; onStop = null; cb?.(); }

export function stopSpeaking(): void {
  if (!canSpeak) return;
  const had = speakingId !== null;
  speakingId = null;
  generation++;
  const cb = onStop; onStop = null;
  speechSynthesis.cancel();
  if (had) cb?.();
}

// Voices load asynchronously in some browsers; touching the list early warms it up.
if (canSpeak) { try { speechSynthesis.getVoices(); } catch { /* ignore */ } }
