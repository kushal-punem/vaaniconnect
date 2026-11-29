// What VaaniConnect says after a sentence fills the form. Confirms by risk, not by habit:
//  - a new fill reads back only what matters (fields marked to be spoken: name, village, the clinical
//    numbers) and counts the rest: "Theek hai, Sunita ji, Rampur. 7 mahine, Hb 10. Baaki bhi bhar diya."
//  - a correction says every value it changed: "BP 140 by 90 kar diya."
//  - values that raised a risk are left out here: the risk alert says them ("BP 150 by 100 high hai").
// Unsure and missing fields are not said here either: the follow-up names them after this.
// Pure TypeScript: no React, no DOM.
import type { FormField, FormSchema, FormValues } from '../types';
import { labelOf } from './commands';
import { spoken } from './followup';

const filled = (v: unknown) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const and = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} aur ${xs[xs.length - 1]}`);

/** Is this field's value read back after a fill? Required fields are, unless the form says otherwise. */
export const isSpoken = (f: FormField) => (f.speak ?? (f.required ? 'value' : 'silent')) === 'value';

/** The value in spoken words: "130 by 90", "dusra", "tez sar dard aur sujan". */
export function valueWords(f: FormField, v: unknown): string {
  if (Array.isArray(v)) return and(v.map((x) => f.say?.[x] ?? f.optionLabels?.[(f.options || []).indexOf(x)] ?? x));
  if (f.say && typeof v === 'string' && f.say[v]) return f.say[v];
  return spoken(f, v);
}

/**
 * The field and its value as said. `ack` uses the form's phrase ("Sunita ji", "7 mahine").
 * `change` names the field too when the phrase alone would not ("Mahila ka naam Rekha Kumari", "Gaon Rampur").
 */
export function sayField(f: FormField, v: unknown, mode: 'ack' | 'change' = 'ack'): string {
  const words = valueWords(f, v);
  const p = f.phrase;
  const bare = !p || p === '{}' || p.includes('{first}');
  if (p && (mode === 'ack' || !bare)) return p.replace('{first}', words.split(/\s+/)[0]).replace('{}', words);
  return `${labelOf(f)} ${words}`;
}

export interface AckOptions {
  /** A new form (first sentence, or after "sab clear karo"), not a correction. */
  fresh: boolean;
  /** Fields not to say here (their value is in the risk alert). */
  skip?: string[];
}

/** The short read-back for the fields in `ids` (fields with no problem that this sentence filled). */
export function acknowledge(form: FormSchema, values: FormValues, ids: string[], opts: AckOptions): string {
  const skip = opts.skip ?? [];
  const fields = form.fields.filter((f) => ids.includes(f.id) && !skip.includes(f.id) && filled(values[f.id]));
  if (!opts.fresh) {
    const parts = fields.map((f) => sayField(f, values[f.id], 'change'));
    return parts.length ? `${cap(parts.join(', '))} kar diya.` : '';
  }
  const loud = fields.filter(isSpoken).map((f) => sayField(f, values[f.id]));
  const quiet = fields.length - loud.length;
  if (!loud.length) return quiet ? 'Theek hai, bhar diya.' : '';
  const out = [`Theek hai, ${loud.slice(0, 2).join(', ')}.`];
  if (loud.length > 2) out.push(`${cap(loud.slice(2).join(', '))}.`);
  if (quiet) out.push('Baaki bhi bhar diya.');
  return out.join(' ');
}
