import { describe, it, expect } from 'vitest';
import { extractWithCommands, type FormSchema } from '../src/engine';
import { parseFollowup } from '../src/engine/commands';
import { leadingYes } from '../src/engine/focus';
import anc from '../forms/anc-visit.json';
import scheme from '../forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const ask = (form: FormSchema, field: string, text: string, current?: string) =>
  extractWithCommands(form, text, { focusField: field, focusValue: current });
const vals = (r: { values: Record<string, { value: unknown }> }) =>
  Object.fromEntries(Object.entries(r.values).map(([k, x]) => [k, x.value]));

describe('focused answer: the asked field needs no label', () => {
  it.each([
    [ANC, 'village', 'Rampur', 'Rampur'],
    [ANC, 'bp', 'ek sau tees by nabbe', '130/90'],
    [ANC, 'months', 'saat', 7],
    [ANC, 'hb', 'nau point paanch', 9.5],
    [ANC, 'td', 'dusra', '2nd'],
    [ANC, 'ifa', 'tees', 30],
    [ANC, 'name', 'Sunita Devi', 'Sunita Devi'],
    [SCHEME, 'village', 'Belha', 'Belha'],
    [SCHEME, 'age', 'paintalis', 45],
    [SCHEME, 'mobile', '98765 43210', '9876543210'],
    [SCHEME, 'scheme', 'PM Kisan', 'PM-Kisan'],
  ] as const)('%#: %s "%s"', (form, field, text, want) => {
    expect(vals(ask(form, field, text))).toEqual({ [field]: want });
  });

  it('"paanch December" fills the date', () => {
    const r = ask(ANC, 'next', 'paanch December');
    expect(r.values.next.value).toMatch(/^\d{4}-12-05$/);
  });

  it('danger signs: "sar dard aur sujan" and "koi nahi"', () => {
    expect(vals(ask(ANC, 'signs', 'sar dard aur sujan'))).toEqual({ signs: ['headache', 'swelling'] });
    expect(vals(ask(ANC, 'signs', 'koi nahi'))).toEqual({ signs: [] });
    expect(vals(ask(ANC, 'signs', 'कोई नहीं'))).toEqual({ signs: [] });
    expect(vals(ask(ANC, 'signs', 'koi dikkat nahi'))).toEqual({ signs: [] });
  });

  it('the label may still be said ("BP 140 by 90")', () => {
    expect(vals(ask(ANC, 'bp', 'BP 140 by 90'))).toEqual({ bp: '140/90' });
  });

  it('a guess stays unsure ("Belah" -> Belha)', () => {
    const r = ask(ANC, 'village', 'Belah');
    expect(r.values.village).toMatchObject({ value: 'Belha', status: 'unsure' });
  });

  it('only the lower BP number completes "130/"', () => {
    expect(vals(ask(ANC, 'bp', 'nabbe', '130/'))).toEqual({ bp: '130/90' });
  });

  it('"haan, Ramnagar" is the answer Ramnagar, not a confirmation', () => {
    const r = ask(ANC, 'village', 'haan Ramnagar');
    expect(r.confirm).toBe(false);
    expect(vals(r)).toEqual({ village: 'Ramnagar' });
  });

  it('an answer that is not an option comes back empty and unsure', () => {
    expect(ask(SCHEME, 'village', 'kuch bhi').values.village).toMatchObject({ value: '', status: 'unsure' });
  });
});

describe('yes / no to a guess', () => {
  it.each(['haan', 'haan sahi hai', 'ji', 'theek hai'])('"%s" confirms', (t) => {
    const r = ask(ANC, 'village', t);
    expect(r.confirm).toBe(true);
    expect(r.ops).toEqual([{ op: 'confirm' }]);
    expect(r.values).toEqual({});
  });

  it.each(['nahi', 'nahi galat hai', 'नहीं'])('"%s" rejects', (t) => {
    expect(ask(ANC, 'village', t).ops).toEqual([{ op: 'reject' }]);
  });
});

describe('a correction for another field while asking', () => {
  it('"nahi, Hb 9" while asking village fills only Hb', () => {
    const r = ask(ANC, 'village', 'nahi, Hb 9');
    expect(r.ops).toEqual([]);
    expect(vals(r)).toEqual({ hb: 9 });
  });

  it('words of the answer do not leak into the name field', () => {
    expect(Object.keys(ask(ANC, 'village', 'Rampur').values)).toEqual(['village']);
  });
});

describe('follow-up commands', () => {
  it.each([
    ['skip', 'skip'], ['skip', 'chhod do'], ['skip', 'छोड़ दो'], ['skip', 'baad mein'], ['skip', 'baad mein bataungi'],
    ['skip', 'pata nahi'], ['back', 'pichla'], ['back', 'wapas jao'], ['back', 'पिछला'], ['back', 'peeche jao'],
    ['stop', 'ruko'], ['stop', 'band karo'], ['stop', 'bas'], ['stop', 'रुको'], ['stop', 'ruk jao ji'],
  ] as const)('%s: "%s"', (op, text) => {
    expect(ask(ANC, 'village', text).ops).toEqual([{ op }]);
  });

  it.each(['bas Rampur', 'do hafte baad', 'agla checkup baad mein do hafte'])('"%s" inside an answer is not a command', (t) => {
    expect(parseFollowup(t)).toBeNull();
  });

  it('follow-up commands only apply during a follow-up', () => {
    expect(extractWithCommands(ANC, 'ruko').ops).toEqual([]);
    expect(extractWithCommands(ANC, 'nahi nahi').ops).toEqual([]);
  });

  it('during a follow-up with no field asked (final "Sahi hai?"), ruko / haan / nahi still work', () => {
    const fu = (t: string) => extractWithCommands(ANC, t, { followup: true });
    expect(fu('ruko').ops).toEqual([{ op: 'stop' }]);
    expect(fu('pichla').ops).toEqual([{ op: 'back' }]);
    expect(fu('haan sahi hai')).toMatchObject({ confirm: true, ops: [{ op: 'confirm' }] });
    expect(fu('nahi').ops).toEqual([{ op: 'reject' }]);
    expect(Object.keys(fu('nahi, Hb 9').values)).toEqual(['hb']);
  });

  it('Problem 1 commands still work while asking', () => {
    expect(ask(ANC, 'village', 'undo').ops).toEqual([{ op: 'undo' }]);
    expect(ask(ANC, 'village', 'BP hata do').ops).toEqual([{ op: 'clear', field: 'bp' }]);
    expect(ask(ANC, 'village', 'clear karo').ops).toEqual([{ op: 'ask_clear' }]);
  });

  it('clear-all while asking starts a fresh fill from the rest', () => {
    const r = ask(ANC, 'village', 'sab clear karo Rekha Kumari Ramnagar');
    expect(r.ops).toEqual([{ op: 'clear_all' }]);
    expect(vals(r)).toEqual({ name: 'Rekha Kumari', village: 'Ramnagar' });
  });
});

describe('review: one correction sentence for many fields', () => {
  const fix = (text: string, locked?: string[]) => extractWithCommands(ANC, text, { followup: true, locked });

  it('leadingYes strips "haan" and keeps the commas', () => {
    expect(leadingYes('haan, BP 130 by 90, saat mahine')).toEqual({ yes: true, body: 'BP 130 by 90, saat mahine' });
    expect(leadingYes('BP 130 by 90').yes).toBe(false);
  });

  it('"haan, <correction>": confirm (accept the guesses) AND every field of the correction', () => {
    const r = fix('haan, BP 130 by 90, saat mahine, Hb 9, koi lakshan nahi');
    expect(r.ops).toEqual([{ op: 'confirm' }]);
    expect(r.confirm).toBe(true);
    expect(vals(r)).toMatchObject({ bp: '130/90', months: 7, hb: 9, signs: [] });
    // "130/90", not "90 saat" -> 97
  });

  it('a correction without "haan" fills its fields and confirms nothing', () => {
    const r = fix('BP 130 by 90, Hb 9');
    expect(r.ops).toEqual([]);
    expect(Object.keys(r.values).sort()).toEqual(['bp', 'hb']);
  });

  it('locked fields (already fine) are not replaced by leftover words', () => {
    const r = fix('sar dard', ['name', 'village']);
    expect(r.values.name).toBeUndefined();
    expect(vals(r).signs).toEqual(['headache']);
    expect(fix('kuch bhi', ['name']).values).toEqual({});
  });

  it('a locked field changes when the correction names it', () => {
    expect(vals(fix('naam Rekha Devi', ['name'])).name).toBe('Rekha Devi');
    expect(vals(fix('nahi, Hb 9', ['hb'])).hb).toBe(9);
  });

  it('"sab clear karo, <new form>" ignores the locks (a new form)', () => {
    const r = fix('sab clear karo Rekha Kumari', ['name']);
    expect(vals(r).name).toBe('Rekha Kumari');
  });
});

describe('no danger signs: the answers the question suggests', () => {
  it.each(['koi lakshan nahi', 'koi khatra nahi', 'koi dikkat nahi'])('%s -> signs []', (t) => {
    const r = extractWithCommands(ANC, `Hb 9 ${t}`);
    expect(r.values.signs).toMatchObject({ value: [], status: 'ok' });
  });
});
