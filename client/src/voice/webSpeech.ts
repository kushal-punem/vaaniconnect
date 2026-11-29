// Chrome / Edge speech recognition (Web Speech API). Free, no API key.
// Needs Chrome or Edge, internet, and a page on localhost or HTTPS.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export const speechSupported = Boolean(SR);

export interface ListenHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (error: string) => void;
  onEnd: () => void;
}

export interface ListenOptions {
  lang?: string;
  /**
   * The app decides when the user has finished: the mic stays open (continuous) and stops after this
   * much silence (ms) following the text so far. Without it, Chrome decides (and cuts off at short pauses).
   */
  endDelay?: (text: string) => number;
  /** Stop after this long whatever happens (ms). */
  maxMs?: number;
}

export function listen(h: ListenHandlers, opts: ListenOptions = {}) {
  if (!SR) { h.onError('not-supported'); return { stop() {} }; }
  const { lang = 'hi-IN', endDelay, maxMs = 30_000 } = opts;
  const rec = new SR();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = Boolean(endDelay);
  let finalText = '', pending = '';
  let silence: ReturnType<typeof setTimeout> | undefined;
  const cap = setTimeout(() => rec.stop(), maxMs);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rec.onresult = (e: any) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += (finalText && !/\s$/.test(finalText) && !/^\s/.test(t) ? ' ' : '') + t;
      else interim += t;
    }
    pending = interim;
    const all = (finalText + ' ' + interim).trim();
    h.onInterim(all);
    if (endDelay) { clearTimeout(silence); silence = setTimeout(() => rec.stop(), endDelay(all)); }
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rec.onerror = (e: any) => h.onError(e.error);
  rec.onend = () => {
    clearTimeout(silence); clearTimeout(cap);
    // stop() normally turns the last words into a final result; if it did not, keep them anyway
    const text = (finalText + ' ' + pending).trim();
    if (text) h.onFinal(text);
    h.onEnd();
  };
  rec.start();
  return { stop: () => { clearTimeout(silence); rec.stop(); } };
}
