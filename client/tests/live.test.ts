import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createLiveClear } from '../src/logic/live';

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
