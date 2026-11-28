// Applies voice commands (clear all, clear one field, undo) to the form. Pure TypeScript: no React, no DOM.
import type { FormField, FormSchema, FormValues, Op } from '../types';
import { cloneSnapshot, emptySnapshot, type History, type Snapshot } from './history';

export const MSG = {
  clearAll: 'Sab clear kar diya. Ab phir se boliye.',
  liveClear: 'Sab clear. Ab boliye…',
  undo: 'Pichla badlav wapas kar diya.',
  nothingToUndo: 'Wapas karne ke liye kuch nahi hai.',
  cleared: (name: string) => `${name} hata diya.`,
};

// "BP · Blood pressure (mmHg)" -> "BP", "Hb (g/dL)" -> "Hb"
export const labelOf = (f: FormField) => f.label.split(' · ')[0].replace(/\s*\([^)]*\)/g, '').trim();
export function shortLabel(form: FormSchema, id: string): string {
  const f = form.fields.find((x) => x.id === id);
  return f ? labelOf(f) : id;
}

/** Ops that change the form (the rest steer the follow-up conversation). */
export const isEditOp = (o: Op) => o.op === 'clear_all' || o.op === 'clear' || o.op === 'undo';

export const hasValues = (values: FormValues) =>
  Object.values(values).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)));

export interface ApplyResult {
  state: Snapshot;
  /** Short spoken confirmations, in order, without repeats. */
  messages: string[];
  /** The form was emptied by a clear-all (so the next fill is fresh, not a correction). */
  clearedAll: boolean;
  /** A snapshot for this sentence is already on the history stack. */
  saved: boolean;
}

/**
 * Apply ops in spoken order. One sentence saves at most one snapshot, so one "undo" undoes one sentence.
 * `alreadyCleared`: the form was cleared live while the user was still speaking (snapshot already saved).
 */
export function applyOps(state: Snapshot, ops: Op[], history: History, form: FormSchema, alreadyCleared = false): ApplyResult {
  let cur = cloneSnapshot(state);
  let saved = alreadyCleared, clearedAll = alreadyCleared;
  const messages: string[] = [];
  const say = (m: string) => { if (!messages.includes(m)) messages.push(m); };
  const save = () => { if (!saved) { history.push(cur); saved = true; } };

  for (const o of ops) {
    if (o.op === 'clear_all') {
      save();
      cur = emptySnapshot();
      clearedAll = true;
      say(MSG.clearAll);
    } else if (o.op === 'clear') {
      if (!form.fields.some((f) => f.id === o.field)) continue;
      save();
      delete cur.values[o.field];
      cur.status[o.field] = { status: 'missing' };
      say(MSG.cleared(shortLabel(form, o.field)));
    } else if (o.op === 'undo') {
      const prev = history.undo();
      if (!prev) { say(MSG.nothingToUndo); continue; }
      cur = prev;
      saved = false;            // a later change in this sentence saves the restored form
      clearedAll = false;
      say(MSG.undo);
    }
  }
  return { state: cur, messages, clearedAll, saved };
}

/** Should values from the rest of the sentence merge into the form (correction) or start a fresh form? */
export const mergeFill = (awaiting: boolean, ops: Op[], r: ApplyResult) => !r.clearedAll && (awaiting || ops.some(isEditOp));

/** What to say when the sentence held only commands and no values. */
export const commandReply = (r: ApplyResult) => r.messages.join(' ') || (r.clearedAll ? MSG.clearAll : '');

/** Confirmations to say before the read-back when the sentence also filled values. */
export const prefixForFill = (r: ApplyResult) => r.messages.filter((m) => m !== MSG.clearAll);
