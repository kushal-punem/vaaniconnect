// Voice commands inside a sentence: "sab clear karo", "BP hata do", "undo" / "wapas karo".
// Runs before extraction. Only explicit command words trigger a command: "nahi" never does,
// because it already means correction ("130 nahi 140") or negation ("bukhar nahi").
import type { FormField, FormSchema } from './index';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const VE = require('./engine.js');

export type Op =
  | { op: 'clear_all' } | { op: 'clear'; field: string } | { op: 'undo' }
  | { op: 'ask_clear' }                       // bare "clear karo": ask "Poora form clear karun?" before clearing
  | { op: 'skip' } | { op: 'back' } | { op: 'stop' }   // follow-up only: "chhod do", "pichla", "ruko"
  | { op: 'confirm' } | { op: 'reject' };     // follow-up only: "haan" / "nahi" to a guess
export type FollowupOp = 'skip' | 'back' | 'stop';
export interface CommandResult { ops: Op[]; rest: string }

interface Tok { o: string; n: string }
interface Hit { op: Op; start: number; end: number }

const norm = (w: string): string => VE.norm(w);
const S = (list: string[]) => new Set(list.map(norm));

// Devanagari is transliterated by the engine: क्लियर -> kliyar, हटा -> hata, वापस -> vapas, अनडू -> andu
const CLEAR = S(['clear', 'kliyar', 'kliar', 'klear', 'hata', 'hatao', 'hatado', 'mita', 'mitao', 'mitado',
  'delete', 'dilit', 'remove', 'rimuv', 'erase', 'saaf', 'saph']);
const RESET = S(['reset', 'riset', 'risat']);
const ALL = S(['sab', 'sabhi', 'sara', 'sari', 'sare', 'all', 'everything', 'pura', 'puri', 'form', 'pharm', 'fom', 'kuch']);
const ALL_HEAD = S(['sab', 'sabhi', 'sara', 'sari', 'sare', 'all', 'everything', 'pura', 'puri', 'form', 'pharm', 'fom']);
// words that finish a command: "hata do", "clear kar do", "mita dijiye"
const ENDING = S(['karo', 'kar', 'kardo', 'kariye', 'kijiye', 'do', 'dijiye', 'dijie', 'dena', 'de', 'dalo', 'please', 'plz', 'lo', 'le']);
const UNDO = S(['undo', 'andu', 'anduu']);
const WAPAS = S(['wapas', 'vapas', 'vaapas', 'wapis', 'vapis']);
const WAPAS_ACT = S(['karo', 'kar', 'kardo', 'kariye', 'kijiye', 'lo', 'le', 'lijiye', 'do', 'dijiye', 'undo']);
const PICHLA = S(['pichla', 'pichhla', 'pichli', 'pichle', 'last', 'previous']);
// lead-in said before an undo: "galti ho gayi, wapas karo", "pichla wala wapas"
const UNDO_LEAD = S(['galti', 'ho', 'gai', 'gayi', 'gaya', 'sorry', 'oops', 'pichla', 'pichhla', 'pichli', 'pichle',
  'vala', 'wala', 'vali', 'wali', 'badlav', 'wapas', 'vapas']);
// small words allowed between a field name and the verb: "BP ko hata do"
const GLUE = S(['ko', 'ka', 'ki', 'ke', 'vala', 'wala', 'vali', 'wali', 'bhi', 'field']);
// what may be left over after removing commands without being worth extracting
const JUNK = S(['nahi', 'nahin', 'nai', 'no', 'not', 'na', 'mat', 'galat', 'ki', 'ka', 'ke', 'ko', 'hai', 'he', 'aur',
  'or', 'and', 'to', 'ji', 'bhi', 'ab', 'abhi', 'ok', 'okay', 'please', 'acha', 'achha', 'arre', 'are', 'hmm', 'um',
  'haan', 'han', 'ha', 'haanji', 'hanji', 'yes', 'theek', 'thik', 'sahi', 'bilkul']);

const has = (T: Tok[], i: number, set: Set<string>) => i >= 0 && i < T.length && set.has(T[i].n);
const eatEndings = (T: Tok[], j: number) => { while (has(T, j, ENDING)) j++; return j; };
const words = (T: Tok[]) => T.filter((t) => t.n !== ',');

// ---------- field names: label, each part of "Gaon · Village", and syn ----------
function fieldNames(fd: FormField): string[][] {
  const raw = [fd.label, ...fd.label.split('·'), ...(fd.syn || [])]
    .map((s) => s.replace(/\([^)]*\)/g, ' ').trim())
    .filter(Boolean);
  const seen = new Set<string>(), out: string[][] = [];
  for (const s of raw) {
    const nm = (VE.tokenize(s) as Tok[]).map((t) => t.n).filter((n) => n !== ',');
    const key = nm.join(' ');
    if (nm.length && !seen.has(key)) { seen.add(key); out.push(nm); }
  }
  return out;
}

// same tolerance as extractGeneric: one typo allowed in words of 5+ letters
const close = (a: string, b: string) => VE.lev(a, b) <= (b.length >= 5 ? 1 : 0);

function fieldAt(T: Tok[], i: number, names: Map<string, string[][]>, dir: 'start' | 'end') {
  let best: { field: string; start: number; end: number } | null = null;
  for (const [field, list] of names) for (const nm of list) {
    const start = dir === 'start' ? i : i - nm.length + 1, end = start + nm.length;
    if (start < 0 || end > T.length) continue;
    if (!nm.every((w, d) => close(T[start + d].n, w))) continue;
    if (!best || nm.length > best.end - best.start) best = { field, start, end };
  }
  return best;
}

// ---------- matchers: each returns the command span starting at token i ----------
function undoAt(T: Tok[], i: number, whole: boolean): Hit | null {
  let lead = i;
  while (has(T, lead - 1, UNDO_LEAD)) lead--;
  const done = (end: number): Hit => {
    let e = eatEndings(T, end);
    while (has(T, e, WAPAS) || has(T, e, UNDO)) e = eatEndings(T, e + 1);
    return { op: { op: 'undo' }, start: lead, end: e };
  };
  if (has(T, i, UNDO)) return done(i + 1);
  if (has(T, i, WAPAS)) {
    if (has(T, i + 1, WAPAS_ACT)) return done(i + 2);                        // "wapas karo", "wapas lo"
    let p = i - 1;
    while (has(T, p, GLUE)) p--;
    if (has(T, p, PICHLA)) return done(i + 1);                               // "pichla wala wapas"
    if (whole) return done(i + 1);                                           // "wapas" as the whole sentence
  }
  return null;
}

function clearAllAt(T: Tok[], i: number): Hit | null {
  const hit = (start: number, end: number): Hit => ({ op: { op: 'clear_all' }, start, end: eatEndings(T, end) });
  // "sab clear karo", "sab kuch hata do", "pura form mita do", "form reset karo"
  if (has(T, i, ALL_HEAD)) {
    let j = i;
    while (has(T, j, ALL)) j++;
    if (has(T, j, CLEAR) || has(T, j, RESET)) return hit(i, j + 1);
  }
  // "clear all", "hata do sab", "reset form", "reset"
  if (has(T, i, CLEAR) || has(T, i, RESET)) {
    let j = eatEndings(T, i + 1), k = j;
    while (has(T, k, ALL)) k++;
    if (k > j && has(T, j, ALL_HEAD)) return hit(i, k);
    if (has(T, i, RESET)) return hit(i, i + 1);
  }
  const n = T[i]?.n, n1 = T[i + 1]?.n, n2 = T[i + 2]?.n;
  if (n === 'start' && (n1 === 'over' || n1 === 'again' || n1 === 'agen' || n1 === 'fresh')) return hit(i, i + 2);
  if (n === 'fresh' && n1 === 'start') return hit(i, i + 2);
  if (n === 'shuru' && n1 === 'se') return hit(i, i + 2);                      // "shuru se (karo)"
  if ((n === 'phir' || n === 'fir' || n === 'pir') && n1 === 'se' && n2 === 'shuru') return hit(i, i + 3);
  if ((n === 'dobara' || n === 'dubara') && n1 === 'shuru') return hit(i, i + 2);
  return null;
}

function clearFieldAt(T: Tok[], i: number, names: Map<string, string[][]>): Hit | null {
  // "<field> (ko) hata do": field name ends just before the verb
  if (has(T, i, CLEAR)) {
    let p = i - 1;
    while (has(T, p, GLUE)) p--;
    const f = fieldAt(T, p, names, 'end');
    if (f) return { op: { op: 'clear', field: f.field }, start: f.start, end: eatEndings(T, i + 1) };
    // "clear village", "hata do BP"
    const j = eatEndings(T, i + 1);
    const g = fieldAt(T, j, names, 'start');
    if (g) return { op: { op: 'clear', field: g.field }, start: i, end: eatEndings(T, g.end) };
  }
  return null;
}

export function parseCommands(form: FormSchema, text: string): CommandResult {
  const T = VE.tokenize(text) as Tok[];
  const W = words(T).map((t) => t.n);
  const names = new Map(form.fields.map((f) => [f.id, fieldNames(f)] as [string, string[][]]));

  // whole sentence is just "wapas" / "clear" (+ "karo")
  const onlyVerb = (set: Set<string>) => W.length > 0 && set.has(W[0]) && W.slice(1).every((w) => ENDING.has(w));
  const wholeWapas = onlyVerb(WAPAS);

  const hits: Hit[] = [];
  for (let i = 0; i < T.length;) {
    if (T[i].n === ',') { i++; continue; }
    const h = undoAt(T, i, wholeWapas) || clearAllAt(T, i) || clearFieldAt(T, i, names);
    if (h) {
      // the field name of a clear can begin before i; never overlap an earlier command
      if (hits.length && h.start < hits[hits.length - 1].end) h.start = hits[hits.length - 1].end;
      hits.push(h);
      i = h.end;
    } else i++;
  }
  if (!hits.length && W.length && W.every((w, k) => (k === 0 ? w === 'clear' || w === 'kliyar' : ENDING.has(w)))) {
    hits.push({ op: { op: 'ask_clear' }, start: 0, end: T.length });           // "clear" / "clear karo": ask first
  }
  if (!hits.length) return { ops: [], rest: text };

  // only what comes after the last clear-all counts
  let last = -1;
  hits.forEach((h, k) => { if (h.op.op === 'clear_all') last = k; });
  const kept = last >= 0 ? hits.slice(last) : hits;
  const from = last >= 0 ? hits[last].end : 0;

  const out: string[] = [];
  let i = from;
  for (const h of kept) {
    if (h.op.op === 'clear_all') continue;
    for (; i < h.start; i++) out.push(T[i].o);
    out.push(',');                                                           // keep neighbours apart
    i = h.end;
  }
  for (; i < T.length; i++) out.push(T[i].o);

  const joined = out.join(' ');
  const restToks = (VE.tokenize(joined) as Tok[]).filter((t) => t.n !== ',');
  const rest = restToks.every((t) => JUNK.has(t.n))
    ? ''
    : joined.replace(/\s+,/g, ',').replace(/,(\s*,)+/g, ',').replace(/^[\s,]+|[\s,]+$/g, '');
  return { ops: kept.map((h) => h.op), rest };
}

// ---------- follow-up commands ("skip", "pichla", "ruko") ----------
// Only when they are the whole sentence (give or take "ji", "please", "karo", "baad mein bataungi"),
// so "bas" or "baad" inside an answer never trigger them.
const P = (list: string[]) => list.map((s) => s.split(/\s+/).map(norm));
const FOLLOWUP: [FollowupOp, string[][]][] = [
  ['skip', P(['skip', 'chhod', 'chod', 'chor', 'chhodo', 'chodo', 'choro', 'baad mein', 'baad me', 'bad men', 'baad',
    'next', 'aage', 'aage badho', 'pata nahi', 'pata nahin', 'nahi pata', 'nahin pata', 'maloom nahi', 'malum nahi'])],
  ['back', P(['pichla', 'pichhla', 'pichle', 'pichli', 'peeche', 'piche', 'wapas jao', 'vapas jao', 'wapas chalo', 'back',
    'go back', 'previous', 'pichla sawal', 'pichle sawal'])],
  ['stop', P(['ruko', 'ruk', 'ruk jao', 'rukiye', 'band karo', 'band', 'bas', 'bas karo', 'stop', 'rehne do', 'rahne do',
    'rehne dijiye'])],
];
const POLITE = S(['ji', 'please', 'plz', 'abhi', 'isko', 'ise', 'isse', 'ye', 'yeh', 'wo', 'woh', 'to', 'ok', 'okay', 'acha', 'achha', 'sawal']);
const TAIL = new Set([...ENDING, ...S(['jao', 'jaiye', 'jaye', 'bataungi', 'bataunga', 'batati', 'batata', 'bata', 'batayenge',
  'dungi', 'dunga', 'hun', 'hu', 'hoon', 'hai', 'par', 'pe', 'wala', 'vala', 'wali', 'vali', 'sawal'])]);

export function parseFollowup(text: string): FollowupOp | null {
  let W = words(VE.tokenize(text) as Tok[]).map((t) => t.n);
  while (W.length && POLITE.has(W[0])) W = W.slice(1);
  while (W.length && POLITE.has(W[W.length - 1])) W = W.slice(0, -1);
  if (!W.length) return null;
  let best: { op: FollowupOp; len: number } | null = null;
  for (const [op, phrases] of FOLLOWUP) for (const ph of phrases) {
    if (ph.length > W.length || !ph.every((w, d) => W[d] === w)) continue;
    if (!W.slice(ph.length).every((w) => TAIL.has(w) || POLITE.has(w))) continue;
    if (!best || ph.length > best.len) best = { op, len: ph.length };
  }
  return best?.op ?? null;
}

/** Fields whose label or synonym is said in the text ("nahi, Hb 9" names hb). */
export function namedFields(form: FormSchema, text: string): Set<string> {
  const T = VE.tokenize(text) as Tok[];
  const names = new Map(form.fields.map((f) => [f.id, fieldNames(f)] as [string, string[][]]));
  const out = new Set<string>();
  for (let i = 0; i < T.length; i++) {
    if (T[i].n === ',') continue;
    const f = fieldAt(T, i, names, 'start');
    if (f) { out.add(f.field); i = f.end - 1; }
  }
  return out;
}
