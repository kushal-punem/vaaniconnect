import { describe, it, expect } from 'vitest';
import { extract, risks, isYes, type FormSchema } from '../src/engine';
import anc from '../forms/anc-visit.json';
import scheme from '../forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const v = (r: Record<string, { value: unknown }>, k: string) => r[k]?.value;

describe('ANC visit: one sentence fills the form', () => {
  it('Hinglish with Hindi number words', () => {
    const r = extract(ANC, 'Sunita Devi, Rampur, saat mahine, BP ek sau tees by nabbe, Hb das, tees IFA goli, Td dusra, koi dikkat nahi, agla checkup paanch December');
    expect(v(r, 'name')).toBe('Sunita Devi');
    expect(v(r, 'village')).toBe('Rampur');
    expect(v(r, 'months')).toBe(7);
    expect(v(r, 'bp')).toBe('130/90');
    expect(v(r, 'hb')).toBe(10);
    expect(v(r, 'ifa')).toBe(30);
    expect(v(r, 'td')).toBe('2nd');
    expect(v(r, 'signs')).toEqual([]);
  });

  it('Hindi script (Devanagari)', () => {
    const r = extract(ANC, 'सुनीता देवी रामपुर सात महीने बीपी 130 बाय 90 एचबी 10 आयरन की 30 गोली टीडी दूसरा अगला चेकअप 5 दिसंबर');
    expect(v(r, 'village')).toBe('Rampur');
    expect(v(r, 'months')).toBe(7);
    expect(v(r, 'bp')).toBe('130/90');
    expect(v(r, 'hb')).toBe(10);
    expect(v(r, 'td')).toBe('2nd');
  });

  it('keeps the corrected value ("130 by 90 nahi 140 by 90")', () => {
    const r = extract(ANC, 'Meena Yadav Belha 6 mahine BP 130 by 90 nahi 140 by 90');
    expect(v(r, 'bp')).toBe('140/90');
  });

  it('flags impossible values as unsure', () => {
    const r = extract(ANC, 'Pooja Devi Sirsa BP 310 by 90');
    expect(r.bp.status).toBe('unsure');
  });

  it('raises risks for high BP, low Hb and danger signs', () => {
    const r = extract(ANC, 'Rekha Kumari Ramnagar 4 months BP 150/100 Hb 6.5 sar dard aur sujan hai');
    expect(risks(ANC, r)).toEqual(['High BP', 'Severe anaemia (Hb below 7)', 'Danger sign reported']);
  });

  it('ignores negated danger signs ("bukhar nahi")', () => {
    const r = extract(ANC, 'Meena Yadav Belha bukhar nahi sar dard hai');
    expect(v(r, 'signs')).toEqual(['headache']);
  });
});

describe('Any form: label then value', () => {
  it('fills every field type', () => {
    const r = extract(SCHEME, 'Naam Ramesh Kumar, umar paintalis, gaon Belha, mobile 98765 43210, yojana ration card');
    expect(v(r, 'name')).toBe('Ramesh Kumar');
    expect(v(r, 'age')).toBe(45);
    expect(v(r, 'village')).toBe('Belha');
    expect(v(r, 'mobile')).toBe('9876543210');
    expect(v(r, 'scheme')).toBe('Ration card');
  });

  it('reads a phone number spoken digit by digit in Hindi', () => {
    const r = extract(SCHEME, 'mobile nau aath saat chhe paanch chaar teen do ek shunya');
    expect(v(r, 'mobile')).toBe('9876543210');
  });
});

describe('confirmation', () => {
  it('understands haan / sahi hai', () => {
    expect(isYes('haan')).toBe(true);
    expect(isYes('haan sahi hai')).toBe(true);
    expect(isYes('nahi, BP 140')).toBe(false);
  });
});

describe('unsure options carry the other close options', () => {
  it('"Ranpur" is Rampur, but Dhanpur is nearly as close', () => {
    const r = extract(ANC, 'Sunita Devi Ranpur saat mahine');
    expect(r.village).toMatchObject({ value: 'Rampur', status: 'unsure', alts: ['Dhanpur'] });
  });

  it('no alternatives when nothing else is close, or the match is exact', () => {
    expect(extract(ANC, 'Sunita Devi Belah saat mahine').village.alts).toBeUndefined();
    expect(extract(ANC, 'Sunita Devi Rampur saat mahine').village.alts).toBeUndefined();
  });
});
