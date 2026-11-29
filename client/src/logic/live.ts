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

// Live preview: while the user is still speaking, run the engine on the interim transcript and show the
// values it finds, so the form fills as they talk. Throttled, not debounced: people talk without pauses,
// so a debounce would wait for the end. At most one request at a time; the newest text always wins.

export interface LivePreviewDeps<T> {
  /** What the text gives so far (asks the server's engine). */
  extract: (text: string) => Promise<T>;
  /** Show it. Not called with results from an older utterance or after the utterance ended. */
  onPreview: (result: T) => void;
  /** Run at most once every `every` ms (default 300). */
  every?: number;
}

export interface LivePreview {
  start(): void;
  interim(text: string): void;
  /** The utterance ended: late results are dropped. The app clears the preview itself. */
  finish(): void;
}

export function createLivePreview<T>({ extract, onPreview, every = 300 }: LivePreviewDeps<T>): LivePreview {
  let utterance = 0, open = false, busy = false, latest = '', done = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => { if (!timer && !busy) timer = setTimeout(tick, every); };
  async function tick() {
    timer = undefined;
    if (!open || latest === done) return;
    const mine = utterance, text = latest;
    busy = true;
    try {
      const r = await extract(text);
      if (open && mine === utterance) { done = text; onPreview(r); }
    } catch { /* the final sentence is extracted anyway */ }
    busy = false;
    if (open && mine === utterance && latest !== done) schedule();   // more was said meanwhile
  }
  return {
    start() { utterance++; open = true; latest = ''; done = ''; clearTimeout(timer); timer = undefined; },
    interim(text) {
      if (!open || !text.trim()) return;
      latest = text;
      schedule();
    },
    finish() { open = false; clearTimeout(timer); timer = undefined; },
  };
}
