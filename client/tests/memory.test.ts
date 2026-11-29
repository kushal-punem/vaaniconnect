import { describe, it, expect } from 'vitest';
import { CARRY_NOTE, gotWorse, lastVisit, nameKey, recall, type PastEntry } from '../src/logic/memory';
import { GUESS_NOTE, problemSummary, questionFor } from '../src/logic/followup';
import type { FormField, FormSchema, FormStatus, FormValues } from '../src/types';
import anc from '../../server/forms/anc-visit.json';
import scheme from '../../server/forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const F = (form: FormSchema, id: string) => form.fields.find((f) => f.id === id)! as FormField;

const LAST: PastEntry & { values: FormValues } = {
  formId: 'anc-visit', time: '2026-10-28T10:00:00.000Z', name: 'Sunita Devi',
  values: { name: 'Sunita Devi', village: 'Rampur', months: '6', bp: '130/80', hb: '10', td: '1st', signs: [] },
};
const TODAY = new Date('2026-11-28T10:00:00.000Z');   // one month later

/** The form after "Sunita Devi, BP 150 by 100, Hb 8" (village and months not said). */
const heardNow = (): { values: FormValues; status: FormStatus } => ({
  values: { name: 'Sunita Devi', bp: '150/100', hb: '8' },
  status: { name: { status: 'ok' }, bp: { status: 'ok' }, hb: { status: 'ok' }, village: { status: 'missing' }, months: { status: 'missing' } },
});

describe('nameKey: the same name in any script', () => {
  it('matches Roman and Devanagari spellings', () => {
    expect(nameKey('Sunita Devi')).toBe(nameKey('सुनीता देवी'));
    expect(nameKey('Rekha Kumari')).toBe(nameKey('रेखा कुमारी'));
    expect(nameKey('Seeta')).toBe(nameKey('Sita'));
    expect(nameKey('  sunita   DEVI ')).toBe(nameKey('Sunita Devi'));
  });

  it('keeps different names apart', () => {
    expect(nameKey('Sunita Devi')).not.toBe(nameKey('Santa Devi'));
    expect(nameKey('Sunita Devi')).not.toBe(nameKey('Sunita Kumari'));
  });
});

describe('lastVisit', () => {
  const entries: PastEntry[] = [
    { ...LAST, time: '2026-09-01T00:00:00.000Z', values: { ...LAST.values, months: '4' } },
    LAST,
    { formId: 'anc-visit', time: '2026-11-01T00:00:00.000Z', name: 'Sunita Devi' },              // old entry: no values
    { ...LAST, formId: 'scheme-application', time: '2026-11-20T00:00:00.000Z' },                    // other form
    { ...LAST, name: 'Rekha Kumari', time: '2026-11-25T00:00:00.000Z' },
  ];

  it('finds the latest full entry for this person on this form', () => {
    expect(lastVisit(entries, 'anc-visit', 'सुनीता देवी')?.time).toBe(LAST.time);
  });

  it('finds nothing for a new person or an empty name', () => {
    expect(lastVisit(entries, 'anc-visit', 'Meena Devi')).toBeUndefined();
    expect(lastVisit(entries, 'anc-visit', '')).toBeUndefined();
  });
});

describe('recall: using the last visit', () => {
  it('keeps the village, suggests months, and says what got worse', () => {
    const r = recall(ANC, heardNow(), LAST, ['name', 'bp', 'hb'], TODAY);
    expect(r.state.values.village).toBe('Rampur');
    expect(r.state.status.village).toEqual({ status: 'ok', note: CARRY_NOTE });
    expect(r.state.values.months).toBe('7');                              // 6 + one month
    expect(r.state.status.months).toEqual({ status: 'unsure', note: GUESS_NOTE });
    expect(r.carried).toEqual(['village']);
    expect(r.guessed).toEqual(['months']);
    expect(r.say).toBe(
      'Pichli visit 28 Oct 2026 ko thi. Gaon Rampur wahi rakha. BP pichli baar 130 by 80 tha, ab badha hai. Hb pichli baar 10 tha, ab ghata hai.',
    );
  });

  it('never replaces what the user just said', () => {
    const now = heardNow();
    now.values.village = 'Belha'; now.values.months = '8';
    const r = recall(ANC, now, LAST, ['name', 'village', 'months', 'bp', 'hb'], TODAY);
    expect(r.state.values.village).toBe('Belha');
    expect(r.state.values.months).toBe('8');
    expect(r.carried).toEqual([]);
  });

  it('does not fill fields that are not marked to be remembered', () => {
    const r = recall(ANC, heardNow(), LAST, ['name'], TODAY);
    expect(r.state.values.td).toBeUndefined();
  });

  it('a month estimate past the field maximum is not suggested', () => {
    const r = recall(ANC, heardNow(), { ...LAST, values: { ...LAST.values, months: '9' } }, ['name'], TODAY);
    expect(r.state.values.months).toBeUndefined();
  });

  it('a second entry on the same day is said as such', () => {
    const r = recall(ANC, heardNow(), { ...LAST, time: '2026-11-28T08:00:00.000Z' }, ['name'], TODAY);
    expect(r.say).toMatch(/^Inki entry aaj pehle bhi hui thi\./);
    expect(r.state.values.months).toBe('6');
  });

  it('only says changes for the worse, and only big enough ones', () => {
    expect(gotWorse(F(ANC, 'bp'), '130/80', '135/85')).toBe(false);       // step for BP is 10
    expect(gotWorse(F(ANC, 'bp'), '130/80', '130/90')).toBe(true);
    expect(gotWorse(F(ANC, 'bp'), '150/100', '130/80')).toBe(false);      // better
    expect(gotWorse(F(ANC, 'hb'), '10', '11')).toBe(false);
    expect(gotWorse(F(ANC, 'months'), '6', '9')).toBe(false);              // no trend for months
  });

  it('long numbers are named, not read out (scheme form)', () => {
    const prev = { formId: 'scheme-application', time: '2026-10-28T10:00:00.000Z', name: 'Ramesh Kumar',
      values: { name: 'Ramesh Kumar', age: '45', village: 'Belha', mobile: '9876543210', scheme: 'Ration card' } };
    const r = recall(SCHEME, { values: { name: 'Ramesh Kumar', scheme: 'Ujjwala' }, status: {} }, prev, ['name', 'scheme'], TODAY);
    expect(r.say).toBe('Pichli visit 28 Oct 2026 ko thi. 45 saal, Gaon Belha aur Mobile wahi rakha.');
    expect(r.state.values.scheme).toBe('Ujjwala');
  });
});

describe('a suggestion from memory is asked as a guess, not as heard', () => {
  it('says "hoga", not "suna"', () => {
    const st = { status: 'unsure' as const, note: GUESS_NOTE };
    expect(questionFor(F(ANC, 'months'), '7', st)).toBe('Garbh ke mahine 7 hoga. Sahi hai?');
    const r = problemSummary(ANC, { months: '7', village: 'Belha' },
      { months: st, village: { status: 'unsure', note: 'Heard "Belah"' } }, ['village', 'months']);
    expect(r.say).toBe('Gaon Belha suna, sahi hai? Garbh ke mahine 7 hoga, sahi hai?');
    expect(r.guesses).toEqual(['village', 'months']);
  });
});
