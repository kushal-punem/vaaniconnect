// Reads text aloud with the browser's Hindi voice, if the system has one.
// `onEnd` runs once when this text has finished, so the app can start listening for the answer.
// It does not run when the speech was stopped (barge-in) or replaced by newer speech.

let current = 0;        // id of the latest speak(); older or stopped utterances are ignored
let speaking = false;
const watchers = new Set<(on: boolean) => void>();
function setSpeaking(on: boolean) {
  if (speaking === on) return;
  speaking = on;
  watchers.forEach((w) => w(on));
}
/** Be told when VaaniConnect starts or stops speaking. Returns a function that stops telling. */
export function onSpeakingChange(w: (on: boolean) => void): () => void {
  watchers.add(w);
  return () => { watchers.delete(w); };
}

export interface SpeakOptions { onEnd?: () => void }

/** The parts of a browser voice that matter for choosing one. */
export interface VoiceInfo { name: string; lang: string; localService?: boolean }

/**
 * How good a voice sounds for Roman Hindi, higher is better; -1 = not usable.
 * Edge "Natural" (Swara, Madhur) > Chrome "Google हिन्दी" > other online voices > voices on the device.
 * An Indian English voice is the fallback: it reads Roman Hindi far better than a US or UK voice.
 */
export function voiceScore(v: VoiceInfo): number {
  const lang = v.lang.replace('_', '-').toLowerCase();
  const base = lang.startsWith('hi') ? 10 : lang === 'en-in' ? 0 : -1;
  if (base < 0) return -1;
  if (/natural/i.test(v.name)) return base + 4;
  if (/google/i.test(v.name)) return base + 3;
  return base + (v.localService === false ? 2 : 1);
}

/** The best voice of `voices` for Roman Hindi, or undefined (the browser default is used). */
export function pickVoice<T extends VoiceInfo>(voices: readonly T[]): T | undefined {
  let best: T | undefined, top = -1;
  for (const v of voices) { const s = voiceScore(v); if (s > top) { best = v; top = s; } }
  return best;
}

// Browsers load voices late (Chrome: empty list until "voiceschanged"), so remember the choice when it comes
let chosen: SpeechSynthesisVoice | undefined;
function voice(): SpeechSynthesisVoice | undefined {
  if (!chosen) chosen = pickVoice(speechSynthesis.getVoices());
  return chosen;
}
try {
  speechSynthesis.addEventListener?.('voiceschanged', () => { chosen = pickVoice(speechSynthesis.getVoices()); });
} catch { /* no speech synthesis */ }

/** Name of the voice in use, for the status panel. */
export const voiceName = (): string => { try { return voice()?.name ?? ''; } catch { return ''; } };

/**
 * Split a reply into pieces of whole sentences, about `max` characters each. Chrome's online voices stop
 * after about 15 seconds of one utterance, and a long risk alert can reach that.
 */
export function chunks(text: string, max = 140): string[] {
  const out: string[] = [];
  let cur = '';
  for (const s of text.split(/(?<=[.?!])\s+/).filter(Boolean)) {
    if (cur && cur.length + 1 + s.length > max) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out.length ? out : [text];
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  const id = ++current;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (id !== current) return;
    setSpeaking(false);
    opts.onEnd?.();
  };
  try {
    const v = voice();
    const parts = chunks(text).map((t) => {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = v?.lang || 'hi-IN';
      u.rate = v && !v.localService ? 1 : 0.95;   // online voices are clear at normal speed
      if (v) u.voice = v;
      u.onerror = finish;   // "interrupted" / "canceled" come from a stop or newer speech: the id check skips them
      return u;
    });
    parts[parts.length - 1].onend = finish;
    speechSynthesis.cancel();
    setSpeaking(true);
    for (const u of parts) speechSynthesis.speak(u);   // the browser queues them
    // Chrome sometimes never fires onend: give up after the time the sentence could take
    timer = setTimeout(finish, 2000 + text.length * 90);
  } catch {
    finish();           // speech not available: the text is still shown on screen
  }
}

export function stopSpeaking() {
  current++;
  setSpeaking(false);
  try { speechSynthesis.cancel(); } catch { /* ignore */ }
}

export const isSpeaking = () => speaking;
