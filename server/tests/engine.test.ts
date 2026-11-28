import { describe, it, expect } from 'vitest';
import {
  extract,
  risks,
  isYes,
  tokenize,
  numberAt,
  fromIso,
  inferSchema,
  planFill,
  type FormSchema,
  type RawScreenField,
} from '../src/engine';
import anc from '../forms/anc-visit.json';
import scheme from '../forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const v = (r: Record<string, { value: unknown }>, k: string) => r[k]?.value;
const FIXED_TODAY = new Date(2026, 10, 28); // 28 Nov 2026

describe('ANC visit: one sentence fills the form', () => {
  it('Hinglish with Hindi number words', () => {
    const r = extract(ANC, 'Sunita Devi, Rampur, saat mahine, BP ek sau tees by nabbe, Hb das, tees IFA goli, Td dusra, koi dikkat nahi, agla checkup paanch December', FIXED_TODAY);
    expect(v(r, 'name')).toBe('Sunita Devi');
    expect(v(r, 'village')).toBe('Rampur');
    expect(v(r, 'months')).toBe(7);
    expect(v(r, 'bp')).toBe('130/90');
    expect(v(r, 'hb')).toBe(10);
    expect(v(r, 'ifa')).toBe(30);
    expect(v(r, 'td')).toBe('2nd');
    expect(v(r, 'signs')).toEqual([]);
    expect(v(r, 'next')).toBe('2026-12-05');
  });

  it('Hindi script (Devanagari)', () => {
    const r = extract(ANC, 'सुनीता देवी रामपुर सात महीने बीपी 130 बाय 90 एचबी 10 आयरन की 30 गोली टीडी दूसरा अगला चेकअप 5 दिसंबर', FIXED_TODAY);
    expect(v(r, 'village')).toBe('Rampur');
    expect(v(r, 'months')).toBe(7);
    expect(v(r, 'bp')).toBe('130/90');
    expect(v(r, 'hb')).toBe(10);
    expect(v(r, 'td')).toBe('2nd');
    expect(v(r, 'next')).toBe('2026-12-05');
  });

  it('keeps corrected values across BP, months, village, Td, next date, and signs', () => {
    const r = extract(
      ANC,
      'Meena Yadav Rampur nahi Ramnagar, 6 mahine nahi 7, BP 130 by 90 nahi 140 by 90, Td pehla nahi dusra, koi dikkat nahi, nahi sar dard hai, agla checkup 5 December nahi 12 December',
      FIXED_TODAY,
    );
    expect(v(r, 'village')).toBe('Ramnagar');
    expect(v(r, 'months')).toBe(7);
    expect(v(r, 'bp')).toBe('140/90');
    expect(v(r, 'td')).toBe('2nd');
    expect(v(r, 'signs')).toEqual(['headache']);
    expect(v(r, 'next')).toBe('2026-12-12');
  });

  it('flags impossible values as unsure', () => {
    const r = extract(ANC, 'Pooja Devi Sirsa BP 310 by 90 11 mahine Hb 22');
    expect(r.bp.status).toBe('unsure');
    expect(r.months.status).toBe('unsure');
    expect(r.hb.status).toBe('unsure');
  });

  it('raises risks for high BP, low Hb and danger signs', () => {
    const r = extract(ANC, 'Rekha Kumari Ramnagar 4 months BP 150/100 Hb 6.5 sar dard aur sujan hai');
    expect(risks(ANC, r)).toEqual(['High BP', 'Severe anaemia (Hb below 7)', 'Danger sign reported']);
  });

  it('ignores negated danger signs ("bukhar nahi", "naikhe")', () => {
    const r = extract(ANC, 'Meena Yadav Belha bukhar nahi sar dard hai');
    expect(v(r, 'signs')).toEqual(['headache']);
    const r2 = extract(ANC, 'Kiran Devi Sirsa bukhar naikhe, sujan ba');
    expect(v(r2, 'signs')).toEqual(['swelling']);
  });

  it('handles fuzzy village spelling and noisy phrasing', () => {
    const r = extract(ANC, 'Meena Yadav ji, Belah gaon, garbh 8 mahine, BP126/82, Hb saadhe nau');
    expect(v(r, 'name')).toBe('Meena Yadav');
    expect(v(r, 'village')).toBe('Belha');
    expect(r.village.status).toBe('unsure');
    expect(v(r, 'months')).toBe(8);
    expect(v(r, 'bp')).toBe('126/82');
    expect(v(r, 'hb')).toBe(9.5);
  });

  it('extracts name when spoken after village via "naam" cue', () => {
    const r = extract(ANC, 'Rampur se, naam Geeta Devi, paanch mahine, BP 120/80');
    expect(v(r, 'village')).toBe('Rampur');
    expect(v(r, 'name')).toBe('Geeta Devi');
    expect(v(r, 'months')).toBe(5);
  });

  it('understands Bhojpuri / Awadhi / rural phrasing and Devanagari numbers', () => {
    const r = extract(ANC, 'किरन देवी धनपुर आठ महिनवा बीपी एक सौ बत्तीस बा बयासी एचबी साढ़े छह इफा बीस गोलीया टीडी पहिलका सुईया, कोनो दिक्कत नइखे', FIXED_TODAY);
    expect(v(r, 'village')).toBe('Dhanpur');
    expect(v(r, 'months')).toBe(8);
    expect(v(r, 'bp')).toBe('132/82');
    expect(v(r, 'hb')).toBe(6.5);
    expect(v(r, 'ifa')).toBe(20);
    expect(v(r, 'signs')).toEqual([]);
    expect(risks(ANC, r)).toEqual(['Severe anaemia (Hb below 7)']);
  });

  it('handles phonetic ASR variations (v/w, ph/f, sh/s, z/j)', () => {
    const r = extract(ANC, 'Seema Dewi Shirsa 6 mahine bipi 118 bay 76 ipha 30 goli shujan aur sar dard');
    expect(v(r, 'name')).toBe('Seema Dewi');
    expect(v(r, 'village')).toBe('Sirsa');
    expect(v(r, 'bp')).toBe('118/76');
    expect(v(r, 'ifa')).toBe(30);
    expect(v(r, 'signs')).toEqual(['headache', 'swelling']);
  });

  it('parses relative dates like kal, parso, agle hafte, 2 mahine baad', () => {
    const r1 = extract(ANC, 'agla checkup kal', FIXED_TODAY);
    expect(v(r1, 'next')).toBe('2026-11-29');
    const r2 = extract(ANC, 'agla checkup agle hafte', FIXED_TODAY);
    expect(v(r2, 'next')).toBe('2026-12-05');
    const r3 = extract(ANC, 'agla checkup 2 mahine baad', FIXED_TODAY);
    expect(v(r3, 'next')).toBe('2027-01-28');
  });

  it('respects custom schema overrides on ANC forms (villages & min/max)', () => {
    const customAnc: FormSchema = {
      ...ANC,
      fields: ANC.fields.map((f) =>
        f.id === 'village' ? { ...f, options: ['Sonpur', 'Rampur'] }
          : f.id === 'hb' ? { ...f, min: 5, max: 16 }
            : f
      ),
    };
    const r = extract(customAnc, 'Radha Devi Sonpur Hb 4');
    expect(v(r, 'village')).toBe('Sonpur');
    expect(r.hb.status).toBe('unsure');
  });
});

describe('Numbers & transliteration', () => {
  it('reads full 0-99 Hindi numbers, compound English, decimals and fractions', () => {
    expect(numberAt(tokenize('ek sau chhabbis'), 0)?.value).toBe(126);
    expect(numberAt(tokenize('one hundred and thirty'), 0)?.value).toBe(130);
    expect(numberAt(tokenize('one thirty four'), 0)?.value).toBe(134);
    expect(numberAt(tokenize('bayasi'), 0)?.value).toBe(82);
    expect(numberAt(tokenize('ninyanve'), 0)?.value).toBe(99);
    expect(numberAt(tokenize('nau point do paanch'), 0)?.value).toBe(9.25);
    expect(numberAt(tokenize('saadhe saat'), 0)?.value).toBe(7.5);
    expect(numberAt(tokenize('dedh'), 0)?.value).toBe(1.5);
    expect(numberAt(tokenize('paune sau'), 0)?.value).toBe(75);
    expect(numberAt(tokenize('sava sau'), 0)?.value).toBe(125);
  });

  it('handles Devanagari conjuncts and split alphanumeric tokens', () => {
    const t = tokenize('बीपी130/80 ज्ञान');
    expect(t.map((x) => x.n)).toEqual(['bipi', '130', '/', '80', 'gyan']);
  });
});

describe('Any form: label then value', () => {
  it('fills every field type', () => {
    const r = extract(SCHEME, 'Naam Ramesh Kumar, umar paintalis, gaon Belha, mobile 98765 43210, yojana ration card, tarikh 3 January', FIXED_TODAY);
    expect(v(r, 'name')).toBe('Ramesh Kumar');
    expect(v(r, 'age')).toBe(45);
    expect(v(r, 'village')).toBe('Belha');
    expect(v(r, 'mobile')).toBe('9876543210');
    expect(v(r, 'scheme')).toBe('Ration card');
    expect(v(r, 'date')).toBe('2027-01-03');
  });

  it('reads a phone number spoken digit by digit in Hindi', () => {
    const r = extract(SCHEME, 'mobile nau aath saat chhe paanch chaar teen do ek shunya');
    expect(v(r, 'mobile')).toBe('9876543210');
  });

  it('handles hyphenated options ("PM-Kisan") and corrections in generic forms', () => {
    const r = extract(SCHEME, 'naam Ramesh Kumar, umar 45 nahi 46, yojana Ujjwala nahi PM-Kisan, mobile 9876543210 nahi 9123456789, tarikh 5 December nahi 14 December', FIXED_TODAY);
    expect(v(r, 'age')).toBe(46);
    expect(v(r, 'scheme')).toBe('PM-Kisan');
    expect(v(r, 'mobile')).toBe('9123456789');
    expect(v(r, 'date')).toBe('2026-12-14');
  });

  it('supports bp, checkboxes, optionLabels, min/max, numeric dates and pre-label numeric fallback in custom schemas', () => {
    const custom: FormSchema = {
      id: 'custom-clinic',
      title: 'Clinic Visit',
      engine: 'generic',
      fields: [
        { id: 'age', label: 'Age · Umar', type: 'number', min: 1, max: 120 },
        { id: 'bp', label: 'BP · Blood pressure (mmHg)', type: 'bp' },
        { id: 'sym', label: 'Symptoms', type: 'checkboxes', options: ['fever', 'cough', 'pain'], optionLabels: ['Bukhar', 'Khansi', 'Dard'] },
        { id: 'dt', label: 'Visit date', type: 'date' },
      ],
    };
    const r = extract(custom, 'Age 28, BP 130-80, Symptoms Bukhar aur Dard, Khansi nahi, Visit date 15/12/2026', FIXED_TODAY);
    expect(v(r, 'age')).toBe(28);
    expect(v(r, 'bp')).toBe('130/80');
    expect(r.bp.sys).toBe(130);
    expect(r.bp.dia).toBe(80);
    expect(v(r, 'sym')).toEqual(['fever', 'pain']);
    expect(v(r, 'dt')).toBe('2026-12-15');

    const outOfRange = extract(custom, 'Age 150, Symptoms koi nahi');
    expect(outOfRange.age.status).toBe('unsure');
    expect(v(outOfRange, 'sym')).toEqual([]);

    const negatedFirst = extract(custom, 'Symptoms Bukhar nahi, Dard hai');
    expect(v(negatedFirst, 'sym')).toEqual(['pain']);

    const preLabel = extract(custom, '35 umar, Visit date 2026-12-20', FIXED_TODAY);
    expect(v(preLabel, 'age')).toBe(35);
    expect(v(preLabel, 'dt')).toBe('2026-12-20');
    expect(fromIso('2026-12-20').getDate()).toBe(20);
  });
});

describe('confirmation', () => {
  it('understands haan / sahi hai and rejects corrections', () => {
    expect(isYes('haan')).toBe(true);
    expect(isYes('haan sahi hai')).toBe(true);
    expect(isYes('bilkul theek')).toBe(true);
    expect(isYes('nahi, BP 140')).toBe(false);
    expect(isYes('haan nahi')).toBe(false);
  });
});

describe('Phase 2: screen schema inference & target fill planning', () => {
  const MOCK_GOV_ANC_SCREEN: RawScreenField[] = [
    { targetId: '#csrf', inputType: 'hidden', name: '__RequestVerificationToken' },
    { targetId: '#pwd', inputType: 'password', label: 'Supervisor PIN' },
    { targetId: '#captcha', inputType: 'text', label: 'Enter Captcha *' },
    { targetId: '#ctl00_txtMotherName', tag: 'input', inputType: 'text', label: "Mother's Name *", name: 'ctl00$Main$txtMotherName' },
    {
      targetId: '#ddlVillage',
      tag: 'select',
      label: 'Select Village *',
      options: [
        { value: '', label: '-- Select --' },
        { value: '101', label: 'Rampur' },
        { value: '102', label: 'Belha' },
        { value: '103', label: 'Ramnagar' },
      ],
    },
    { targetId: '#txtMonths', tag: 'input', inputType: 'number', label: 'Months Pregnant *' },
    { targetId: '#txtSys', tag: 'input', inputType: 'number', label: 'Systolic BP (mmHg)' },
    { targetId: '#txtDia', tag: 'input', inputType: 'number', label: 'Diastolic BP (mmHg)' },
    { targetId: '#txtHb', tag: 'input', inputType: 'number', label: 'Haemoglobin (g/dL)' },
    {
      targetId: '#tdDose',
      tag: 'radio-group',
      label: 'TT / Td Dose',
      options: [
        { value: 'dose_1', label: '1st' },
        { value: 'dose_2', label: '2nd' },
        { value: 'dose_b', label: 'Booster' },
      ],
    },
    {
      targetId: '#signs',
      tag: 'checkbox-group',
      label: 'Danger Signs',
      options: [
        { value: 'bleeding', label: 'Bleeding' },
        { value: 'headache', label: 'Severe headache' },
        { value: 'swelling', label: 'Swelling' },
        { value: 'fever', label: 'Fever' },
      ],
    },
    { targetId: '#txtNextVisit', tag: 'input', inputType: 'text', label: 'Next Checkup Date', placeholder: 'DD/MM/YYYY' },
  ];

  it('filters unsafe controls, cleans labels, pairs split BP, and drops select placeholders', () => {
    const inferred = inferSchema(MOCK_GOV_ANC_SCREEN);
    expect(inferred.skipped.map((s) => s.targetId)).toEqual(['#csrf', '#pwd', '#captcha']);
    const labels = inferred.schema.fields.map((f) => f.label);
    expect(labels).toContain("Mother's Name");
    expect(labels).toContain('Village');
    expect(labels).toContain('BP');
    expect(labels).not.toContain('Systolic BP');
    const villageField = inferred.schema.fields.find((f) => f.label === 'Village');
    expect(villageField?.options).toEqual(['101', '102', '103']);
    expect(villageField?.optionLabels).toEqual(['Rampur', 'Belha', 'Ramnagar']);
  });

  it('fills an English external portal from one free-form Hinglish sentence', () => {
    const plan = planFill(
      MOCK_GOV_ANC_SCREEN,
      'Sunita Devi, Belha, saat mahine, BP ek sau tees by nabbe, Hb 6.5, Td dusra, sar dard aur sujan hai, agla checkup paanch December',
      { today: FIXED_TODAY },
    );

    expect(plan.confirm).toBe(false);
    expect(plan.risks).toEqual(['High BP', 'Severe anaemia (Hb below 7)', 'Danger sign reported']);
    const byTarget = Object.fromEntries(plan.actions.map((a) => [a.targetId, a]));

    expect(byTarget['#ctl00_txtMotherName'].value).toBe('Sunita Devi');
    expect(byTarget['#ddlVillage'].action).toBe('selectOption');
    expect(byTarget['#ddlVillage'].value).toBe('102');
    expect(byTarget['#ddlVillage'].optionLabel).toBe('Belha');
    expect(byTarget['#txtMonths'].value).toBe('7');
    expect(byTarget['#txtSys'].value).toBe('130');
    expect(byTarget['#txtDia'].value).toBe('90');
    expect(byTarget['#txtHb'].value).toBe('6.5');
    expect(byTarget['#tdDose'].value).toBe('dose_2');
    expect(byTarget['#signs'].action).toBe('setChecked');
    expect(byTarget['#signs'].value).toEqual(['headache', 'swelling']);
    expect(byTarget['#txtNextVisit'].value).toBe('05/12/2026');
    expect(plan.readBack).toContain('Sahi hai?');
  });

  it('handles voice corrections ("nahi, BP 140 by 90") without touching other fields', () => {
    const plan = planFill(MOCK_GOV_ANC_SCREEN, 'nahi, BP 140 by 90', { today: FIXED_TODAY });
    expect(plan.isCorrection).toBe(true);
    expect(plan.actions.map((a) => [a.targetId, a.value])).toEqual([
      ['#txtSys', '140'],
      ['#txtDia', '90'],
    ]);
    expect(plan.readBack).toContain('BP 140 by 90 kar diya.');
    expect(plan.readBack).toContain('Aur kuch?');
  });

  it('splits First/Last name, splits Day/Month/Year dates, and handles combobox + email + phone', () => {
    const portal: RawScreenField[] = [
      { targetId: '#fname', label: 'First Name' },
      { targetId: '#lname', label: 'Last Name' },
      { targetId: '#dob_d', tag: 'select', label: 'Day', options: [{ value: '03', label: '3' }, { value: '15', label: '15' }] },
      { targetId: '#dob_m', tag: 'select', label: 'Month', options: [{ value: '01', label: 'January' }, { value: '12', label: 'December' }] },
      { targetId: '#dob_y', tag: 'select', label: 'Year', options: [{ value: '2026', label: '2026' }, { value: '2027', label: '2027' }] },
      { targetId: '#scheme_cb', tag: 'combobox', label: 'Select Scheme', options: [{ value: 'pmk', label: 'PM-Kisan' }, { value: 'ujj', label: 'Ujjwala' }] },
      { targetId: '#phone', inputType: 'tel', label: 'Contact Number' },
      { targetId: '#mail', inputType: 'email', label: 'Email' },
    ];
    const plan = planFill(
      portal,
      'Naam Ramesh Kumar Sharma, date 3 January 2027, scheme PM-Kisan, 9876543210, ramesh@example.org',
      { today: FIXED_TODAY },
    );
    const byTarget = Object.fromEntries(plan.actions.map((a) => [a.targetId, a]));
    expect(byTarget['#fname'].value).toBe('Ramesh');
    expect(byTarget['#lname'].value).toBe('Kumar Sharma');
    expect(byTarget['#dob_d'].value).toBe('03');
    expect(byTarget['#dob_m'].value).toBe('01');
    expect(byTarget['#dob_y'].value).toBe('2027');
    expect(byTarget['#scheme_cb'].action).toBe('openAndSelect');
    expect(byTarget['#scheme_cb'].value).toBe('pmk');
    expect(byTarget['#phone'].value).toBe('9876543210');
    expect(byTarget['#mail'].value).toBe('ramesh@example.org');
  });

  it('does not guess into ambiguous multi-name portals and handles confirmation', () => {
    const multiName: RawScreenField[] = [
      { targetId: '#father', label: 'Father Name' },
      { targetId: '#mother', label: 'Mother Name' },
      { targetId: '#age', inputType: 'number', label: 'Age' },
    ];
    const plan = planFill(multiName, 'Age 26');
    expect(plan.actions.map((a) => a.targetId)).toEqual(['#age']);
    expect(plan.missing.map((m) => m.targetId)).toEqual(['#father', '#mother']);

    const confirmed = planFill(multiName, 'haan, sahi hai');
    expect(confirmed.confirm).toBe(true);
    expect(confirmed.actions).toEqual([]);
  });

  it('fills an English portal from Devanagari speech, handles partial/bad BP, and custom checkbox groups + gender', () => {
    const devPlan = planFill(
      MOCK_GOV_ANC_SCREEN,
      'सुनीता देवी, रामपुर, सात महीने, बीपी 130 बाय 90, एचबी 9.5, टीडी दूसरा, बुखार नहीं सिर दर्द है, अगला चेकअप 5 दिसंबर',
      { today: FIXED_TODAY },
    );
    const byT = Object.fromEntries(devPlan.actions.map((a) => [a.targetId, a]));
    expect(byT['#ctl00_txtMotherName'].value).toBe('सुनीता देवी');
    expect(byT['#ddlVillage'].value).toBe('101');
    expect(byT['#txtMonths'].value).toBe('7');
    expect(byT['#txtSys'].value).toBe('130');
    expect(byT['#txtDia'].value).toBe('90');
    expect(byT['#txtHb'].value).toBe('9.5');
    expect(byT['#tdDose'].value).toBe('dose_2');
    expect(byT['#signs'].value).toEqual(['headache']);
    expect(byT['#txtNextVisit'].value).toBe('05/12/2026');

    const partialBp = planFill(MOCK_GOV_ANC_SCREEN, 'nahi, BP 145');
    const bpT = Object.fromEntries(partialBp.actions.map((a) => [a.targetId, a]));
    expect(bpT['#txtSys'].value).toBe('145');
    expect(bpT['#txtSys'].status).toBe('unsure');
    expect(bpT['#txtDia'].action).toBe('highlightOnly');

    const schemePortal: RawScreenField[] = [
      { targetId: '#gender', tag: 'select', label: 'Gender', options: [{ value: 'M', label: 'Male' }, { value: 'F', label: 'Female' }] },
      { targetId: '#docs', tag: 'checkbox-group', label: 'Documents Submitted', options: [{ value: 'aadhaar', label: 'Aadhaar Card' }, { value: 'ration', label: 'Ration Card' }, { value: 'bank', label: 'Bank Passbook' }] },
      { targetId: '#dob', inputType: 'text', label: 'Date of Birth', placeholder: 'MM/DD/YYYY' },
    ];
    const schPlan = planFill(schemePortal, 'Gender mahila, Documents Aadhaar card aur Bank passbook, Ration card nahi, DOB 5 December 2026', { today: FIXED_TODAY });
    const sT = Object.fromEntries(schPlan.actions.map((a) => [a.targetId, a]));
    expect(sT['#gender'].value).toBe('F');
    expect(sT['#docs'].value).toEqual(['aadhaar', 'bank']);
    expect(sT['#dob'].value).toBe('12/05/2026');
  });

  it('handles STT quirks: Ram pur split, bates/over separators, double/triple/+91 digits, mera naam, dotted dates, ordinals, boolean, vitals and pincode/aadhaar', () => {
    const rAnc = extract(ANC, 'Mera naam Sunita Devi, Ram pur, BP 130 बटे 90, agla checkup pehli December', FIXED_TODAY);
    expect(v(rAnc, 'name')).toBe('Sunita Devi');
    expect(v(rAnc, 'village')).toBe('Rampur');
    expect(v(rAnc, 'bp')).toBe('130/90');
    expect(v(rAnc, 'next')).toBe('2026-12-01');

    const rBlk = extract(ANC, 'ब्लड प्रेशर 140 ओवर 90, agla checkup 2 saal baad', FIXED_TODAY);
    expect(v(rBlk, 'bp')).toBe('140/90');
    expect(v(rBlk, 'next')).toBe('2028-11-28');

    const opdPortal: RawScreenField[] = [
      { targetId: '#bpl', inputType: 'checkbox', label: 'BPL Card Holder' },
      { targetId: '#wt', inputType: 'number', label: 'Weight (kg)' },
      { targetId: '#temp', inputType: 'number', label: 'Temperature (F)' },
      { targetId: '#spo2', inputType: 'number', label: 'SpO2 (%)' },
      { targetId: '#pin', label: 'PIN Code' },
      { targetId: '#uid', label: 'Aadhaar Number' },
      { targetId: '#mob', inputType: 'tel', label: 'Mobile' },
      { targetId: '#dt', label: 'Visit Date' },
    ];
    const opdPlan = planFill(
      opdPortal,
      'BPL haan, Weight 54, Temp 101.6, SpO2 91, PIN 226001, Aadhaar 1234 5678 9012, Mobile +91 98765 43210, Visit Date 15.12.2026',
      { today: FIXED_TODAY },
    );
    const byO = Object.fromEntries(opdPlan.actions.map((a) => [a.targetId, a]));
    expect(byO['#bpl'].action).toBe('setChecked');
    expect(byO['#bpl'].value).toBe(true);
    expect(byO['#wt'].value).toBe('54');
    expect(byO['#temp'].value).toBe('101.6');
    expect(byO['#spo2'].value).toBe('91');
    expect(byO['#pin'].value).toBe('226001');
    expect(byO['#uid'].value).toBe('123456789012');
    expect(byO['#mob'].value).toBe('9876543210');
    expect(byO['#dt'].value).toBe('2026-12-15');
    expect(opdPlan.risks).toEqual(['High fever (temp 100.4°F+)', 'Low oxygen (SpO2 below 94%)']);

    const dblPhone = planFill(
      [{ targetId: '#mob', inputType: 'tel', label: 'Mobile' }],
      'double nau aath saat chhe paanch chaar teen do ek',
    );
    expect(dblPhone.actions[0].value).toBe('9987654321');
  });

  it('guards ATM PIN vs PIN Code, boolean flips, Bloodpressure/Ram nagar joins, phone isolation, and multi-name pediatric OPD', () => {
    const secPortal: RawScreenField[] = [
      { targetId: '#bpl', inputType: 'checkbox', label: 'BPL Card Holder' },
      { targetId: '#consent', inputType: 'checkbox', label: 'Patient Consent' },
      { targetId: '#pin', label: 'PIN Code' },
      { targetId: '#atm_pin', label: 'ATM PIN' },
      { targetId: '#mob', inputType: 'tel', label: 'Mobile' },
    ];
    const inf = inferSchema(secPortal);
    expect(inf.skipped).toEqual([{ targetId: '#atm_pin', reason: 'sensitive-or-captcha' }]);

    const flipFalse = planFill(secPortal, 'BPL haan nahi, PIN 226001, Mobile 09876543210');
    const fMap = Object.fromEntries(flipFalse.actions.map((a) => [a.targetId, a]));
    expect(fMap['#bpl'].value).toBe(false);
    expect(fMap['#pin'].value).toBe('226001');
    expect(fMap['#mob'].value).toBe('9876543210');
    expect(flipFalse.missing.some((m) => m.targetId === '#consent')).toBe(true);

    const flipTrue = planFill(secPortal, 'BPL nahi, haan, Mobile double 9 triple 0 1 2 3 4 5');
    const tMap = Object.fromEntries(flipTrue.actions.map((a) => [a.targetId, a]));
    expect(tMap['#bpl'].value).toBe(true);
    expect(tMap['#mob'].value).toBe('9900012345');

    const iso = planFill(
      [{ targetId: '#months', inputType: 'number', label: 'Months Pregnant' }, { targetId: '#mob', inputType: 'tel', label: 'Mobile' }],
      '32 mahine, 98765432',
    );
    expect(Object.fromEntries(iso.actions.map((a) => [a.targetId, a.value]))['#months']).toBe('32');
    expect(iso.missing.some((m) => m.targetId === '#mob')).toBe(true);

    const rMixed = extract(ANC, 'Mera naam Sita Devi, Ram nagar, saat mahine, Bloodpressure 128 by 84, Hb saadhe saat, 30 टैबलेट, टीका पहला, कोई दिक्कत नहीं, अगला चेकअप पहली दिसंबर', FIXED_TODAY);
    expect(v(rMixed, 'village')).toBe('Ramnagar');
    expect(v(rMixed, 'bp')).toBe('128/84');
    expect(v(rMixed, 'hb')).toBe(7.5);
    expect(v(rMixed, 'ifa')).toBe(30);
    expect(v(rMixed, 'td')).toBe('1st');
    expect(v(rMixed, 'next')).toBe('2026-12-01');

    const pedPortal: RawScreenField[] = [
      { targetId: '#child', label: 'Child Name' },
      { targetId: '#mother', label: 'Mother Name' },
      { targetId: '#wt', inputType: 'number', label: 'Weight (kg)' },
      { targetId: '#consent', inputType: 'checkbox', label: 'Consent' },
    ];
    const pedPlan = planFill(pedPortal, 'Child Name Aarav Sharma, Mother Name Priya Sharma, Weight 11.5, Consent haan');
    const pMap = Object.fromEntries(pedPlan.actions.map((a) => [a.targetId, a.value]));
    expect(pMap['#child']).toBe('Aarav Sharma');
    expect(pMap['#mother']).toBe('Priya Sharma');
    expect(pMap['#wt']).toBe('11.5');
    expect(pMap['#consent']).toBe(true);
  });
});
