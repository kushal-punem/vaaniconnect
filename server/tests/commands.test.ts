import { describe, it, expect } from 'vitest';
import { parseCommands, extractWithCommands, type FormSchema } from '../src/engine';
import anc from '../forms/anc-visit.json';
import scheme from '../forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const ops = (form: FormSchema, text: string) => parseCommands(form, text).ops;
const v = (r: Record<string, { value: unknown }>, k: string) => r[k]?.value;

describe('clear all', () => {
  it.each([
    'clear all', 'sab clear karo', 'sab hata do', 'sab mita do', 'reset', 'start over', 'shuru se',
    'phir se shuru karo', 'sab kuch hata do', 'form clear karo',
  ])('"%s" clears everything', (t) => {
    expect(parseCommands(ANC, t)).toEqual({ ops: [{ op: 'clear_all' }], rest: '' });
  });

  it.each(['clear', 'clear karo', 'क्लियर करो'])('bare "%s" asks first instead of clearing', (t) => {
    expect(parseCommands(ANC, t)).toEqual({ ops: [{ op: 'ask_clear' }], rest: '' });
  });

  it.each(['सब क्लियर करो', 'सब हटा दो', 'सब मिटा दो', 'शुरू से', 'फिर से शुरू करो'])('Devanagari "%s"', (t) => {
    expect(ops(ANC, t)).toEqual([{ op: 'clear_all' }]);
  });

  it('keeps only what is said after the last clear-all', () => {
    const r = extractWithCommands(ANC, 'Sunita Devi Rampur saat mahine sab clear karo Rekha Kumari Ramnagar 4 mahine');
    expect(r.ops).toEqual([{ op: 'clear_all' }]);
    expect(r.values).toEqual({
      name: expect.objectContaining({ value: 'Rekha Kumari' }),
      village: expect.objectContaining({ value: 'Ramnagar' }),
      months: expect.objectContaining({ value: 4 }),
    });
  });

  it('works with "nahi nahi" and punctuation before the command', () => {
    const r = extractWithCommands(ANC, 'Sunita Devi, Rampur, saat mahine… nahi nahi, sab clear karo. Rekha Kumari, Ramnagar, chaar mahine');
    expect(r.ops).toEqual([{ op: 'clear_all' }]);
    expect(r.rest).toBe('Rekha Kumari, Ramnagar, chaar mahine');
    expect(v(r.values, 'name')).toBe('Rekha Kumari');
    expect(v(r.values, 'months')).toBe(4);
  });

  it('uses the last clear-all when there are two', () => {
    const r = extractWithCommands(ANC, 'Sunita Devi sab clear karo Meena Yadav reset Rekha Kumari Ramnagar');
    expect(r.ops).toEqual([{ op: 'clear_all' }]);
    expect(v(r.values, 'name')).toBe('Rekha Kumari');
  });
});

describe('clear one field', () => {
  it('"BP hata do" clears BP and fills nothing', () => {
    const r = extractWithCommands(ANC, 'BP hata do');
    expect(r.ops).toEqual([{ op: 'clear', field: 'bp' }]);
    expect(r.values).toEqual({});
  });

  it.each([
    [ANC, 'clear village', 'village'], [ANC, 'naam clear karo', 'name'], [ANC, 'Hb ko hata do', 'hb'],
    [ANC, 'gaon mita do', 'village'], [SCHEME, 'gaon mita do', 'village'], [SCHEME, 'umar clear karo', 'age'],
    [ANC, 'बीपी हटा दो', 'bp'], [ANC, 'गांव मिटा दो', 'village'], [ANC, 'नाम क्लियर करो', 'name'],
  ] as const)('%#: "%s" clears %s', (form, t, field) => {
    expect(parseCommands(form, t)).toEqual({ ops: [{ op: 'clear', field }], rest: '' });
  });

  it('clears one field and fills the rest of the sentence', () => {
    const r = extractWithCommands(ANC, 'Meena Yadav Belha BP hata do Hb 9');
    expect(r.ops).toEqual([{ op: 'clear', field: 'bp' }]);
    expect(v(r.values, 'name')).toBe('Meena Yadav');
    expect(v(r.values, 'hb')).toBe(9);
    expect(r.values.bp).toBeUndefined();
  });

  it('a clear verb with no field is not a command', () => {
    expect(ops(ANC, 'awaaz saaf nahi aayi')).toEqual([]);
  });
});

describe('undo', () => {
  it.each(['undo', 'undo karo', 'wapas karo', 'vapas lo', 'wapas', 'pichla wala wapas', 'galti ho gayi wapas karo', 'वापस करो', 'अनडू'])(
    '"%s" is undo', (t) => {
      expect(parseCommands(ANC, t)).toEqual({ ops: [{ op: 'undo' }], rest: '' });
    });

  it('"undo undo" undoes twice', () => {
    expect(ops(ANC, 'undo, undo')).toEqual([{ op: 'undo' }, { op: 'undo' }]);
  });

  it('"wapas jao" is not undo (it means go back)', () => {
    expect(ops(ANC, 'wapas jao')).toEqual([]);
  });
});

describe('not commands (regression guard)', () => {
  it.each(['130 nahi 140', 'bukhar nahi', 'nahi nahi', 'phir se boliye', 'sab theek hai', 'nahi, BP 140 by 90'])(
    '"%s" gives no ops and leaves the text untouched', (t) => {
      expect(parseCommands(ANC, t)).toEqual({ ops: [], rest: t });
    });

  it('self-correction still works through the command layer', () => {
    const r = extractWithCommands(ANC, 'Meena Yadav Belha 6 mahine BP 130 by 90 nahi 140 by 90');
    expect(r.ops).toEqual([]);
    expect(v(r.values, 'bp')).toBe('140/90');
  });

  it('negated danger sign still works', () => {
    expect(v(extractWithCommands(ANC, 'Meena Yadav Belha bukhar nahi sar dard hai').values, 'signs')).toEqual(['headache']);
  });
});

describe('extract response', () => {
  it('"haan" confirms and keeps the old response fields', () => {
    expect(extractWithCommands(ANC, 'haan sahi hai')).toMatchObject({ confirm: true, values: {}, risks: [], ops: [] });
  });

  it('"haan" next to a command is the command, not a confirmation', () => {
    const r = extractWithCommands(ANC, 'haan BP hata do');
    expect(r.confirm).toBe(false);
    expect(r.ops).toEqual([{ op: 'clear', field: 'bp' }]);
    expect(r.values).toEqual({});
  });

  it('a normal sentence returns values, risks and empty ops', () => {
    const r = extractWithCommands(ANC, 'Rekha Kumari Ramnagar 4 months BP 150/100 Hb 6.5');
    expect(r.confirm).toBe(false);
    expect(r.ops).toEqual([]);
    expect(r.engine).toBe('builtin');
    expect(r.risks).toContain('High BP');
  });
});
