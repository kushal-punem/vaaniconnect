// Voice review: one sentence fills the whole form, then VaaniConnect names ALL the fields that are
// missing, unsure or invalid in one reply. The user corrects them in one sentence (one or many fields),
// the form updates, and it names what is still wrong. Pure TypeScript: no React, no DOM, no network.
// It never submits: when nothing is left it asks "Sahi hai?" and the user presses Submit.
import type { FormField, FormSchema, FormStatus, FormValues, Op } from '../types';
import { hasValues, isEditOp, labelOf } from './commands';
import { fmtDate } from '../readback';

export type Problem = 'missing' | 'unsure' | 'invalid';

/** Note on a value suggested from the person's last visit (not heard): it is asked as "… hoga", not "… suna". */
export const GUESS_NOTE = 'Pichli visit se andaza';
/** "suna" (heard) for what the user said, "hoga" (would be) for a suggestion from the last visit. */
const heardWord = (st?: { note?: string }) => (st?.note === GUESS_NOTE ? 'hoga' : 'suna');
/** Options to offer for an unsure value: the guess first, then the other close ones. */
const choicesOf = (v: unknown, st?: { alts?: string[] }) => (st?.alts?.length ? [String(v), ...st.alts.filter((a) => a !== v)] : []);
/** "Gaon Rampur ya Dhanpur?" */
const offer = (f: FormField, choices: string[]) => `${labelOf(f)} ${list(choices)}?`;

const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
const bpParts = (v: unknown) => {
  const [s = '', d = ''] = String(v ?? '').split('/');
  return [s.trim(), d.trim()];
};
const isNum = (s: string) => s !== '' && Number.isFinite(Number(s));

function valid(f: FormField, v: unknown): boolean {
  const s = String(v).trim();
  switch (f.type) {
    case 'dropdown': return !f.options || f.options.includes(s);
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
    case 'phone': return s.replace(/\D/g, '').length === 10;
    case 'number': {
      const n = Number(s);
      return Number.isFinite(n) && (f.min == null || n >= f.min) && (f.max == null || n <= f.max);
    }
    default: return true;
  }
}

/** What is wrong with a field, or null when it needs no question. */
export function problemOf(f: FormField, value: unknown, st?: { status: string }): Problem | null {
  if (f.type === 'checkboxes') {
    // [] after "koi nahi" (status ok) is an answer; [] that nobody talked about is not
    return isEmpty(value) && (!st || st.status === 'missing') ? 'missing' : null;
  }
  if (f.type === 'bp') {
    const [s, d] = bpParts(value);
    if (!s && !d) return f.required ? 'missing' : null;
    if (isNum(s) && !d) return 'unsure';                    // "BP 130": lower number not heard
    if (!isNum(s) || !isNum(d)) return 'invalid';
    return st?.status === 'unsure' ? 'unsure' : null;
  }
  if (isEmpty(value)) return f.required ? 'missing' : st?.status === 'unsure' ? 'invalid' : null;
  if (!valid(f, value)) return 'invalid';
  return st?.status === 'unsure' ? 'unsure' : null;
}

/**
 * Fields with a problem, in form order. Checkbox fields nobody mentioned (danger signs) come last.
 * Optional fields that are simply empty are fine.
 */
export function buildQueue(form: FormSchema, values: FormValues, status: FormStatus): string[] {
  const main: string[] = [], later: string[] = [];
  for (const f of form.fields) {
    const p = problemOf(f, values[f.id], status[f.id]);
    if (!p) continue;
    (f.type === 'checkboxes' && p === 'missing' && !f.required ? later : main).push(f.id);
  }
  return [...main, ...later];
}

// ---------- questions ----------
const list = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} ya ${items[items.length - 1]}`;

/** A value as it is spoken: "130 by 90", "5 Dec 2026", "Severe headache, Swelling". */
export function spoken(f: FormField, v: unknown): string {
  if (f.type === 'bp') { const [s, d] = bpParts(v); return d ? `${s} by ${d}` : s; }
  if (f.type === 'date') return fmtDate(String(v));
  if (Array.isArray(v)) {
    return v.length ? v.map((x) => f.optionLabels?.[(f.options || []).indexOf(x)] || x).join(', ') : 'koi nahi';
  }
  return String(v ?? '');
}

/** The question for a field with nothing (usable) in it. */
export function openQuestion(f: FormField): string {
  if (f.question) return f.question;
  const L = labelOf(f);
  switch (f.type) {
    case 'dropdown': {
      const o = f.options || [];
      return o.length && o.length <= 5 ? `${L} kaunsa hai? ${list(o)}?` : `${L} kya hai?`;
    }
    case 'checkboxes': return `${L}? ${list([...(f.optionLabels || f.options || []), 'koi nahi'])}?`;
    case 'number':
    case 'bp': return `${L} kitna hai?`;
    case 'date': return `${L} kab hai?`;
    case 'phone': return `${L} number boliye.`;
    default: return `${L} kya hai?`;
  }
}

/**
 * The Roman-Hindi question for a field. `mode`:
 *  - 'confirm' (default): when the field holds a value, check it ("Gaon Belha suna. Sahi hai?");
 *  - 'open': ask for the value ("Gaon kaunsa hai? Rampur, …?").
 */
export function questionFor(f: FormField, value: unknown, st?: { status: string; note?: string; alts?: string[] }, mode: 'open' | 'confirm' = 'confirm'): string {
  const L = labelOf(f);
  const p = problemOf(f, value, st);
  if (mode === 'confirm' && !isEmpty(value) && !(f.type === 'bp' && !bpParts(value)[0])) {
    if (f.type === 'bp' && !bpParts(value)[1]) return `${L} ${bpParts(value)[0]} suna. Neeche wala kitna hai?`;
    if (p === 'unsure' && choicesOf(value, st).length > 1) return offer(f, choicesOf(value, st));
    if (p === 'unsure') return `${L} ${spoken(f, value)} ${heardWord(st)}. Sahi hai?`;
    if (p === 'invalid') return `${L} ${spoken(f, value)} sahi nahi lagta. ${openQuestion(f)}`;
    if (!p) return `${L} ${spoken(f, value)} hai. Sahi hai?`;   // went back to a field that was fine
  }
  return openQuestion(f);
}

// ---------- the spoken problem list ----------
const and = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} aur ${items[items.length - 1]}`;
const bpPartial = (f: FormField, v: unknown) => f.type === 'bp' && isNum(bpParts(v)[0]) && !bpParts(v)[1];
/**
 * An unsure value read out as "<label> <value> suna": "haan" accepts it. Not when options are offered
 * ("Rampur ya Dhanpur?"): there "haan" does not say which.
 */
const isGuess = (f: FormField, v: unknown, st?: { status: string; alts?: string[] }) =>
  problemOf(f, v, st) === 'unsure' && !isEmpty(v) && !bpPartial(f, v) && choicesOf(v, st).length < 2;

/** Most fields said in one reply; the rest: "Baaki screen par dekhiye." */
export const SPOKEN_MAX = 2;

export interface ProblemList {
  /** "Gaon Belha suna, sahi hai? BP 130 suna, neeche wala number nahi mila. Garbh ke mahine aur Hb nahi mile." */
  say: string;
  /** Guesses that were read out: a "haan" accepts these. */
  guesses: string[];
}

/** One reply that names every problem field in `ids` (guesses first, then the rest in form order). */
export function problemSummary(form: FormSchema, values: FormValues, status: FormStatus, ids: string[]): ProblemList {
  const fields = ids.map((id) => fieldOf(form, id));
  const guesses = fields.filter((f) => isGuess(f, values[f.id], status[f.id]));
  const other = fields.filter((f) => !guesses.includes(f));
  const order = [...guesses, ...other];
  const said = new Set(order.slice(0, SPOKEN_MAX).map((f) => f.id));
  const pick = (xs: FormField[]) => xs.filter((f) => said.has(f.id));

  const parts: string[] = [];
  const g = pick(guesses);
  for (const word of ['suna', 'hoga']) {
    const gs = g.filter((f) => heardWord(status[f.id]) === word);
    if (gs.length) parts.push(`${and(gs.map((f) => `${labelOf(f)} ${spoken(f, values[f.id])}`))} ${word}, sahi hai?`);
  }
  const missing: FormField[] = [], tell: FormField[] = [];
  for (const f of pick(other)) {
    const v = values[f.id], p = problemOf(f, v, status[f.id]);
    if (bpPartial(f, v)) parts.push(`${labelOf(f)} ${bpParts(v)[0]} suna, neeche wala number nahi mila.`);
    else if (choicesOf(v, status[f.id]).length > 1) parts.push(offer(f, choicesOf(v, status[f.id])));
    else if (p === 'missing') (f.type === 'checkboxes' ? tell : missing).push(f);
    else if (isEmpty(v)) parts.push(`${labelOf(f)} samajh nahi aaya.`);
    else parts.push(`${labelOf(f)} ${spoken(f, v)} sahi nahi lagta.`);
  }
  if (missing.length) parts.push(`${and(missing.map(labelOf))} nahi ${missing.length > 1 ? 'mile' : 'mila'}.`);
  if (tell.length) parts.push(`${and(tell.map(labelOf))} bhi bataiye.`);
  if (order.length > SPOKEN_MAX) parts.push('Baaki screen par dekhiye.');
  return { say: parts.join(' '), guesses: g.map((f) => f.id) };
}

// ---------- state machine ----------
export type Kind = 'idle' | 'reviewing' | 'askClear' | 'paused' | 'done';

export interface FollowState {
  kind: Kind;
  /** Problem fields named in the last reply (highlighted on screen). */
  pending: string[];
  /** Unsure values read out in the last reply: "haan" accepts them. */
  guesses: string[];
  /** Only one problem is left: a short answer ("Rampur", "nabbe") is read as this field's value. */
  focus?: string;
  /** For `focus`: 'confirm' checks the value we have, 'open' asks for a value. */
  mode: 'open' | 'confirm';
  /** The last reply was the final "Sahi hai?" (nothing left to fix). */
  final: boolean;
  /** Sentences in a row that fixed nothing; 2 = "Baaki haath se bhar dijiye". */
  misses: number;
  /** Left for hand filling. */
  hand: string[];
  /** askClear: where to go back to if the user does not say "haan". */
  resume?: FollowState;
}

export const IDLE: FollowState = { kind: 'idle', pending: [], guesses: [], mode: 'open', final: false, misses: 0, hand: [] };

/** One sentence (or button press), after the app has applied its values to the form. */
export interface FollowEvent {
  form: FormSchema;
  /** The form after this sentence was applied. */
  values: FormValues;
  status: FormStatus;
  /** Commands from the server (confirm / reject / stop / ask_clear and Problem 1 edits). */
  ops: Op[];
  /** Field ids that got a value from this sentence. */
  got: string[];
  /** A new fill (first sentence, or after "sab clear karo"). */
  fresh: boolean;
  /** Said first: read-back of what was filled, confirmations like "BP hata diya." */
  prefix: string;
  /** Risk alert raised by this sentence ("Dhyan dein: High BP. …"). */
  risk?: string;
}

export interface Step {
  state: FollowState;
  /** What VaaniConnect says now. */
  say: string;
  /** Fields to highlight; the screen scrolls to the first one. */
  marks: string[];
  /** Start listening when `say` has been spoken. */
  listen: boolean;
  /** Status changes: guesses accepted with "haan", fields left for hand filling. */
  patch?: FormStatus;
  /** The user said "haan" to "Poora form clear karun?". */
  effect?: 'clear_all';
}

export const FMSG = {
  notUnderstood: 'Samajh nahi aaya.',
  byHand: 'Baaki haath se bhar dijiye.',
  handNote: 'Haath se bhariye',
  stopped: 'Theek hai, ruk gaye. Baaki haath se bhar sakte hain.',
  confirmed: 'Theek hai. Form bhar diya. Check karke Submit dabaayein.',
  whatToChange: 'Kya badalna hai? Boliye.',
  confirmHelp: 'Samajh nahi aaya. "Haan" boliye, ya jo badalna hai woh boliye.',
  askClear: 'Poora form clear karun?',
  clearedAll: 'Sab clear kar diya. Ab phir se boliye.',
  notCleared: 'Theek hai, clear nahi kiya.',
  noVoice: 'Awaaz saaf nahi aayi ya kuch samajh nahi aaya. Phone paas rakh kar phir se boliye.',
  finished: 'Sab bhar gaya.',
  sahi: 'Sahi hai?',
};

/** Fields of `ids` with no problem: the read-back says only these (the problems are named after it). */
export const settled = (form: FormSchema, values: FormValues, status: FormStatus, ids: string[]) =>
  ids.filter((id) => { const f = form.fields.find((x) => x.id === id); return f && !problemOf(f, values[id], status[id]); });

/** A conversation is going on: the next sentence is a correction, not a new form. */
export const isActive = (s: FollowState) => s.kind === 'reviewing' || s.kind === 'askClear' || s.kind === 'paused';
/** Follow-up words ("ruko", a plain "haan" / "nahi") are understood. */
export const inFollowup = (s: FollowState) => s.kind === 'reviewing' || s.kind === 'askClear';
/** The field a short answer belongs to, if only one problem is left. */
export const focusOf = (s: FollowState) => (s.kind === 'reviewing' ? s.focus : undefined);

const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ');
function fieldOf(form: FormSchema, id: string) { return form.fields.find((f) => f.id === id)!; }
const lead = (ev: FollowEvent, first = '') => join(first, ev.prefix, ev.risk);

/** Name what is still wrong (or ask "Sahi hai?" when nothing is), and listen for the correction. */
function review(s: FollowState, ev: FollowEvent, lead: string, patch?: FormStatus): Step {
  const status = patch ? { ...ev.status, ...patch } : ev.status;
  const bad = (id: string) => problemOf(fieldOf(ev.form, id), ev.values[id], status[id]) != null;
  const hand = s.hand.filter((id) => !ev.got.includes(id) && bad(id));
  const pend = buildQueue(ev.form, ev.values, status).filter((id) => !hand.includes(id));
  const base: FollowState = { ...s, kind: 'reviewing', hand, resume: undefined };

  if (!pend.length) {
    const names = hand.map((id) => labelOf(fieldOf(ev.form, id)));
    const say = join(lead, s.kind === 'reviewing' && !s.final ? FMSG.finished : '', names.length ? `${and(names)} haath se bhariye.` : '', FMSG.sahi);
    return { state: { ...base, pending: [], guesses: [], focus: undefined, mode: 'open', final: true }, say, marks: hand, listen: true, patch };
  }
  if (pend.length === 1) {
    // one problem left: ask its own question ("Gaon kaunsa hai? Rampur, …?"); a short answer fills it
    const id = pend[0], f = fieldOf(ev.form, id), v = ev.values[id], st = status[id];
    const keepOpen = s.focus === id && s.mode === 'open' && !ev.got.includes(id);
    const mode = keepOpen || problemOf(f, v, st) === 'missing' || isEmpty(v) ? 'open' : 'confirm';
    const state: FollowState = { ...base, pending: [id], guesses: mode === 'confirm' && isGuess(f, v, st) ? [id] : [], focus: id, mode, final: false };
    return { state, say: join(lead, questionFor(f, v, st, mode)), marks: [id], listen: true, patch };
  }
  const list = problemSummary(ev.form, ev.values, status, pend);
  return {
    state: { ...base, pending: pend, guesses: list.guesses, focus: undefined, mode: 'open', final: false },
    say: join(lead, list.say), marks: pend, listen: true, patch,
  };
}

/** A sentence that fixed nothing. The second one in a row leaves the rest for hand filling. */
function miss(s: FollowState, ev: FollowEvent, first: string): Step {
  if (s.final) return { state: s, say: join(ev.prefix, FMSG.confirmHelp), marks: s.hand, listen: true };
  const misses = s.misses + 1;
  if (misses < 2) return review({ ...s, misses }, ev, lead(ev, first));
  const rest = buildQueue(ev.form, ev.values, ev.status);
  const patch: FormStatus = Object.fromEntries(rest.map((id) => [id, { status: 'unsure' as const, note: FMSG.handNote }]));
  const hand = [...new Set([...s.hand, ...rest])];
  return {
    state: { ...s, kind: 'paused', hand, misses: 0, pending: [], guesses: [], focus: undefined, final: false },
    say: join(lead(ev, first), FMSG.byHand), marks: hand, listen: false, patch,
  };
}

function onReviewing(s: FollowState, ev: FollowEvent, has: (op: Op['op']) => boolean): Step {
  const changed = ev.got.length > 0 || ev.ops.some(isEditOp);
  if (has('confirm')) {
    if (s.final && !changed) return { state: { ...s, kind: 'done', final: false }, say: FMSG.confirmed, marks: [], listen: false };
    // "haan" accepts the guesses that were read out (unless this sentence gave them a new value)
    const ok = s.guesses.filter((id) => !ev.got.includes(id) && isGuess(fieldOf(ev.form, id), ev.values[id], ev.status[id]));
    const patch: FormStatus = Object.fromEntries(ok.map((id) => [id, { status: 'ok' as const }]));
    if (ok.length || changed) return review({ ...s, misses: 0 }, ev, lead(ev), ok.length ? patch : undefined);
    return miss(s, ev, '');                          // "haan" with nothing to accept: say what is still left
  }
  if (has('reject') && !changed) {
    if (s.focus && s.mode === 'confirm') return review({ ...s, mode: 'open' }, ev, lead(ev));   // "Gaon Belha suna?" "nahi" -> read the options
    return { state: s, say: join(ev.prefix, FMSG.whatToChange), marks: s.pending, listen: true };
  }
  if (changed) return review({ ...s, misses: 0 }, ev, lead(ev));
  return miss(s, ev, FMSG.notUnderstood);
}

/** The next step of the conversation. Pure: returns what to say, show and change, does nothing itself. */
export function next(s: FollowState, ev: FollowEvent): Step {
  const has = (op: Op['op']) => ev.ops.some((o) => o.op === op);
  const changed = ev.got.length > 0 || ev.ops.some(isEditOp);
  const idle = (say: string): Step => ({ state: s, say, marks: [], listen: false });

  if (has('ask_clear')) {
    return { state: { ...s, kind: 'askClear', resume: s.kind === 'askClear' ? s.resume : s }, say: join(ev.prefix, FMSG.askClear), marks: [], listen: true };
  }
  if (s.kind === 'askClear') {
    if (has('confirm')) return { state: { ...IDLE }, say: FMSG.clearedAll, marks: [], listen: true, effect: 'clear_all' };
    const back = s.resume ?? IDLE;
    if (ev.fresh || changed) return next(back, ev);   // said something else: carry on with it
    if (back.kind === 'reviewing') return review(back, ev, join(ev.prefix, FMSG.notCleared));
    return { state: back, say: join(ev.prefix, FMSG.notCleared), marks: [], listen: false };
  }
  if (ev.fresh) return review({ ...IDLE }, ev, lead(ev));
  if (has('clear_all')) return { state: { ...IDLE }, say: ev.prefix || FMSG.clearedAll, marks: [], listen: true };
  if (has('stop') || has('skip')) {
    return { state: { ...s, kind: 'paused', focus: undefined, final: false }, say: FMSG.stopped, marks: s.pending, listen: false };
  }

  switch (s.kind) {
    case 'reviewing': return onReviewing(s, ev, has);
    case 'paused':
      if (changed) return review({ ...s, misses: 0 }, ev, lead(ev));   // a correction: say what is still left
      if (has('confirm')) return { state: { ...s, kind: 'done' }, say: FMSG.confirmed, marks: [], listen: false };
      return idle(ev.prefix || FMSG.noVoice);
    default:                                            // idle / done
      // a fill merged into the form, or "undo" / "BP hata do" with values left: review the form again
      if (ev.got.length || (ev.ops.some(isEditOp) && hasValues(ev.values))) return review({ ...IDLE, hand: s.hand }, ev, lead(ev));
      return idle(ev.prefix || FMSG.noVoice);
  }
}
