import {
  extractANC,
  extractGeneric,
  isYes,
  riskANC,
  type FieldResult,
  type FieldStatus,
  type FormField,
  type FormSchema,
} from './extract';

export type { FieldResult, FieldStatus, FormField, FormSchema };
export { ANC, extractANC, extractGeneric, isYes, riskANC } from './extract';
export { fmtDate, fromIso } from './dates';
export { norm, tokenize } from './normalize';
export { numberAt } from './numbers';
export {
  detectDateMask,
  formatDateForMask,
  inferSchema,
  type DateMask,
  type InferredField,
  type InferredScreen,
  type RawOption,
  type RawScreenField,
  type SkippedTarget,
  type TargetBinding,
} from './infer';
export {
  planFill,
  type FillAction,
  type FillActionType,
  type FillPlan,
  type MissingTarget,
} from './plan';

export function extract(form: FormSchema, text: string, today = new Date()): Record<string, FieldResult> {
  if (form.engine === 'anc') {
    return extractANC(text, today, form);
  }
  const byIndex = extractGeneric(text, form.fields, today);
  const out: Record<string, FieldResult> = {};
  for (const [i, r] of Object.entries(byIndex)) out[form.fields[Number(i)].id] = r;
  return out;
}

export function risks(form: FormSchema, values: Record<string, FieldResult>): string[] {
  return form.engine === 'anc' ? riskANC(values) : [];
}
