import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chunks, isSpeaking, pickVoice, speak, stopSpeaking } from '../src/voice/tts';

describe('pickVoice: the best-sounding voice for Roman Hindi', () => {
  const V = (name: string, lang: string, localService = true) => ({ name, lang, localService });
  const local = V('Lekha', 'hi-IN');
  const google = V('Google हिन्दी', 'hi-IN', false);
  const edge = V('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN', false);
  const enIN = V('Google English (India)', 'en-IN', false);
  const enUS = V('Google US English', 'en-US', false);

  it('prefers Edge natural voices, then Google, then other online, then local', () => {
    expect(pickVoice([local, google, edge])).toBe(edge);
    expect(pickVoice([local, google])).toBe(google);
    expect(pickVoice([local, V('Online Hindi', 'hi_IN', false)])?.name).toBe('Online Hindi');
  });

  it('any Hindi voice beats an Indian English one', () => {
    expect(pickVoice([enIN, local])).toBe(local);
  });

  it('falls back to Indian English, never US English', () => {
    expect(pickVoice([enUS, enIN])).toBe(enIN);
    expect(pickVoice([enUS])).toBeUndefined();
    expect(pickVoice([])).toBeUndefined();
  });
});

// Fake browser speech synthesis: utterances are kept so the test decides when they end
class FakeUtterance {
  text: string; lang = ''; rate = 1; voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(text: string) { this.text = text; }
}
let queue: FakeUtterance[] = [];
const synth = {
  getVoices: () => [],
  speak: (u: FakeUtterance) => { queue.push(u); },
  cancel: () => { const q = queue; queue = []; q.forEach((u) => u.onerror?.({ error: 'interrupted' })); },
};

describe('speak(text, { onEnd })', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    queue = [];
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('calls onEnd once when the speech ends', () => {
    const onEnd = vi.fn();
    speak('Gaon kaunsa hai?', { onEnd });
    expect(isSpeaking()).toBe(true);
    const u = queue[0];
    u.onend?.(); u.onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(isSpeaking()).toBe(false);
  });

  it('does not call onEnd when stopped (barge-in)', () => {
    const onEnd = vi.fn();
    speak('Gaon kaunsa hai?', { onEnd });
    const u = queue[0];
    stopSpeaking();
    u.onend?.();
    vi.runAllTimers();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('does not call onEnd of older speech replaced by newer speech', () => {
    const first = vi.fn(), second = vi.fn();
    speak('one', { onEnd: first });
    speak('two', { onEnd: second });
    vi.runAllTimers();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);   // the safety timer ends the newest one
  });

  it('calls onEnd anyway if the browser never fires onend', () => {
    const onEnd = vi.fn();
    speak('Hb kitna hai?', { onEnd });
    vi.advanceTimersByTime(10_000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('with no speech support, onEnd runs at once (the app can still listen)', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('speechSynthesis', undefined);
    const onEnd = vi.fn();
    speak('Hb kitna hai?', { onEnd });
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('long replies are spoken in pieces', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    queue = [];
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const LONG = 'Theek hai, Rekha ji, Ramnagar. 4 mahine. Baaki bhi bhar diya. Dhyan dein: BP 150 by 100 high hai, Hb 6.5 bahut kam hai, tez sar dard aur sujan, khatre ka lakshan. Aaj hi ANM ya PHC ko refer karein. Sahi hai?';

  it('splits at sentence ends, never inside a number, and keeps every word', () => {
    const parts = chunks(LONG);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 140 || !p.includes('. '))).toBe(true);
    expect(parts.join(' ')).toBe(LONG);
    expect(chunks('Hb 6.5 kar diya.')).toEqual(['Hb 6.5 kar diya.']);
  });

  it('calls onEnd only after the last piece', () => {
    const onEnd = vi.fn();
    speak(LONG, { onEnd });
    expect(queue.length).toBeGreaterThan(1);
    queue[0].onend?.();
    expect(onEnd).not.toHaveBeenCalled();
    queue[queue.length - 1].onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('a stop silences every piece and calls no onEnd', () => {
    const onEnd = vi.fn();
    speak(LONG, { onEnd });
    stopSpeaking();
    vi.runAllTimers();
    expect(queue).toEqual([]);
    expect(onEnd).not.toHaveBeenCalled();
  });
});
