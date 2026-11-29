import { describe, it, expect } from 'vitest';
import { changedFields, mergeResults, previewValues, revealStep } from '../src/logic/fill';
import type { FieldResult, FormSchema } from '../src/types';
import anc from '../../server/forms/anc-visit.json';

const ANC = anc as FormSchema;
const ok = (value: unknown, extra: Partial<FieldResult> = {}): FieldResult => ({ value, status: 'ok', ...extra });
const RESULTS: Record<string, FieldResult> = {
  name: ok('Sunita Devi'), village: ok('Rampur'), bp: ok('130/90', { sys: 130, dia: 90 }), signs: ok([]),
};

describe('mergeResults: the final form, worked out before anything is shown', () => {
  it('a fresh fill marks every field not heard as missing', () => {
    const s = mergeResults(ANC, { values: { hb: '9' }, status: { hb: { status: 'ok' } } }, RESULTS, true);
    expect(s.values).toEqual({ name: 'Sunita Devi', village: 'Rampur', bp: '130/90', signs: [] });
    expect(s.status.hb).toEqual({ status: 'missing' });
    expect(s.status.name).toEqual({ status: 'ok', note: undefined });
  });

  it('a correction keeps the rest of the form', () => {
    const base = mergeResults(ANC, { values: {}, status: {} }, RESULTS, true);
    const s = mergeResults(ANC, base, { bp: ok('140/90', { sys: 140, dia: 90 }) }, false);
    expect(s.values.bp).toBe('140/90');
    expect(s.values.name).toBe('Sunita Devi');
  });
});

describe('reveal: fields light up one by one, in form order', () => {
  const from = { values: { name: 'Old', hb: '9' }, status: { name: { status: 'ok' as const }, hb: { status: 'ok' as const } } };
  const to = mergeResults(ANC, from, RESULTS, true);

  it('lists the fields that change (including ones that are emptied)', () => {
    expect(changedFields(ANC, from, to)).toEqual(['name', 'village', 'bp', 'hb', 'signs']);
  });

  it('shows the first n changes and the old value for the rest', () => {
    const order = changedFields(ANC, from, to);
    const s1 = revealStep(order, from, to, 1);
    expect(s1.values).toEqual({ name: 'Sunita Devi', hb: '9' });
    const s4 = revealStep(order, from, to, 4);
    expect(s4.values).toEqual({ name: 'Sunita Devi', village: 'Rampur', bp: '130/90' });
    expect(revealStep(order, from, to, order.length)).toEqual(to);
  });

  it('fields that did not change show their final status at once', () => {
    const order = changedFields(ANC, from, to);
    expect(revealStep(order, from, to, 0).status.months).toEqual({ status: 'missing' });
  });
});

describe('previewValues', () => {
  it('shows results the way the inputs do', () => {
    expect(previewValues(ANC, { bp: ok('130/', { sys: 130, dia: null }), name: ok('Sunita') }))
      .toEqual({ name: 'Sunita', bp: '130/' });
  });
});
