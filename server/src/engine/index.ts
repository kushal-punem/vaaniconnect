// Typed wrapper around the built-in Hinglish engine (engine.js).
// Team B: split engine.js into normalize.ts, numbers.ts, dates.ts, matcher.ts and extract.ts over time.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const VE = require('./engine.js');

export type FieldStatus = 'ok' | 'unsure' | 'missing';
export interface FieldResult { value: unknown; status: FieldStatus; note?: string; label?: string; sys?: number; dia?: number | null }
export interface FormField { id: string; label: string; type: string; options?: string[]; syn?: string[]; min?: number; max?: number }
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
