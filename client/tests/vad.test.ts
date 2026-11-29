import { describe, it, expect } from 'vitest';
import { createVad } from '../src/logic/vad';

/** Feed readings every 30 ms; returns the time (ms) it fired, or -1. */
function run(levels: number[], opts = {}) {
  const vad = createVad(opts);
  for (let i = 0; i < levels.length; i++) if (vad.feed(levels[i], i * 30)) return i * 30;
  return -1;
}
const quiet = (n: number, level = 0.005) => Array(n).fill(level);
const loud = (n: number, level = 0.1) => Array(n).fill(level);

describe('createVad: hears the user talking in ~150 ms', () => {
  it('fires once speech has lasted the hold time', () => {
    const at = run([...quiet(10), ...loud(10)]);
    // speech began between the readings at 270 and 300 ms: fires ~150 ms later, within one reading
    expect(at).toBeGreaterThanOrEqual(300 + 150 - 30);
    expect(at).toBeLessThanOrEqual(300 + 150);
  });

  it('ignores a short click', () => {
    expect(run([...quiet(10), ...loud(3), ...quiet(10)])).toBe(-1);
  });

  it('ignores steady background, even when loud (the app\'s own voice on a speaker)', () => {
    expect(run(loud(60, 0.08))).toBe(-1);
  });

  it('still hears a voice clearly louder than that background', () => {
    expect(run([...loud(20, 0.04), ...loud(10, 0.2)])).toBeGreaterThan(0);
  });

  it('never fires below the minimum level in a silent room', () => {
    expect(run([...quiet(10, 0.0001), ...loud(20, 0.01)])).toBe(-1);
  });

  it('fires once, and again after reset', () => {
    const vad = createVad();
    const feed = (levels: number[], t0: number) => levels.map((l, i) => vad.feed(l, t0 + i * 30)).filter(Boolean).length;
    expect(feed([...quiet(5), ...loud(20)], 0)).toBe(1);
    expect(feed(loud(20), 1000)).toBe(0);
    vad.reset();
    expect(feed([...quiet(5), ...loud(20)], 2000)).toBe(1);
  });

  it('speech does not raise the background level', () => {
    // a long quiet period, a pause-filled sentence: each burst is still heard as loud
    const vad = createVad({ holdMs: 60 });
    let t = 0;
    const feed = (l: number) => vad.feed(l, (t += 30));
    quiet(10).forEach(feed);
    const fired = [...loud(1), ...quiet(1), ...loud(1), ...loud(1), ...loud(1)].map(feed);
    expect(fired.some(Boolean)).toBe(true);
  });
});
