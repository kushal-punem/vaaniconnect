// Typed wrapper around the built-in Hinglish engine (engine.js).
// Team B: split engine.js into normalize.ts, numbers.ts, dates.ts, matcher.ts and extract.ts over time.
import { parseCommands, type Op } from './commands';
import { extractFocused, leadingYes, plainAnswer } from './focus';
import { namedFields, parseFollowup } from './commands';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const VE = require('./engine.js');

export type { Op } from './commands';
export { parseCommands };

export type FieldStatus = 'ok' | 'unsure' | 'missing';
export interface FieldResult {
  value: unknown; status: FieldStatus; note?: string; label?: string; sys?: number; dia?: number | null;
  /** Unsure option fields: other options nearly as close to what was heard. */
  alts?: string[];
}
export interface FormField {
  id: string; label: string; type: string; options?: string[]; optionLabels?: string[]; syn?: string[];
  min?: number; max?: number; required?: boolean; question?: string;
}
export interface FormSchema { id: string; title: string; subtitle?: string; engine?: 'anc' | 'generic'; fields: FormField[] }

export function extract(form: FormSchema, text: string): Record<string, FieldResult> {
  if (form.engine === 'anc') {
    return VE.extractANC(text) as Record<string, FieldResult>;
  }
  const byIndex = VE.extractGeneric(text, form.fields) as Record<number, FieldResult>;
  const out: Record<string, FieldResult> = {};
  for (const [i, r] of Object.entries(byIndex)) out[form.fields[Number(i)].id] = r;
  return out;
}

export function risks(form: FormSchema, values: Record<string, FieldResult>): string[] {
  return form.engine === 'anc' ? (VE.riskANC(values) as string[]) : [];
}

export const isYes = (text: string): boolean => VE.isYes(text);

export interface ExtractResponse {
  confirm: boolean;
  values: Record<string, FieldResult>;
  risks: string[];
  engine?: string;
  ops: Op[];
  rest: string;
}

// Commands first ("sab clear karo", "BP hata do", "undo"), then extract only from what is left.
// The response keeps the old fields (confirm, values, risks, engine) and adds `ops` and `rest`.
export interface ExtractOptions {
  /** Only this field still has a problem, so a short answer is read as its value. */
  focusField?: string;
  /** What that field holds now, e.g. "130/" when only the upper BP was heard. */
  focusValue?: string;
  /** VaaniConnect just named the problems: "ruko", a plain "haan" / "nahi", and "haan, <correction>" are understood. */
  followup?: boolean;
  /**
   * Fields that are fine already: a correction changes them only when it names them ("naam Sunita").
   * Stops leftover words ("sar dard", "kuch bhi") from replacing the name.
   */
  locked?: string[];
}

export function extractWithCommands(form: FormSchema, text: string, opts: ExtractOptions = {}): ExtractResponse {
  const { ops, rest } = parseCommands(form, text);
  const focus = opts.focusField ? form.fields.find((f) => f.id === opts.focusField) : undefined;
  const clearedAll = ops.some((o) => o.op === 'clear_all');
  const reply = (values: Record<string, FieldResult>, all: Op[]): ExtractResponse =>
    ({ confirm: all.some((o) => o.op === 'confirm'), values, risks: risks(form, values), engine: 'builtin', ops: all, rest });
  const unlocked = (body: string): Record<string, FieldResult> => {
    const all = body.trim() ? extract(form, body) : {};
    if (!opts.locked?.length) return all;
    const named = namedFields(form, body);
    return Object.fromEntries(Object.entries(all).filter(([id]) => !opts.locked!.includes(id) || named.has(id)));
  };

  if (focus && !clearedAll) {
    const f = rest.trim() ? extractFocused(form, focus, rest, opts.focusValue, extract) : { values: {}, ops: [] };
    return reply(f.values, [...ops, ...f.ops]);
  }
  if (opts.followup && !ops.length && rest.trim()) {
    const fu = parseFollowup(rest);
    if (fu) return reply({}, [{ op: fu }]);
    const plain = plainAnswer(rest);
    if (plain) return reply({}, [{ op: plain === 'yes' ? 'confirm' : 'reject' }]);
  }
  if (opts.followup && !clearedAll) {
    // "haan, BP 130 by 90, Hb 9": accept the guesses that were read out AND fill the rest
    const y = leadingYes(rest);
    if (y.yes && y.body.trim()) return reply(unlocked(y.body), [...ops, { op: 'confirm' }]);
  }
  if (!ops.length && isYes(text)) return { confirm: true, values: {}, risks: [], ops, rest };
  const values = clearedAll ? (rest.trim() ? extract(form, rest) : {}) : unlocked(rest);
  return { confirm: false, values, risks: risks(form, values), engine: 'builtin', ops, rest };
}
