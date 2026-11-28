import { describe, it, expect } from 'vitest';
import { createHistory, type Snapshot } from '../src/logic/history';

const snap = (name: string, signs: string[] = []): Snapshot => ({
  values: { name, signs },
  status: { name: { status: 'ok' } },
});

describe('history (undo stack)', () => {
  it('push then undo gives back the saved form', () => {
    const h = createHistory();
    h.push(snap('Sunita Devi'));
    expect(h.undo()).toEqual(snap('Sunita Devi'));
    expect(h.canUndo()).toBe(false);
  });

  it('several undos in a row go back one step each', () => {
    const h = createHistory();
    h.push(snap('A')); h.push(snap('B')); h.push(snap('C'));
    expect(h.undo()?.values.name).toBe('C');
    expect(h.undo()?.values.name).toBe('B');
    expect(h.undo()?.values.name).toBe('A');
    expect(h.undo()).toBeUndefined();
  });

  it('undo on an empty stack does nothing', () => {
    const h = createHistory();
    expect(h.undo()).toBeUndefined();
    expect(h.size()).toBe(0);
  });

  it('stores copies, so later edits do not change the saved form', () => {
    const h = createHistory();
    const s = snap('Rekha', ['fever']);
    h.push(s);
    (s.values.signs as string[]).push('headache');
    s.values.name = 'changed';
    s.status.name.status = 'unsure';
    expect(h.undo()).toEqual(snap('Rekha', ['fever']));
  });

  it('keeps only the last `limit` snapshots', () => {
    const h = createHistory(2);
    h.push(snap('A')); h.push(snap('B')); h.push(snap('C'));
    expect(h.size()).toBe(2);
    expect(h.undo()?.values.name).toBe('C');
    expect(h.undo()?.values.name).toBe('B');
    expect(h.undo()).toBeUndefined();
  });

  it('reset empties the stack', () => {
    const h = createHistory();
    h.push(snap('A'));
    h.reset();
    expect(h.canUndo()).toBe(false);
  });
});
