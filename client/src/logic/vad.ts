// Is the user talking? A loudness detector for barge-in: it hears speech in about 150 ms, long before
// the speech recognizer returns any text. It learns the background level (room noise, and with a
// loudspeaker the app's own voice coming back) and fires only on sound clearly louder than that,
// held long enough not to be a click or a cough. Pure TypeScript: no React, no DOM, no audio.

export interface VadOptions {
  /** How many times louder than the background counts as speech (default 2.5). */
  ratio?: number;
  /** Never fire below this level (RMS, 0-1), however quiet the room (default 0.015). */
  minLevel?: number;
  /** Speech must last this long (ms) to count (default 150). */
  holdMs?: number;
  /** How fast the background level follows the input (0-1 per reading, default 0.05). */
  adapt?: number;
}

export interface Vad {
  /** Start over (new speech from the app): learn the background again. */
  reset(): void;
  /** One loudness reading at time `now` (ms). True once, when speech is detected. */
  feed(level: number, now: number): boolean;
}

export function createVad({ ratio = 2.5, minLevel = 0.015, holdMs = 150, adapt = 0.05 }: VadOptions = {}): Vad {
  let floor = -1, since = -1, last = -1, fired = false;
  return {
    reset() { floor = -1; since = -1; last = -1; fired = false; },
    feed(level, now) {
      if (fired) return false;
      if (floor < 0) { floor = level; last = now; return false; }      // first reading: the background
      const loud = level > Math.max(floor * ratio, minLevel);
      if (!loud) {
        since = -1;
        floor += (level - floor) * adapt;                                // learn from quiet readings only
      } else if (since < 0) {
        since = last;                                                    // loud since the previous reading
      }
      last = now;
      if (since >= 0 && now - since >= holdMs) { fired = true; return true; }
      return false;
    },
  };
}
