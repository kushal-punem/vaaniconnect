// Remembering people: when a sentence names someone submitted before on the same form, VaaniConnect uses
// their last visit. It fills what does not change (village), suggests what moves on with time (months
// pregnant: last value + months since, asked as a guess), and says when a reading got worse
// ("BP pichli baar 130 by 80 tha, ab badha hai."). The form's JSON says which fields do what.
// Nothing is filled without being shown and said; the user can change any of it.
// Pure TypeScript: no React, no DOM.
import type { FormField, FormSchema, FormValues } from '../types';
import type { Snapshot } from './history';
import { translit } from './echo';
import { labelOf } from './commands';
import { GUESS_NOTE } from './followup';
import { isSpoken, sayField, valueWords } from './reply';
import { fmtDate } from '../readback';

/** Note on a value taken unchanged from the last visit. */
export const CARRY_NOTE = 'Pichli visit se';

/** One earlier submission (the register entry). */
export interface PastEntry { formId: string; time: string; name: string; values?: FormValues }

const filled = (v: unknown) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0);
const and = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} aur ${xs[xs.length - 1]}`);

/**
 * A name as spelling, the same in Roman and Devanagari: "Sunita Devi" = "सुनीता देवी" = "sunitaa devii".
 * Vowel length and doubled letters are ignored, the vowels themselves are not ("Sunita" ≠ "Santa").
 */
export function nameKey(name: string): string {
  return String(name ?? '').split(/[\s,.]+/).filter(Boolean)
    .map((w) => translit(w).toLowerCase().replace(/[^a-z]/g, '').replace(/ee/g, 'i').replace(/oo/g, 'u')
      .replace(/w/g, 'v').replace(/z/g, 'j').replace(/ph/g, 'f').replace(/(.)\1+/g, '$1'))
    .filter(Boolean).join(' ');
}

/** The latest entry for this person on this form that holds the whole form. */
export function lastVisit<T extends PastEntry>(entries: readonly T[], formId: string, name: string): (T & { values: FormValues }) | undefined {
  const key = nameKey(name);
  if (!key) return undefined;
  let best: T | undefined;
  for (const e of entries) {
    if (e.formId === formId && e.values && nameKey(e.name) === key && (!best || e.time > best.time)) best = e;
  }
  return best as (T & { values: FormValues }) | undefined;
}

const nums = (v: unknown) => String(v ?? '').split('/').map((x) => (x.trim() === '' ? NaN : Number(x)));

/** Did the reading change for the worse by at least the form's step? */
export function gotWorse(f: FormField, before: unknown, now: unknown): boolean {
  if (!f.trend || !filled(before) || !filled(now)) return false;
  const step = f.trendStep ?? 1;
  const sign = f.trend === 'up' ? 1 : -1;
  const a = nums(before), b = nums(now);
  return a.some((x, i) => Number.isFinite(x) && Number.isFinite(b[i]) && sign * (b[i] - x) >= step);
}

export interface Recall {
  /** The form with the remembered values added. */
  state: Snapshot;
  /** Fields taken unchanged from the last visit. */
  carried: string[];
  /** Fields suggested from the last visit (unsure, the follow-up asks about them). */
  guessed: string[];
  /** "Pichli visit 3 Nov 2026 ko thi. Gaon Rampur wahi rakha. BP pichli baar 130 by 80 tha, ab badha hai." */
  say: string;
}

/**
 * Use the last visit. Only fields with nothing in them are filled; `heard` (fields this sentence gave)
 * are compared with last time.
 */
export function recall(form: FormSchema, now: Snapshot, prev: PastEntry & { values: FormValues }, heard: string[], today = new Date()): Recall {
  const values: FormValues = { ...now.values };
  const status = { ...now.status };
  const carried: string[] = [], guessed: string[] = [], trends: string[] = [];
  const days = (today.getTime() - Date.parse(prev.time)) / 864e5;
  const months = Math.max(0, Math.round(days / 30.4));

  for (const f of form.fields) {
    const old = prev.values[f.id];
    if (!filled(old)) continue;
    if (!filled(values[f.id]) && f.recall === 'carry') {
      values[f.id] = old;
      status[f.id] = { status: 'ok', note: CARRY_NOTE };
      carried.push(f.id);
    } else if (!filled(values[f.id]) && f.recall === 'add-months') {
      const n = Number(old) + months;
      if (Number.isFinite(n) && (f.max == null || n <= f.max)) {
        values[f.id] = String(n);
        status[f.id] = { status: 'unsure', note: GUESS_NOTE };
        guessed.push(f.id);
      }
    } else if (heard.includes(f.id) && gotWorse(f, old, values[f.id])) {
      trends.push(`${labelOf(f)} pichli baar ${valueWords(f, old)} tha, ab ${f.trend === 'up' ? 'badha' : 'ghata'} hai.`);
    }
  }

  const field = (id: string) => form.fields.find((x) => x.id === id)!;
  const when = days < 1 ? 'Inki entry aaj pehle bhi hui thi.' : `Pichli visit ${fmtDate(prev.time.slice(0, 10))} ko thi.`;
  // a long number (mobile) is not read out: just its name
  const kept = carried.map((id) => (isSpoken(field(id)) ? sayField(field(id), values[id], 'change') : labelOf(field(id))));
  const say = [when, kept.length ? `${and(kept)} wahi rakha.` : '', ...trends].filter(Boolean).join(' ');
  return { state: { values, status }, carried, guessed, say };
}
