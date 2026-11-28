import { describe, it, expect } from 'vitest';
import { applyOps, commandReply, hasValues, mergeFill, MSG, prefixForFill, shortLabel } from '../src/logic/commands';
import { createHistory, type Snapshot } from '../src/logic/history';
import type { FormSchema } from '../src/types';

const FORM: FormSchema = {
  id: 'anc-visit', title: 'ANC', engine: 'anc',
  fields: [
    { id: 'name', label: 'Mahila ka naam · Woman\'s name', type: 'text' },
    { id: 'village', label: 'Gaon · Village', type: 'dropdown', options: ['Rampur', 'Ramnagar'] },
    { id: 'bp', label: 'BP · Blood pressure (mmHg)', type: 'bp' },
    { id: 'hb', label: 'Hb (g/dL)', type: 'number' },
  ],
};
const filled = (): Snapshot => ({
  values: { name: 'Sunita Devi', village: 'Rampur', bp: '130/90' },
  status: { name: { status: 'ok' }, village: { status: 'ok' }, bp: { status: 'ok' }, hb: { status: 'missing' } },
});

describe('applyOps', () => {
  it('clear_all empties the form, saves one snapshot and says so', () => {
    const h = createHistory();
    const r = applyOps(filled(), [{ op: 'clear_all' }], h, FORM);
    expect(r.state).toEqual({ values: {}, status: {} });
    expect(r.clearedAll).toBe(true);
    expect(r.saved).toBe(true);
    expect(r.messages).toEqual([MSG.clearAll]);
    expect(h.size()).toBe(1);
    expect(h.undo()).toEqual(filled());
  });

  it('clear one field removes only that field and marks it missing', () => {
    const h = createHistory();
    const r = applyOps(filled(), [{ op: 'clear', field: 'bp' }], h, FORM);
    expect(r.state.values).toEqual({ name: 'Sunita Devi', village: 'Rampur' });
    expect(r.state.status.bp).toEqual({ status: 'missing' });
    expect(r.messages).toEqual(['BP hata diya.']);
    expect(r.clearedAll).toBe(false);
  });

  it('several changes in one sentence save only one snapshot', () => {
    const h = createHistory();
    applyOps(filled(), [{ op: 'clear', field: 'bp' }, { op: 'clear', field: 'village' }], h, FORM);
    expect(h.size()).toBe(1);
  });

  it('undo restores the form before the last change', () => {
    const h = createHistory();
    const afterClear = applyOps(filled(), [{ op: 'clear', field: 'bp' }], h, FORM).state;
    const r = applyOps(afterClear, [{ op: 'undo' }], h, FORM);
    expect(r.state).toEqual(filled());
    expect(r.messages).toEqual([MSG.undo]);
    expect(r.saved).toBe(false);
  });

  it('undo twice goes back two steps', () => {
    const h = createHistory();
    const s1 = applyOps(filled(), [{ op: 'clear', field: 'bp' }], h, FORM).state;
    const s2 = applyOps(s1, [{ op: 'clear_all' }], h, FORM).state;
    const u1 = applyOps(s2, [{ op: 'undo' }], h, FORM).state;
    expect(u1).toEqual(s1);
    const u2 = applyOps(u1, [{ op: 'undo' }], h, FORM).state;
    expect(u2).toEqual(filled());
  });

  it('undo with nothing to undo keeps the form and says so', () => {
    const h = createHistory();
    const r = applyOps(filled(), [{ op: 'undo' }], h, FORM);
    expect(r.state).toEqual(filled());
    expect(r.messages).toEqual([MSG.nothingToUndo]);
  });

  it('a change after an undo in the same sentence saves the restored form', () => {
    const h = createHistory();
    const s1 = applyOps(filled(), [{ op: 'clear', field: 'bp' }], h, FORM).state;
    const r = applyOps(s1, [{ op: 'undo' }, { op: 'clear', field: 'village' }], h, FORM);
    expect(r.state.values).toEqual({ name: 'Sunita Devi', bp: '130/90' });
    expect(h.undo()).toEqual(filled());
  });

  it('repeated messages are said once', () => {
    const h = createHistory();
    h.push(filled()); h.push(filled());
    expect(applyOps(filled(), [{ op: 'undo' }, { op: 'undo' }], h, FORM).messages).toEqual([MSG.undo]);
  });

  it('ignores a field the form does not have', () => {
    const h = createHistory();
    const r = applyOps(filled(), [{ op: 'clear', field: 'nope' }], h, FORM);
    expect(r.state).toEqual(filled());
    expect(h.size()).toBe(0);
  });

  it('alreadyCleared (live clear) does not save a second snapshot', () => {
    const h = createHistory();
    h.push(filled());                                  // saved when the form was cleared live
    const r = applyOps({ values: {}, status: {} }, [{ op: 'clear_all' }], h, FORM, true);
    expect(h.size()).toBe(1);
    expect(r.clearedAll).toBe(true);
    expect(r.saved).toBe(true);
  });

  it('does not change the state it was given', () => {
    const s = filled();
    applyOps(s, [{ op: 'clear', field: 'bp' }], createHistory(), FORM);
    expect(s).toEqual(filled());
  });
});

describe('helpers', () => {
  it('shortLabel takes the first part of the label without units', () => {
    expect(shortLabel(FORM, 'bp')).toBe('BP');
    expect(shortLabel(FORM, 'hb')).toBe('Hb');
    expect(shortLabel(FORM, 'village')).toBe('Gaon');
    expect(shortLabel(FORM, 'name')).toBe('Mahila ka naam');
  });

  it('hasValues ignores empty strings and empty lists', () => {
    expect(hasValues({})).toBe(false);
    expect(hasValues({ name: '', signs: [] })).toBe(false);
    expect(hasValues({ signs: ['fever'] })).toBe(true);
  });

  it('after clear_all the rest of the sentence is a fresh fill, not a correction', () => {
    const h = createHistory();
    const r = applyOps(filled(), [{ op: 'clear_all' }], h, FORM);
    expect(mergeFill(true, [{ op: 'clear_all' }], r)).toBe(false);
    expect(prefixForFill(r)).toEqual([]);              // the read-back follows, no "phir se boliye"
    expect(commandReply(r)).toBe(MSG.clearAll);
  });

  it('after clearing one field the rest of the sentence merges into the form', () => {
    const h = createHistory();
    const ops = [{ op: 'clear', field: 'bp' }] as const;
    const r = applyOps(filled(), [...ops], h, FORM);
    expect(mergeFill(false, [...ops], r)).toBe(true);
    expect(prefixForFill(r)).toEqual(['BP hata diya.']);
  });

  it('with no commands, the old rule applies: merge only while awaiting a correction', () => {
    const r = applyOps(filled(), [], createHistory(), FORM);
    expect(mergeFill(true, [], r)).toBe(true);
    expect(mergeFill(false, [], r)).toBe(false);
  });
});
