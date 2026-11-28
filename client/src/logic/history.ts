// Undo stack of form snapshots. Pure TypeScript: no React, no DOM.
import type { FormStatus, FormValues } from '../types';

export interface Snapshot { values: FormValues; status: FormStatus }

export const emptySnapshot = (): Snapshot => ({ values: {}, status: {} });

export function cloneSnapshot(s: Snapshot): Snapshot {
  const values: FormValues = {};
  for (const [k, v] of Object.entries(s.values)) values[k] = Array.isArray(v) ? [...v] : v;
  const status: FormStatus = {};
  for (const [k, v] of Object.entries(s.status)) status[k] = { ...v };
  return { values, status };
}

export interface History {
  /** Save the form as it is now, before a change. */
  push(s: Snapshot): void;
  /** The form before the last change, or undefined when there is nothing to undo. */
  undo(): Snapshot | undefined;
  canUndo(): boolean;
  size(): number;
  reset(): void;
}

export function createHistory(limit = 20): History {
  let stack: Snapshot[] = [];
  return {
    push(s) {
      stack.push(cloneSnapshot(s));
      if (stack.length > limit) stack = stack.slice(stack.length - limit);
    },
    undo() {
      const s = stack.pop();
      return s && cloneSnapshot(s);
    },
    canUndo: () => stack.length > 0,
    size: () => stack.length,
    reset() { stack = []; },
  };
}
