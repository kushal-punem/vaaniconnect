// Reads text aloud with the browser's Hindi voice, if the system has one.
// `onEnd` runs once when this text has finished, so the app can start listening for the answer.
// It does not run when the speech was stopped (barge-in) or replaced by newer speech.

let current = 0;        // id of the latest speak(); older or stopped utterances are ignored
let speaking = false;

export interface SpeakOptions { onEnd?: () => void }

export function speak(text: string, opts: SpeakOptions = {}): void {
  const id = ++current;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (id !== current) return;
    speaking = false;
    opts.onEnd?.();
  };
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'hi-IN';
    u.rate = 0.95;
    const voice = speechSynthesis.getVoices().find((v) => /hi[-_]IN/i.test(v.lang));
    if (voice) u.voice = voice;
    u.onend = finish;
    u.onerror = finish;   // "interrupted" / "canceled" come from a stop or newer speech: the id check skips them
    speechSynthesis.cancel();
    speaking = true;
    speechSynthesis.speak(u);
    // Chrome sometimes never fires onend: give up after the time the sentence could take
    timer = setTimeout(finish, 2000 + text.length * 90);
  } catch {
    finish();           // speech not available: the text is still shown on screen
  }
}

export function stopSpeaking() {
  current++;
  speaking = false;
  try { speechSynthesis.cancel(); } catch { /* ignore */ }
}

export const isSpeaking = () => speaking;
