// Turning the engine's results into the form, without any animation. Pure TypeScript: no React, no DOM.
// The app works out the final form first (so it can start speaking at once) and only then shows it
// filling field by field.
import type { FieldResult, FormSchema, FormStatus, FormValues } from '../types';
import { toInput } from '../readback';
import type { Snapshot } from './history';

/**
 * The form after a sentence. `fresh`: a new form (every field not heard becomes missing);
 * otherwise a correction merged into `base`.
 */
export function mergeResults(form: FormSchema, base: Snapshot, results: Record<string, FieldResult>, fresh: boolean): Snapshot {
  const values: FormValues = fresh ? {} : { ...base.values };
  const status: FormStatus = fresh ? {} : { ...base.status };
  for (const f of form.fields) {
    const r = results[f.id];
    if (!r) { if (fresh) status[f.id] = { status: 'missing' }; continue; }
    values[f.id] = toInput(form, f.id, r);
    status[f.id] = r.alts?.length && r.status === 'unsure' ? { status: r.status, note: r.note, alts: r.alts } : { status: r.status, note: r.note };
  }
  return { values, status };
}

/** Fields whose value differs between two forms, in form order: the order they light up in. */
export function changedFields(form: FormSchema, from: Snapshot, to: Snapshot): string[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
  return form.fields.map((f) => f.id).filter((id) => !same(from.values[id], to.values[id]));
}

/**
 * The form part way through the reveal: the first `n` changed fields show their new value,
 * the rest still show the old one. Fields that did not change show their final status at once.
 */
export function revealStep(order: string[], from: Snapshot, to: Snapshot, n: number): Snapshot {
  const values: FormValues = { ...from.values };
  const status: FormStatus = { ...to.status };
  order.forEach((id, i) => {
    const src = i < n ? to : from;
    if (src.values[id] === undefined) delete values[id]; else values[id] = src.values[id];
    if (src.status[id] === undefined) delete status[id]; else status[id] = src.status[id];
  });
  return { values, status };
}

/** What the form would show for these results: for the live preview while the user is still speaking. */
export function previewValues(form: FormSchema, results: Record<string, FieldResult>): FormValues {
  const out: FormValues = {};
  for (const f of form.fields) if (results[f.id]) out[f.id] = toInput(form, f.id, results[f.id]);
  return out;
}
