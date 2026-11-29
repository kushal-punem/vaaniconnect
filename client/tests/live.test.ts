import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createLiveClear, createLivePreview } from '../src/logic/live';

const hasClear = async (t: string) => /clear karo|sab hata/.test(t);

describe('live clear-all on the interim transcript', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('clears once as soon as a clear-all is heard, and reports it at the end', async () => {
    const onClear = vi.fn();
    const live = createLiveClear({ detect: hasClear, onClear });
    live.start();
    live.interim('Sunita Devi Rampur');
    await vi.advanceTimersByTimeAsync(300);
    expect(onClear).not.toHaveBeenCalled();
    live.interim('Sunita Devi Rampur sab clear karo');
    await vi.advanceTimersByTimeAsync(300);
    expect(onClear).toHaveBeenCalledTimes(1);
    live.interim('Sunita Devi Rampur sab clear karo Rekha');
    await vi.advanceTimersByTimeAsync(300);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(live.finish()).toBe(true);
    expect(live.finish()).toBe(false);                 // second end of the same utterance
  });

  it('waits for the speaker to pause (debounce)', async () => {
    const detect = vi.fn(hasClear);
    const live = createLiveClear({ detect, onClear: () => {}, delay: 250 });
    live.start();
    live.interim('sab');
    await vi.advanceTimersByTimeAsync(100);
    live.interim('sab clear');
    await vi.advanceTimersByTimeAsync(100);
    live.interim('sab clear karo');
    await vi.advanceTimersByTimeAsync(300);
    expect(detect).toHaveBeenCalledTimes(1);
    expect(detect).toHaveBeenCalledWith('sab clear karo');
  });

  it('ignores an answer that arrives after the utterance ended', async () => {
    const onClear = vi.fn();
    let answer: (v: boolean) => void = () => {};
    const live = createLiveClear({ detect: () => new Promise((r) => { answer = r; }), onClear });
    live.start();
    live.interim('sab clear karo');
    await vi.advanceTimersByTimeAsync(300);
    expect(live.finish()).toBe(false);
    answer(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(onClear).not.toHaveBeenCalled();
  });

  it('does nothing when the mic is not open (typed text)', async () => {
    const onClear = vi.fn();
    const live = createLiveClear({ detect: hasClear, onClear });
    live.interim('sab clear karo');
    await vi.advanceTimersByTimeAsync(300);
    expect(onClear).not.toHaveBeenCalled();
    expect(live.finish()).toBe(false);
  });

  it('a failed request is ignored', async () => {
    const onClear = vi.fn();
    const live = createLiveClear({ detect: () => Promise.reject(new Error('offline')), onClear });
    live.start();
    live.interim('sab clear karo');
    await vi.advanceTimersByTimeAsync(300);
    expect(onClear).not.toHaveBeenCalled();
  });

  it('a new utterance can clear again', async () => {
    const onClear = vi.fn();
    const live = createLiveClear({ detect: hasClear, onClear });
    live.start(); live.interim('sab clear karo'); await vi.advanceTimersByTimeAsync(300); live.finish();
    live.start(); live.interim('sab hata do'); await vi.advanceTimersByTimeAsync(300);
    expect(onClear).toHaveBeenCalledTimes(2);
  });
});

describe('live preview on the interim transcript', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const upper = async (t: string) => t.toUpperCase();

  it('shows results while the user keeps talking (throttle, not debounce)', async () => {
    const onPreview = vi.fn();
    const p = createLivePreview({ extract: upper, onPreview, every: 300 });
    p.start();
    // interim text every 100 ms with no pause: a debounce would never fire
    for (const t of ['su', 'suni', 'sunita', 'sunita de', 'sunita devi', 'sunita devi ram']) {
      p.interim(t);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(onPreview.mock.calls.length).toBeGreaterThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(onPreview).toHaveBeenLastCalledWith('SUNITA DEVI RAM');   // the newest text wins
  });

  it('has at most one request at a time', async () => {
    let running = 0, most = 0;
    const slow = async (t: string) => { running++; most = Math.max(most, running); await new Promise((r) => setTimeout(r, 500)); running--; return t; };
    const p = createLivePreview({ extract: slow, onPreview: () => {}, every: 100 });
    p.start();
    for (let i = 0; i < 10; i++) { p.interim(`text ${i}`); await vi.advanceTimersByTimeAsync(100); }
    await vi.advanceTimersByTimeAsync(2000);
    expect(most).toBe(1);
  });

  it('drops results that arrive after the utterance ended', async () => {
    const onPreview = vi.fn();
    const slow = async (t: string) => { await new Promise((r) => setTimeout(r, 500)); return t; };
    const p = createLivePreview({ extract: slow, onPreview, every: 100 });
    p.start();
    p.interim('Sunita');
    await vi.advanceTimersByTimeAsync(200);     // request in flight
    p.finish();
    await vi.advanceTimersByTimeAsync(1000);
    expect(onPreview).not.toHaveBeenCalled();
  });

  it('drops results from an older utterance', async () => {
    const onPreview = vi.fn();
    const slow = async (t: string) => { await new Promise((r) => setTimeout(r, 500)); return t; };
    const p = createLivePreview({ extract: slow, onPreview, every: 100 });
    p.start();
    p.interim('old');
    await vi.advanceTimersByTimeAsync(200);
    p.finish(); p.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(onPreview).not.toHaveBeenCalledWith('old');
  });

  it('a failed request does not stop later ones', async () => {
    const onPreview = vi.fn();
    let n = 0;
    const flaky = async (t: string) => { if (n++ === 0) throw new Error('net'); return t; };
    const p = createLivePreview({ extract: flaky, onPreview, every: 100 });
    p.start();
    p.interim('a');
    await vi.advanceTimersByTimeAsync(150);
    p.interim('ab');
    await vi.advanceTimersByTimeAsync(150);
    expect(onPreview).toHaveBeenCalledWith('ab');
  });
});
