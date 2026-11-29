import { describe, it, expect } from 'vitest';
import {
  buildQueue, FMSG, focusOf, IDLE, isActive, next, problemOf, problemSummary, questionFor,
  type FollowEvent, type FollowState, type Step,
} from '../src/logic/followup';
import type { FormField, FormSchema, FormStatus, FormValues, Op } from '../src/types';
import anc from '../../server/forms/anc-visit.json';
import scheme from '../../server/forms/scheme-application.json';

const ANC = anc as FormSchema;
const SCHEME = scheme as FormSchema;
const F = (form: FormSchema, id: string) => form.fields.find((f) => f.id === id)! as FormField;

// What the form shows after "Sunita Devi Belah BP 130" (engine: village unsure Belah -> Belha, BP lower number missing)
const sunita = (): { values: FormValues; status: FormStatus } => ({
  values: { name: 'Sunita Devi', village: 'Belha', bp: '130/' },
  status: {
    name: { status: 'ok' }, village: { status: 'unsure', note: 'Heard "Belah" – is it Belha?' },
    months: { status: 'missing' }, bp: { status: 'unsure', note: 'Lower BP number not heard' }, hb: { status: 'missing' },
    ifa: { status: 'missing' }, td: { status: 'missing' }, next: { status: 'missing' }, signs: { status: 'missing' },
  },
});
const complete = (): { values: FormValues; status: FormStatus } => ({
  values: { name: 'Sunita Devi', village: 'Rampur', months: '7', bp: '130/90', hb: '10', signs: [] },
  status: {
    name: { status: 'ok' }, village: { status: 'ok' }, months: { status: 'ok' }, bp: { status: 'ok' }, hb: { status: 'ok' },
    ifa: { status: 'missing' }, td: { status: 'missing' }, next: { status: 'missing' }, signs: { status: 'ok' },
  },
});

const ev = (form: FormSchema, s: { values: FormValues; status: FormStatus }, e: Partial<FollowEvent> = {}): FollowEvent =>
  ({ form, values: s.values, status: s.status, ops: [], got: [], fresh: false, prefix: '', ...e });
const ops = (...o: Op['op'][]) => o.map((op) => ({ op })) as Op[];
/** Apply a step's status patch, like App does. */
const patched = (s: { values: FormValues; status: FormStatus }, step: Step) => ({ values: s.values, status: { ...s.status, ...step.patch } });

describe('problemOf', () => {
  it('missing only for required fields; optional empty fields are fine', () => {
    expect(problemOf(F(ANC, 'months'), undefined, { status: 'missing' })).toBe('missing');
    expect(problemOf(F(ANC, 'ifa'), undefined, { status: 'missing' })).toBeNull();
  });
  it('BP with no lower number is unsure', () => {
    expect(problemOf(F(ANC, 'bp'), '130/', { status: 'unsure' })).toBe('unsure');
  });
  it('invalid: not an option, bad date, wrong phone length, out of range', () => {
    expect(problemOf(F(SCHEME, 'village'), 'Delhi', { status: 'ok' })).toBe('invalid');
    expect(problemOf(F(SCHEME, 'date'), '', { status: 'unsure' })).toBe('invalid');
    expect(problemOf(F(SCHEME, 'mobile'), '98765', { status: 'unsure' })).toBe('invalid');
    expect(problemOf(F(ANC, 'months'), '12', { status: 'unsure' })).toBe('invalid');
  });
  it('checkboxes: "koi nahi" is an answer, not mentioned is missing', () => {
    expect(problemOf(F(ANC, 'signs'), [], { status: 'ok' })).toBeNull();
    expect(problemOf(F(ANC, 'signs'), undefined, { status: 'missing' })).toBe('missing');
  });
});

describe('buildQueue', () => {
  it('"Sunita Devi Belah BP 130": unsure village, then months, BP, Hb in form order; danger signs last', () => {
    const s = sunita();
    expect(buildQueue(ANC, s.values, s.status)).toEqual(['village', 'months', 'bp', 'hb', 'signs']);
  });
  it('a complete form needs no questions', () => {
    const s = complete();
    expect(buildQueue(ANC, s.values, s.status)).toEqual([]);
  });
});

describe('questionFor', () => {
  it('reads the options when there are 5 or fewer', () => {
    expect(questionFor(F(ANC, 'village'), '', { status: 'missing' })).toBe('Gaon kaunsa hai? Rampur, Ramnagar, Belha, Sirsa ya Dhanpur?');
  });
  it('asks openly when there are more than 5 options', () => {
    const many: FormField = { id: 'district', label: 'Zila', type: 'dropdown', options: ['A', 'B', 'C', 'D', 'E', 'F'] };
    expect(questionFor(many, '', undefined)).toBe('Zila kya hai?');
  });
  it('confirms the guess when unsure', () => {
    expect(questionFor(F(ANC, 'village'), 'Belha', { status: 'unsure' })).toBe('Gaon Belha suna. Sahi hai?');
  });
  it('asks for the lower BP number', () => {
    expect(questionFor(F(ANC, 'bp'), '130/', { status: 'unsure' })).toBe('BP 130 suna. Neeche wala kitna hai?');
  });
  it('number, date, text, checkboxes', () => {
    expect(questionFor(F(ANC, 'bp'), '', { status: 'missing' })).toBe('BP kitna hai?');
    expect(questionFor(F(ANC, 'hb'), '', { status: 'missing' })).toBe('Hb kitna hai?');
    expect(questionFor(F(ANC, 'next'), '', { status: 'missing' })).toBe('Agla checkup kab hai?');
    expect(questionFor(F(ANC, 'name'), '', { status: 'missing' })).toBe('Mahila ka naam kya hai?');
    expect(questionFor(F(ANC, 'signs'), undefined, { status: 'missing' }))
      .toBe('Koi khatre ka lakshan? Khoon aana, tez sar dard, sujan, bukhar, ya koi nahi?');
  });
  it('"open" mode ignores the guess', () => {
    expect(questionFor(F(ANC, 'village'), 'Belha', { status: 'unsure' }, 'open')).toMatch(/^Gaon kaunsa hai\?/);
  });
  it('a value that is out of range is named, then asked again', () => {
    expect(questionFor(F(ANC, 'hb'), '25', { status: 'unsure' })).toBe('Hb 25 sahi nahi lagta. Hb kitna hai?');
  });
});

describe('problemSummary: all problems in one reply', () => {
  it('"Sunita Devi Belah BP 130": guess first, then the next problem in form order; more than 2 -> "Baaki screen par"', () => {
    const s = sunita();
    const r = problemSummary(ANC, s.values, s.status, buildQueue(ANC, s.values, s.status));
    expect(r.say).toBe('Gaon Belha suna, sahi hai? Garbh ke mahine nahi mila. Baaki screen par dekhiye.');
    expect(r.guesses).toEqual(['village']);
  });
  it('4 or fewer problems are all said; one missing field is "nahi mila", checkboxes are "bhi bataiye"', () => {
    const s = sunita();
    expect(problemSummary(ANC, s.values, s.status, ['months', 'signs']).say).toBe('Garbh ke mahine nahi mila. Khatre ke lakshan bhi bataiye.');
  });
  it('several guesses are confirmed together', () => {
    const values = { name: 'Sunita', village: 'Belha' };
    const status: FormStatus = { name: { status: 'unsure' }, village: { status: 'unsure' } };
    const r = problemSummary(ANC, values, status, ['name', 'village']);
    expect(r.say).toBe('Mahila ka naam Sunita aur Gaon Belha suna, sahi hai?');
    expect(r.guesses).toEqual(['name', 'village']);
  });
  it('a bad value is named; a value not understood says so', () => {
    const values = { mobile: '98765', date: '' };
    const status: FormStatus = { mobile: { status: 'unsure' }, date: { status: 'unsure' } };
    const r = problemSummary(SCHEME, values, status, ['mobile', 'date']);
    expect(r.say).toMatch(/98765 sahi nahi lagta\./);
    expect(r.say).toMatch(/samajh nahi aaya\./);
    expect(r.guesses).toEqual([]);
  });
});

describe('review conversation', () => {
  type Form = { values: FormValues; status: FormStatus };
  const first = () => next(IDLE, ev(ANC, sunita(), { fresh: true, prefix: 'Sunita Devi.', got: ['name', 'village', 'bp'] }));
  // the form after "BP 130 by 90, saat mahine, Hb 9, koi lakshan nahi" (village still the guess Belha)
  const fixed = (): Form => {
    const s = sunita();
    return {
      values: { ...s.values, bp: '130/90', months: '7', hb: '9', signs: [] },
      status: { ...s.status, bp: { status: 'ok' }, months: { status: 'ok' }, hb: { status: 'ok' }, signs: { status: 'ok' } },
    };
  };
  const correction = { got: ['bp', 'months', 'hb', 'signs'], prefix: 'BP 130 by 90. 7 mahine. Hb 9 kar diya.' };

  it('one sentence fills the form; the first problems are said, ALL are highlighted, and the mic opens', () => {
    const st = first();
    expect(st.say).toBe('Sunita Devi. Gaon Belha suna, sahi hai? Garbh ke mahine nahi mila. Baaki screen par dekhiye.');
    expect(st.marks).toEqual(['village', 'months', 'bp', 'hb', 'signs']);
    expect(st.listen).toBe(true);
    expect(st.state.kind).toBe('reviewing');
    expect(focusOf(st.state)).toBeUndefined();          // several problems: no short answers
  });

  it('a perfect sentence goes straight to "Sahi hai?"', () => {
    const st = next(IDLE, ev(ANC, complete(), { fresh: true, prefix: 'Sunita Devi, Rampur. 7 mahine.' }));
    expect(st.say).toBe('Sunita Devi, Rampur. 7 mahine. Sahi hai?');
    expect(st.marks).toEqual([]);
    expect(st.state.final).toBe(true);
  });

  it('one correction sentence fixes many fields; only what is still wrong is named', () => {
    const st = next(first().state, ev(ANC, fixed(), correction));
    expect(st.say).toBe('BP 130 by 90. 7 mahine. Hb 9 kar diya. Gaon Belha suna. Sahi hai?');
    expect(st.marks).toEqual(['village']);
    expect(focusOf(st.state)).toBe('village');          // one problem left: "Rampur" alone fills it
  });

  it('"haan, <correction>" accepts the guesses read out AND applies the correction', () => {
    const st = next(first().state, ev(ANC, fixed(), { ...correction, ops: ops('confirm'), risk: 'Dhyan dein: High BP.' }));
    expect(st.patch).toEqual({ village: { status: 'ok' } });
    expect(st.say).toBe('BP 130 by 90. 7 mahine. Hb 9 kar diya. Dhyan dein: High BP. Sab bhar gaya. Sahi hai?');
    expect(st.state.final).toBe(true);
  });

  it('a plain "haan" accepts the guesses and names the rest again', () => {
    const st = next(first().state, ev(ANC, sunita(), { ops: ops('confirm') }));
    expect(st.patch).toEqual({ village: { status: 'ok' } });
    expect(st.say).toBe('BP 130 suna, neeche wala number nahi mila. Garbh ke mahine nahi mila. Baaki screen par dekhiye.');
    expect(st.state.misses).toBe(0);
  });

  it('"haan" never accepts a guess the same sentence replaced', () => {
    const s = sunita();
    const after = { values: { ...s.values, village: 'Sirsa' }, status: { ...s.status, village: { status: 'unsure' as const } } };
    const st = next(first().state, ev(ANC, after, { ops: ops('confirm'), got: ['village'] }));
    expect(st.patch).toBeUndefined();
  });

  it('one problem left: its own question; "nahi" to the guess reads the options', () => {
    const one = next(first().state, ev(ANC, fixed(), correction));
    const st = next(one.state, ev(ANC, fixed(), { ops: ops('reject') }));
    expect(st.say).toBe('Gaon kaunsa hai? Rampur, Ramnagar, Belha, Sirsa ya Dhanpur?');
    expect(st.state.mode).toBe('open');
    expect(st.state.guesses).toEqual([]);              // "haan" now has nothing to accept
  });

  it('several problems and a plain "nahi": asks what to change', () => {
    const st = next(first().state, ev(ANC, sunita(), { ops: ops('reject') }));
    expect(st.say).toBe(FMSG.whatToChange);
    expect(st.listen).toBe(true);
  });

  it('nothing understood: "Samajh nahi aaya" and the list again; twice in a row -> hand filling, stop', () => {
    const a = next(first().state, ev(ANC, sunita()));
    expect(a.say).toMatch(/^Samajh nahi aaya\. Gaon Belha suna/);
    expect(a.state.misses).toBe(1);
    const b = next(a.state, ev(ANC, sunita()));
    expect(b.say).toBe('Samajh nahi aaya. Baaki haath se bhar dijiye.');
    expect(b.state.kind).toBe('paused');
    expect(b.listen).toBe(false);
    expect(b.state.hand).toEqual(['village', 'months', 'bp', 'hb', 'signs']);
    expect(b.patch?.hb).toEqual({ status: 'unsure', note: FMSG.handNote });
  });

  it('a correction in between resets the count', () => {
    const a = next(first().state, ev(ANC, sunita()));
    const s = sunita();
    const withHb = { values: { ...s.values, hb: '9' }, status: { ...s.status, hb: { status: 'ok' as const } } };
    const b = next(a.state, ev(ANC, withHb, { got: ['hb'], prefix: 'Hb 9 kar diya.' }));
    expect(b.state.misses).toBe(0);
    expect(next(b.state, ev(ANC, withHb)).state.kind).toBe('reviewing');
  });

  it('hand-fill fields fixed later leave the list; the rest are named in the final reply', () => {
    const a = next(first().state, ev(ANC, sunita()));
    const b = next(a.state, ev(ANC, sunita()));
    const f = fixed();
    const c = next(b.state, ev(ANC, { values: f.values, status: { ...f.status, village: { status: 'unsure', note: FMSG.handNote } } }, correction));
    expect(c.say).toBe('BP 130 by 90. 7 mahine. Hb 9 kar diya. Gaon haath se bhariye. Sahi hai?');
    expect(c.state.hand).toEqual(['village']);
  });

  it('"haan" to the final "Sahi hai?" ends without submitting; the user presses Submit', () => {
    const st = next(IDLE, ev(ANC, complete(), { fresh: true }));
    const done = next(st.state, ev(ANC, complete(), { ops: ops('confirm') }));
    expect(done.say).toBe(FMSG.confirmed);
    expect(done.state.kind).toBe('done');
    expect(done.listen).toBe(false);
    expect(isActive(done.state)).toBe(false);
  });

  it('a correction after "Sahi hai?" is read back and "Sahi hai?" is asked again', () => {
    const st = next(IDLE, ev(ANC, complete(), { fresh: true }));
    const c = complete();
    const again = next(st.state, ev(ANC, { ...c, values: { ...c.values, hb: '11' } }, { got: ['hb'], prefix: 'Hb 11 kar diya.' }));
    expect(again.say).toBe('Hb 11 kar diya. Sahi hai?');
    expect(again.state.final).toBe(true);
  });

  it('"ruko" stops and leaves the form alone; a later correction carries on', () => {
    const stop = next(first().state, ev(ANC, sunita(), { ops: ops('stop') }));
    expect(stop.say).toBe(FMSG.stopped);
    expect(stop.patch).toBeUndefined();
    expect(stop.listen).toBe(false);
    const on = next(stop.state, ev(ANC, fixed(), correction));
    expect(on.state.kind).toBe('reviewing');
    expect(on.say).toMatch(/Gaon Belha suna\. Sahi hai\?$/);
  });

  it('bare "clear karo" asks first: "haan" clears, "nahi" names the problems again', () => {
    const ask = next(first().state, ev(ANC, sunita(), { ops: [{ op: 'ask_clear' }] }));
    expect(ask.say).toBe(FMSG.askClear);
    expect(next(ask.state, ev(ANC, sunita(), { ops: ops('confirm') })).effect).toBe('clear_all');
    const no = next(ask.state, ev(ANC, sunita(), { ops: ops('reject') }));
    expect(no.say).toMatch(/^Theek hai, clear nahi kiya\. Gaon Belha suna/);
    expect(no.effect).toBeUndefined();
  });

  it('Problem 1: clear-all resets; undo while idle reviews the restored form (never a fresh fill)', () => {
    const cleared = next(first().state, ev(ANC, { values: {}, status: {} }, { ops: [{ op: 'clear_all' }], prefix: 'Sab clear kar diya. Ab phir se boliye.' }));
    expect(cleared.state).toEqual(IDLE);
    const undo = next(cleared.state, ev(ANC, sunita(), { ops: [{ op: 'undo' }], prefix: 'Pichla badlav wapas kar diya.' }));
    expect(undo.state.kind).toBe('reviewing');
    expect(undo.say).toMatch(/^Pichla badlav wapas kar diya\. Gaon Belha suna/);
  });

  it('never submits: no step anywhere asks for a submit', () => {
    let s: FollowState = IDLE;
    let form: Form = sunita();
    const said: string[] = [];
    const events: Partial<FollowEvent>[] = [
      { fresh: true, got: ['name', 'village', 'bp'] }, { ops: ops('confirm') }, {}, { ops: ops('reject') },
      { ops: [{ op: 'ask_clear' }] }, { ops: ops('reject') }, { ops: ops('stop') }, { ops: ops('confirm') },
    ];
    for (const e of events) {
      const st: Step = next(s, ev(ANC, form, e));
      form = patched(form, st);
      s = st.state;
      said.push(st.say);
      expect(Object.keys(st)).not.toContain('submit');
      expect(st.effect === undefined || st.effect === 'clear_all').toBe(true);
    }
    expect(said.join(' ')).not.toMatch(/submit kar diya/i);
  });
});

describe('close options are offered, not guessed', () => {
  // "Sunita Devi Ranpur": the engine guesses Rampur, Dhanpur is nearly as close
  const ranpur = () => ({
    values: { name: 'Sunita Devi', village: 'Rampur' } as FormValues,
    status: { name: { status: 'ok' }, village: { status: 'unsure', note: 'Heard "Ranpur"', alts: ['Dhanpur'] } } as FormStatus,
  });

  it('asks which one', () => {
    const s = ranpur();
    expect(questionFor(F(ANC, 'village'), 'Rampur', s.status.village)).toBe('Gaon Rampur ya Dhanpur?');
    expect(problemSummary(ANC, s.values, s.status, ['village']).say).toBe('Gaon Rampur ya Dhanpur?');
  });

  it('a plain "haan" does not pick one', () => {
    const s = ranpur();
    expect(problemSummary(ANC, s.values, s.status, ['village']).guesses).toEqual([]);
    const only = { values: s.values, status: { ...s.status, months: { status: 'ok' as const }, bp: { status: 'ok' as const }, hb: { status: 'ok' as const }, signs: { status: 'ok' as const } } };
    only.values = { ...only.values, months: '7', bp: '120/80', hb: '11', signs: [] };
    const asked = next(IDLE, ev(ANC, only, { got: ['name', 'village', 'months', 'bp', 'hb', 'signs'], fresh: true }));
    expect(asked.say).toBe('Gaon Rampur ya Dhanpur?');
    const yes = next(asked.state, ev(ANC, only, { ops: ops('confirm') }));
    expect(yes.patch?.village).toBeUndefined();          // still unsure
    expect(yes.say).toMatch(/Gaon Rampur ya Dhanpur\?$/);
  });
});
