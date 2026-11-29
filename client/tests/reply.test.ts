import { describe, it, expect } from 'vitest';
import { acknowledge, isSpoken, sayField, valueWords } from '../src/logic/reply';
import { ancRisks, riskChips, riskFields, riskSpeech } from '../src/readback';
import type { FormField, FormSchema, FormValues } from '../src/types';
import anc from '../../server/forms/anc-visit.json';
import scheme from '../../server/forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const F = (form: FormSchema, id: string) => form.fields.find((f) => f.id === id)! as FormField;

// The first sample sentence, as the form shows it after the fill
const SUNITA: FormValues = {
  name: 'Sunita Devi', village: 'Rampur', months: '7', bp: '130/80', hb: '10',
  ifa: '30', td: '2nd', next: '2026-12-05', signs: [],
};
const ALL = ANC.fields.map((f) => f.id);

describe('acknowledge: a new fill reads back only what matters', () => {
  it('says name, village and the clinical numbers, and only counts the rest', () => {
    expect(acknowledge(ANC, SUNITA, ALL, { fresh: true }))
      .toBe('Theek hai, Sunita ji, Rampur. 7 mahine, BP 130 by 80, Hb 10. Baaki bhi bhar diya.');
  });

  it('is much shorter than reading every field', () => {
    const said = acknowledge(ANC, SUNITA, ALL, { fresh: true });
    expect(said).not.toMatch(/IFA|Td|checkup|Dec/);
  });

  it('leaves out values that the risk alert will say', () => {
    const v = { ...SUNITA, bp: '150/100' };
    expect(acknowledge(ANC, v, ALL, { fresh: true, skip: riskFields(ancRisks(v)) }))
      .toBe('Theek hai, Sunita ji, Rampur. 7 mahine, Hb 10. Baaki bhi bhar diya.');
  });

  it('says only the fields it was given (fields with a problem are named later by the follow-up)', () => {
    expect(acknowledge(ANC, SUNITA, ['name', 'months'], { fresh: true })).toBe('Theek hai, Sunita ji, 7 mahine.');
  });

  it('with only silent fields filled, just acknowledges', () => {
    expect(acknowledge(ANC, SUNITA, ['ifa', 'td'], { fresh: true })).toBe('Theek hai, bhar diya.');
  });

  it('says nothing when nothing was filled', () => {
    expect(acknowledge(ANC, SUNITA, [], { fresh: true })).toBe('');
    expect(acknowledge(ANC, { signs: [] }, ['signs'], { fresh: true })).toBe('');
  });

  it('works for any form from its JSON (scheme form: mobile is not read out)', () => {
    const v = { name: 'Ramesh Kumar', age: '45', village: 'Belha', mobile: '9876543210', scheme: 'Ration card' };
    expect(acknowledge(SCHEME, v, Object.keys(v), { fresh: true }))
      .toBe('Theek hai, Ramesh ji, 45 saal. Belha, Ration card. Baaki bhi bhar diya.');
  });
});

describe('acknowledge: a correction says what it changed', () => {
  it('says every changed value, named clearly', () => {
    expect(acknowledge(ANC, { ...SUNITA, bp: '140/90' }, ['bp'], { fresh: false })).toBe('BP 140 by 90 kar diya.');
    expect(acknowledge(ANC, SUNITA, ['village', 'months'], { fresh: false })).toBe('Gaon Rampur, 7 mahine kar diya.');
    expect(acknowledge(ANC, { name: 'Rekha Kumari' }, ['name'], { fresh: false })).toBe('Mahila ka naam Rekha Kumari kar diya.');
  });

  it('reads silent fields too, because the user just said them', () => {
    expect(acknowledge(ANC, SUNITA, ['td'], { fresh: false })).toBe('Td dusra kar diya.');
  });
});

describe('spoken values', () => {
  it('uses the Hindi words from the form', () => {
    expect(valueWords(F(ANC, 'td'), '1st')).toBe('pehla');
    expect(valueWords(F(ANC, 'signs'), ['headache', 'swelling'])).toBe('tez sar dard aur sujan');
    expect(sayField(F(ANC, 'ifa'), '30')).toBe('IFA 30 goli');
  });

  it('required fields are spoken unless the form says silent', () => {
    expect(isSpoken(F(ANC, 'hb'))).toBe(true);
    expect(isSpoken(F(ANC, 'ifa'))).toBe(false);
    expect(isSpoken(F(ANC, 'village'))).toBe(true);
    expect(isSpoken(F(SCHEME, 'mobile'))).toBe(false);
  });
});

describe('riskSpeech: the alert says the value that raised it', () => {
  it('names the reading', () => {
    const v = { ...SUNITA, bp: '150/100', hb: '6.5', signs: ['headache', 'swelling'] };
    expect(riskSpeech(v, ancRisks(v))).toBe(
      'Dhyan dein: BP 150 by 100 high hai, Hb 6.5 bahut kam hai, tez sar dard aur sujan, khatre ka lakshan. Aaj hi ANM ya PHC ko refer karein.',
    );
  });

  it('says only the risks it is given (new ones)', () => {
    const v = { ...SUNITA, bp: '150/100', hb: '6.5' };
    expect(riskSpeech(v, ['Severe anaemia (Hb below 7)'])).toBe('Dhyan dein: Hb 6.5 bahut kam hai. Aaj hi ANM ya PHC ko refer karein.');
    expect(riskSpeech(v, [])).toBe('');
  });

  it('keeps the screen labels the same', () => {
    expect(ancRisks({ bp: '150/100', hb: '6', signs: ['fever'] })).toEqual(['High BP', 'Severe anaemia (Hb below 7)', 'Danger sign reported']);
    expect(ancRisks({ bp: '120/80', hb: '11', signs: [] })).toEqual([]);
  });
});

describe('riskChips: the on-screen referral banner', () => {
  it('one chip per risk, with the reading and the field to jump to', () => {
    const v = { bp: '150/100', hb: '6.5', signs: ['headache', 'swelling'] };
    expect(riskChips(v, ancRisks(v))).toEqual([
      { field: 'bp', title: 'High BP', detail: '150/100' },
      { field: 'hb', title: 'Severe anaemia', detail: 'Hb 6.5' },
      { field: 'signs', title: 'Danger sign', detail: 'Severe headache, Swelling' },
    ]);
  });

  it('upper BP only: shows the number heard', () => {
    expect(riskChips({ bp: '150/' }, ['High BP'])).toEqual([{ field: 'bp', title: 'High BP', detail: '150' }]);
  });
});
