import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isSpeaking, speak, stopSpeaking } from '../src/voice/tts';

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
