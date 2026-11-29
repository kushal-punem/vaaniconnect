import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { END_LONG, END_SHORT, endDelay, soundsUnfinished } from '../src/logic/endpoint';

describe('soundsUnfinished: does the sentence end mid-thought?', () => {
  it('a joining word or a number still being said', () => {
    for (const t of ['BP ek sau tees by', 'BP ek sau', 'Sunita Devi aur', 'बीपी एक सौ तीस बाय', 'बीपी एक सौ', 'Hb das point']) {
      expect(soundsUnfinished(t), t).toBe(true);
    }
  });

  it('a field name with no value yet', () => {
    for (const t of ['Sunita Devi Rampur BP', 'naam', 'saat mahine Hb', 'सुनीता देवी गांव', 'agla checkup', 'mobile number']) {
      expect(soundsUnfinished(t), t).toBe(true);
    }
  });

  it('"nahi nahi" waits for the right value, a plain "nahi" does not', () => {
    expect(soundsUnfinished('BP 130 nahi nahi')).toBe(true);
    expect(soundsUnfinished('बीपी 130 नहीं नहीं')).toBe(true);
    expect(soundsUnfinished('bukhar nahi')).toBe(false);
    expect(soundsUnfinished('koi dikkat nahi')).toBe(false);
  });

  it('finished sentences end quickly', () => {
    for (const t of [
      'Sunita Devi, Rampur, saat mahine, BP ek sau tees by nabbe, Hb das',
      'saat mahine',                        // the value came before "mahine"
      'सुनीता देवी रामपुर सात महीने बीपी 130 बाय 80',
      'haan', 'sab clear karo', '',
    ]) expect(soundsUnfinished(t), t).toBe(false);
    expect(endDelay('haan')).toBe(END_SHORT);
    expect(endDelay('BP ek sau')).toBe(END_LONG);
  });
});

// ---------- listen(): the app ends the sentence after silence ----------

class FakeRec {
  static last: FakeRec;
  lang = ''; interimResults = false; continuous = false;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  stopped = 0;
  constructor() { FakeRec.last = this; }
  start() {}
  stop() { this.stopped++; this.onend?.(); }
  /** Chrome's result event: `[text, isFinal]` per result. */
  say(...results: [string, boolean][]) {
    this.onresult?.({ resultIndex: 0, results: results.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f })) });
  }
}

describe('listen() with endDelay', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.resetModules(); vi.stubGlobal('webkitSpeechRecognition', FakeRec); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const handlers = () => ({ onInterim: vi.fn(), onFinal: vi.fn(), onError: vi.fn(), onEnd: vi.fn() });

  it('keeps the mic open over a pause mid-thought, then ends after a short silence', async () => {
    const { listen } = await import('../src/voice/webSpeech');
    const h = handlers();
    listen(h, { endDelay });
    const rec = FakeRec.last;
    expect(rec.continuous).toBe(true);
    rec.say(['BP ek sau', false]);
    await vi.advanceTimersByTimeAsync(1500);          // a pause that Chrome would have ended on
    expect(rec.stopped).toBe(0);
    rec.say(['BP ek sau tees by nabbe', false]);
    await vi.advanceTimersByTimeAsync(END_SHORT + 10);
    expect(rec.stopped).toBe(1);
    expect(h.onFinal).toHaveBeenCalledWith('BP ek sau tees by nabbe');   // the last words count even if not final yet
  });

  it('joins final pieces with spaces', async () => {
    const { listen } = await import('../src/voice/webSpeech');
    const h = handlers();
    listen(h, { endDelay });
    FakeRec.last.say(['Sunita Devi', true], ['Rampur', true]);
    await vi.advanceTimersByTimeAsync(END_SHORT + 10);
    expect(h.onFinal).toHaveBeenCalledWith('Sunita Devi Rampur');
  });

  it('without endDelay, Chrome decides (as before)', async () => {
    const { listen } = await import('../src/voice/webSpeech');
    listen(handlers());
    expect(FakeRec.last.continuous).toBe(false);
  });

  it('stops after the maximum time', async () => {
    const { listen } = await import('../src/voice/webSpeech');
    listen(handlers(), { endDelay: () => 60_000, maxMs: 5000 });
    FakeRec.last.say(['BP', false]);
    await vi.advanceTimersByTimeAsync(5001);
    expect(FakeRec.last.stopped).toBe(1);
  });
});
