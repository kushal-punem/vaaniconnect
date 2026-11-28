// Live clear-all: while the user is still speaking, check the interim transcript for "sab clear karo"
// and clear the form at once. Pure TypeScript (timers only): no React, no DOM.

export interface LiveClearDeps {
  /** True when the text holds a clear-all command (asks the server's command parser). */
  detect: (text: string) => Promise<boolean>;
  /** Clear the form now. Called at most once per utterance. */
  onClear: () => void;
  /** Wait this long after the last interim change before asking (ms). */
  delay?: number;
}

export interface LiveClear {
  /** The mic opened: a new utterance begins. */
  start(): void;
  /** A new interim transcript arrived. */
  interim(text: string): void;
  /** The utterance ended (final text or mic closed). Returns true if the form was cleared live during it. */
  finish(): boolean;
}

export function createLiveClear({ detect, onClear, delay = 250 }: LiveClearDeps): LiveClear {
  let utterance = 0, open = false, cleared = false, last = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    start() {
      utterance++; open = true; cleared = false; last = '';
      clearTimeout(timer);
    },
    interim(text) {
      if (!open || cleared || !text.trim() || text === last) return;
      last = text;
      clearTimeout(timer);
      const mine = utterance;
      timer = setTimeout(async () => {
        let hit = false;
        try { hit = await detect(text); } catch { return; }
        // ignore late answers: the utterance may have ended or a new one begun meanwhile
        if (hit && open && !cleared && mine === utterance) { cleared = true; onClear(); }
      }, delay);
    },
    finish() {
      const was = open && cleared;
      open = false; cleared = false;
      clearTimeout(timer);
      return was;
    },
  };
}
