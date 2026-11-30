import { dateAt, fmtDate, isoDate } from './dates';
import {
  afterLastNeg,
  corrected,
  kwAt,
  matchOptAt,
  matchOptionCorrected,
  numNear,
  phraseMatchAt,
  skip,
  type OptionItem,
} from './matcher';
import { FILLER, K, NEG, norm, PRE_NEG, S, tokenize, YES, type Token } from './normalize';
import { extractPhoneDigits, numberAt } from './numbers';

export type FieldStatus = 'ok' | 'unsure' | 'missing';
export interface FieldResult {
  value: unknown;
  status: FieldStatus;
  note?: string;
  label?: string;
  sys?: number;
  dia?: number | null;
}
export interface FormField {
  id: string;
  label: string;
  type: string;
  options?: string[];
  optionLabels?: string[];
  syn?: string[];
  min?: number;
  max?: number;
}
export interface FormSchema {
  id: string;
  title: string;
  subtitle?: string;
  engine?: 'anc' | 'generic';
  fields: FormField[];
}

export const ANC_SYN = {
  months: ['mahine', 'mahina', 'mahinon', 'mahinwa', 'month', 'months', 'maah'],
  bp: ['bp', 'bipi', 'bi pi', 'b p', 'blood pressure', 'blad presar'],
  hb: ['hb', 'echbi', 'ech bi', 'h b', 'hemoglobin', 'himoglobin', 'haemoglobin'],
  ifa: ['ifa', 'i f a', 'ayaran', 'iron', 'ayran'],
  goli: ['goli', 'goliyan', 'goliya', 'tablet', 'tablets', 'taiblet', 'taiblets', 'dawai', 'dawa'],
  td: ['td', 'tidi', 'ti di', 't d', 'tt', 'tika', 'teeka', 'injection', 'injeksn', 'injekshan', 'sui', 'suiya', 'vaiksin', 'tikakaran'],
  next: ['agla checkup', 'agli checkup', 'agla chekap', 'agli chekap', 'agla', 'agli', 'agle', 'next visit', 'next checkup', 'next', 'checkup', 'chekap'],
};

export const ANC = {
  villages: [
    { label: 'Rampur' },
    { label: 'Ramnagar' },
    { label: 'Belha' },
    { label: 'Sirsa' },
    { label: 'Dhanpur' },
  ] as OptionItem[],
  kw: {
    months: K(ANC_SYN.months),
    bp: K(ANC_SYN.bp),
    hb: K(ANC_SYN.hb),
    ifa: K(ANC_SYN.ifa),
    goli: K(ANC_SYN.goli),
    td: K(ANC_SYN.td),
    next: K(ANC_SYN.next),
  },
  dose: [
    { label: '1st', syn: ['pehla', 'pahla', 'pahala', 'pahile', 'pahilka', 'pahilki', 'pehilka', 'first', '1st'] },
    { label: '2nd', syn: ['dusra', 'doosra', 'dusara', 'dusri', 'dusar', 'dusarka', 'second', '2nd'] },
    { label: 'Booster', syn: ['booster', 'bustar', 'tisra', 'teesra'] },
  ] as OptionItem[],
  signs: [
    { id: 'bleeding', label: 'Bleeding', syn: ['bleeding', 'khoon aa', 'khoon beh', 'khoon jaana', 'rakt srav'] },
    { id: 'headache', label: 'Severe headache', syn: ['sar dard', 'sir dard', 'sardard', 'sirdard', 'headache', 'sar me dard', 'sir me dard', 'matha dard'] },
    { id: 'swelling', label: 'Swelling', syn: ['sujan', 'soojan', 'swelling', 'pair suje', 'hath pair suj'] },
    { id: 'fever', label: 'Fever', syn: ['bukhar', 'bukhaar', 'fever', 'taap', 'jar'] },
  ],
  noProblem: K([
    'koi dikkat nahi', 'koi dikkat nahin', 'kono dikkat naikhe', 'kuch dikkat nahi',
    'koi problem nahi', 'no problem', 'no problems', 'sab theek', 'sab normal', 'koi taklif nahi',
  ]),
};

const NAME_SKIP = S(['naam', 'nam', 'name', 'mahila', 'patient', 'beneficiary', 'labharthi', 'mera', 'meri', 'hamar', 'hamra', 'unka', 'unki', 'iska', 'uski']);
const NAME_LABEL = K(['mahila ka naam', 'patient name', 'naam', 'nam', 'name']);
const NAME_STOP = S(['gaon', 'village', 'gram', 'garbh', 'umar', 'age', 'ji']);
const IFA_EXTRA = new Set([...ANC.kw.ifa, ...ANC.kw.goli].flat());
const SEP = S(['by', 'bay', 'ba', 'bate', 'batta', 'bata', '/', 'upon', 'apon', 'over', 'ovar', 'oblik', 'oblique', 'baje']);
const BOOL_TRUE = S([...YES, 'true', 'checked', 'tick', 'hai', 'ha']);
const BOOL_FALSE = S([...NEG, 'false', 'unchecked', 'untick']);
const NONE_CHECK = K(['koi nahi', 'koi nahin', 'kuch nahi', 'kono naikhe', 'none', 'nothing', 'nil']);

export function bpParse(T2: Token[], j: number): { value: [number, number | null]; end: number } | null {
  const a = numberAt(T2, j);
  if (!a) return null;
  let k = a.end;
  if (T2[k] && SEP.has(T2[k].n)) k++;
  const b = numberAt(T2, k);
  return b ? { value: [a.value, b.value], end: b.end } : { value: [a.value, null], end: a.end };
}

export function formatBp(s: number, d: number | null): FieldResult {
  const inRange = s >= 70 && s <= 250 && (d == null || (d >= 40 && d <= 150));
  const status: FieldStatus = inRange && d != null ? 'ok' : 'unsure';
  const note = !inRange
    ? `BP ${s}/${d ?? '?'} is unusual – please confirm`
    : d == null ? 'Lower BP number not heard' : '';
  return { value: d == null ? `${s}/?` : `${s}/${d}`, status, note, sys: s, dia: d };
}

export function isNegatedInClause(T: Token[], start: number, end: number): boolean {
  const isSep = (w: string) => w === ',' || w === norm('aur') || w === 'and';
  const next = T.slice(end, end + 3).map((t) => t.n);
  const stop = next.findIndex(isSep);
  if ((stop < 0 ? next : next.slice(0, stop)).some((w) => NEG.has(w))) return true;
  const prev = T.slice(Math.max(0, start - 2), start).map((t) => t.n);
  const prevSep = Math.max(prev.lastIndexOf(','), prev.lastIndexOf(norm('aur')), prev.lastIndexOf('and'));
  return (prevSep < 0 ? prev : prev.slice(prevSep + 1)).some((w) => PRE_NEG.has(w));
}

function formatName(tokens: Token[]): string {
  return tokens
    .map((t) => (/^[a-z]/i.test(t.o) ? t.o[0].toUpperCase() + t.o.slice(1).toLowerCase() : t.o))
    .join(' ');
}

function ancSchemaOptions(form: FormSchema | undefined, id: string, fallback: OptionItem[]): OptionItem[] {
  const field = form?.fields.find((f) => f.id === id);
  if (!field?.options?.length) return fallback;
  const byId = new Map(fallback.map((o) => [o.label.toLowerCase(), o.syn || []]));
  return field.options.map((opt, idx) => {
    const label = field.optionLabels?.[idx];
    const syn = [...(byId.get(opt.toLowerCase()) || [])];
    if (label && label !== opt) syn.push(label);
    return { label: opt, syn: syn.length ? syn : undefined };
  });
}

export function extractANC(text: string, today = new Date(), form?: FormSchema): Record<string, FieldResult> {
  const T = tokenize(text);
  const f: Record<string, FieldResult> = {};
  const set = (k: string, value: unknown, status: FieldStatus, note = '') => (f[k] = { value, status, note });
  const anyKw = (i: number) => Object.values(ANC.kw).some((k) => kwAt(T, i, k) > 0);

  const villages = ancSchemaOptions(form, 'village', ANC.villages);
  const vil = matchOptionCorrected(T, 0, T.length, villages);
  if (vil) {
    set('village', vil.option, vil.exact ? 'ok' : 'unsure', vil.exact ? '' : `Heard "${T[vil.start].o}" – is it ${vil.option}?`);
  }

  // Name: words at the start (or after an explicit "naam" cue) until a village, number, stop cue, or keyword.
  const isVillageAt = (idx: number) => villages.some((opt) => matchOptAt(T, idx, T.length, opt) !== null);
  const collectName = (from: number): Token[] => {
    const toks: Token[] = [];
    for (let i = from; i < T.length && toks.length < 4; i++) {
      if ((vil && i >= vil.start && i < vil.end) || isVillageAt(i)) break;
      if (T[i].n === ',') { if (toks.length) break; continue; }
      if (numberAt(T, i) || anyKw(i)) break;
      if (NAME_STOP.has(T[i].n)) { if (toks.length) break; continue; }
      if (NEG.has(T[i].n)) { if (toks.length) break; continue; }
      if (!toks.length && (NAME_SKIP.has(T[i].n) || FILLER.has(T[i].n))) continue;
      toks.push(T[i]);
    }
    return toks;
  };
  let nameToks = collectName(0);
  if (!nameToks.length) {
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, NAME_LABEL);
      if (L) {
        nameToks = collectName(i + L);
        if (nameToks.length) break;
      }
    }
  }
  if (nameToks.length) {
    set('name', formatName(nameToks), nameToks.length >= 2 ? 'ok' : 'unsure', nameToks.length < 2 ? 'Only one name heard' : '');
  }

  // Months pregnant
  const monthsField = form?.fields.find((fd) => fd.id === 'months');
  const minMonths = monthsField?.min ?? 1, maxMonths = monthsField?.max ?? 9;
  for (let i = 0; i < T.length; i++) {
    const L = kwAt(T, i, ANC.kw.months);
    if (!L) continue;
    let q = null;
    let corrFrom = i + L;
    for (let s = Math.max(0, i - 3); s < i; s++) {
      const x = numberAt(T, s);
      if (x && x.end === i) { q = x; break; }
    }
    if (!q) {
      q = numberAt(T, skip(T, i + L));
      if (q) corrFrom = q.end;
    }
    if (q) {
      q = corrected(T, corrFrom, numberAt) || q;
      const valid = q.value >= minMonths && q.value <= maxMonths;
      set('months', q.value, valid ? 'ok' : 'unsure', valid ? '' : `Should be ${minMonths} to ${maxMonths}`);
    }
  }

  // BP: "<upper> by <lower>"
  for (let i = 0; i < T.length; i++) {
    const L = kwAt(T, i, ANC.kw.bp);
    if (!L) continue;
    let v = bpParse(T, skip(T, i + L));
    if (!v) continue;
    v = corrected(T, v.end, bpParse) || v;
    f.bp = formatBp(v.value[0], v.value[1]);
  }

  // Hb
  const hbField = form?.fields.find((fd) => fd.id === 'hb');
  const minHb = hbField?.min ?? 3, maxHb = hbField?.max ?? 18;
  const hb = numNear(T, ANC.kw.hb);
  if (hb) {
    const valid = hb.value >= minHb && hb.value <= maxHb;
    set('hb', hb.value, valid ? 'ok' : 'unsure', valid ? '' : `Hb should be ${minHb} to ${maxHb}`);
  }

  // IFA tablets
  const ifa = numNear(T, ANC.kw.ifa, IFA_EXTRA) || numNear(T, ANC.kw.goli, IFA_EXTRA);
  if (ifa) set('ifa', ifa.value, ifa.value <= 200 ? 'ok' : 'unsure', ifa.value > 200 ? 'Very high count – confirm' : '');

  // Td dose
  const doses = ancSchemaOptions(form, 'td', ANC.dose);
  for (let i = 0; i < T.length; i++) {
    const L = kwAt(T, i, ANC.kw.td);
    if (!L) continue;
    const m = matchOptionCorrected(T, Math.max(0, i - 2), Math.min(T.length, i + L + 6), doses);
    if (m) set('td', m.option, m.exact ? 'ok' : 'unsure', m.exact ? '' : `Heard "${T[m.start].o}" – confirm dose`);
  }

  // Danger signs (honors later corrections over earlier "koi dikkat nahi")
  let lastNoProb = -1;
  for (const k of ANC.noProblem) {
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, [k]);
      if (L) lastNoProb = Math.max(lastNoProb, i + L);
    }
  }
  const signs: string[] = [];
  let lastSignPos = -1;
  for (const s of ANC.signs) {
    const kws = K(s.syn);
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, kws);
      if (!L) continue;
      if (isNegatedInClause(T, i, i + L)) continue;
      if (!signs.includes(s.id)) signs.push(s.id);
      lastSignPos = Math.max(lastSignPos, i);
    }
  }
  if (lastNoProb >= 0 && lastNoProb > lastSignPos) {
    set('signs', [], 'ok', 'No problems reported');
  } else if (signs.length) {
    set('signs', signs, 'ok', '');
  }

  // Next visit date (with inline correction)
  for (let i = 0; i < T.length; i++) {
    const L = kwAt(T, i, ANC.kw.next);
    if (!L) continue;
    const winEnd = Math.min(T.length, i + L + 8);
    let dm = dateAt(T, i, winEnd, today);
    if (dm) {
      const c = corrected(T, dm.end, (T2, j) => dateAt(T2, j, Math.min(T2.length, j + 6), today));
      if (c) dm = c;
      set('next', isoDate(dm.date), 'ok');
      f.next.label = fmtDate(dm.date);
    }
  }

  return f;
}

export function riskANC(v: Record<string, FieldResult>): string[] {
  const r: string[] = [];
  if (v.bp?.sys && (v.bp.sys >= 140 || (v.bp.dia && v.bp.dia >= 90))) r.push('High BP');
  if (v.hb && Number(v.hb.value) < 7) r.push('Severe anaemia (Hb below 7)');
  if (v.signs && Array.isArray(v.signs.value) && v.signs.value.length) r.push('Danger sign reported');
  return r;
}

// ---------- any form: find each label, take the words after it ----------
function splitPhrases(raw: string[]): string[] {
  const out: string[] = [];
  for (const s of raw) {
    for (const part of String(s).split(/[·|]/)) {
      const clean = part.replace(/\([^)]*\)/g, '').trim();
      if (clean) out.push(clean);
      const trimmed = part.trim();
      if (trimmed && trimmed !== clean) out.push(trimmed);
    }
  }
  return out;
}

function fieldOptions(fd: FormField): OptionItem[] {
  return (fd.options || []).map((opt, idx) => {
    const label = fd.optionLabels?.[idx];
    const syn = label && label !== opt ? splitPhrases([label]) : [];
    return { label: opt, syn };
  });
}

function rangeNote(min?: number, max?: number): string {
  if (min != null && max != null) return `Should be ${min} to ${max}`;
  if (min != null) return `Should be at least ${min}`;
  return `Should be at most ${max}`;
}

function coerce(fd: FormField, seg: Token[], today: Date, rawSeg = seg): FieldResult & { usedEnd?: number } {
  const raw = seg.map((t) => t.o).join(' ');
  const rawIndexForSegEnd = (segEnd: number): number => {
    if (segEnd <= 0) return 0;
    let count = 0;
    for (let r = 0; r < rawSeg.length; r++) {
      if (rawSeg[r].n !== ',') count++;
      if (count === segEnd) return r + 1;
    }
    return rawSeg.length;
  };
  if (fd.type === 'number') {
    for (let i = 0; i < seg.length; i++) {
      let q = numberAt(seg, i);
      if (q) {
        q = corrected(seg, q.end, numberAt) || q;
        const usedEnd = rawIndexForSegEnd(q.end);
        const badMin = fd.min != null && q.value < fd.min;
        const badMax = fd.max != null && q.value > fd.max;
        if (badMin || badMax) return { value: q.value, status: 'unsure', note: rangeNote(fd.min, fd.max), usedEnd };
        return { value: q.value, status: 'ok', usedEnd };
      }
    }
    return { value: raw, status: 'unsure', note: 'Expected a number' };
  }
  if (fd.type === 'bp') {
    for (let i = 0; i < seg.length; i++) {
      let v = bpParse(seg, i);
      if (v) {
        v = corrected(seg, v.end, bpParse) || v;
        return { ...formatBp(v.value[0], v.value[1]), usedEnd: rawIndexForSegEnd(v.end) };
      }
    }
    return { value: raw, status: 'unsure', note: 'Expected BP like 120/80' };
  }
  if (fd.type === 'phone') {
    const slice = afterLastNeg(seg);
    const { digits, lastIndex } = extractPhoneDigits(slice);
    const usedEnd = lastIndex > 0 ? rawIndexForSegEnd(seg.length - slice.length + lastIndex) : undefined;
    return {
      value: digits,
      status: digits.length === 10 ? 'ok' : 'unsure',
      note: digits.length === 10 ? '' : `Heard ${digits.length} digits, expected 10`,
      usedEnd,
    };
  }
  if (fd.type === 'pincode' || fd.type === 'aadhaar') {
    const slice = afterLastNeg(seg);
    const expected = fd.type === 'pincode' ? 6 : 12;
    const { digits, lastIndex } = extractPhoneDigits(slice);
    const usedEnd = lastIndex > 0 ? rawIndexForSegEnd(seg.length - slice.length + lastIndex) : undefined;
    return {
      value: digits,
      status: digits.length === expected ? 'ok' : 'unsure',
      note: digits.length === expected ? '' : `Heard ${digits.length} digits, expected ${expected}`,
      usedEnd,
    };
  }
  if (fd.type === 'boolean') {
    const last = afterLastNeg(seg);
    if (seg.some((t) => NEG.has(t.n)) && last.length === seg.length) {
      return { value: false, status: 'ok', usedEnd: rawIndexForSegEnd(1) };
    }
    const idxTrue = last.findIndex((t) => BOOL_TRUE.has(t.n));
    const idxFalse = last.findIndex((t) => BOOL_FALSE.has(t.n));
    if (idxFalse >= 0 && (idxTrue < 0 || idxFalse > idxTrue)) {
      return { value: false, status: 'ok', usedEnd: rawIndexForSegEnd(seg.length - last.length + idxFalse + 1) };
    }
    if (idxTrue >= 0) {
      return { value: true, status: 'ok', usedEnd: rawIndexForSegEnd(seg.length - last.length + idxTrue + 1) };
    }
    return { value: false, status: 'unsure', note: `Expected yes/no for "${raw}"` };
  }
  if (fd.type === 'date') {
    const slice = afterLastNeg(seg);
    const dmSlice = dateAt(slice, 0, slice.length, today);
    const dm = dmSlice || dateAt(seg, 0, seg.length, today);
    const usedEnd = dmSlice
      ? rawIndexForSegEnd(seg.length - slice.length + dmSlice.end)
      : dm ? rawIndexForSegEnd(dm.end) : undefined;
    return dm
      ? { value: isoDate(dm.date), label: fmtDate(dm.date), status: 'ok', usedEnd }
      : { value: '', status: 'unsure', note: `Date "${raw}" not understood` };
  }
  if (fd.type === 'dropdown') {
    const opts = fieldOptions(fd);
    const m = matchOptionCorrected(seg, 0, seg.length, opts);
    return m
      ? { value: m.option, status: m.exact ? 'ok' : 'unsure', note: m.exact ? '' : `Closest option to "${raw}"`, usedEnd: rawIndexForSegEnd(m.end) }
      : { value: '', status: 'unsure', note: `"${raw}" is not one of the options` };
  }
  if (fd.type === 'checkboxes') {
    if (NONE_CHECK.some((k) => seg.some((_, i) => kwAt(seg, i, [k]) > 0))) {
      return { value: [], status: 'ok', note: 'None selected' };
    }
    const opts = fieldOptions(fd), picked: string[] = [];
    let allExact = true;
    let maxEnd = 0;
    for (const opt of opts) {
      for (let i = 0; i < rawSeg.length; i++) {
        const m = matchOptAt(rawSeg, i, rawSeg.length, opt);
        if (!m) continue;
        if (!isNegatedInClause(rawSeg, i, m.end) && !picked.includes(m.option)) {
          picked.push(m.option);
          if (!m.exact) allExact = false;
        }
        maxEnd = Math.max(maxEnd, m.end);
        i = m.end - 1;
      }
    }
    if (picked.length) return { value: picked, status: allExact ? 'ok' : 'unsure', note: allExact ? '' : 'Check matched options', usedEnd: maxEnd || rawSeg.length };
    if (seg.some((t) => NEG.has(t.n))) return { value: [], status: 'ok', note: 'None selected' };
    return { value: [], status: 'unsure', note: `"${raw}" did not match options` };
  }
  if (fd.type === 'email') {
    const idx = seg.findIndex((t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.o));
    if (idx >= 0) return { value: seg[idx].o.toLowerCase(), status: 'ok', usedEnd: rawIndexForSegEnd(idx + 1) };
    return { value: raw, status: 'unsure', note: 'Expected a valid email address' };
  }
  return { value: raw.replace(/(^|\s)([a-z])/g, (_, a, c) => a + c.toUpperCase()), status: 'ok' };
}

export interface GenericExtractDetail {
  tokens: Token[];
  results: Record<number, FieldResult>;
  consumed: boolean[];
}

export function extractGenericDetailed(text: string, fields: FormField[], today = new Date()): GenericExtractDetail {
  const T = tokenize(text);
  const consumed = new Array<boolean>(T.length).fill(false);
  const hits: { idx: number; start: number; end: number }[] = [];
  fields.forEach((fd, idx) => {
    for (const nm of K(splitPhrases([fd.label, ...(fd.syn || [])].filter(Boolean)))) {
      for (let i = 0; i < T.length; i++) {
        const hit = phraseMatchAt(T, i, T.length, nm);
        if (hit) hits.push({ idx, start: i, end: hit.end });
      }
    }
  });
  hits.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const clean: { idx: number; start: number; end: number }[] = [];
  let lastEnd = -1;
  for (const h of hits) {
    if (h.start >= lastEnd) { clean.push(h); lastEnd = h.end; }
  }
  const out: Record<number, FieldResult> = {};
  const markConsumed = (from: number, to: number) => {
    for (let p = Math.max(0, from); p < Math.min(T.length, to); p++) consumed[p] = true;
  };
  clean.forEach((h, k) => {
    const nxt = clean[k + 1];
    const fd = fields[h.idx];
    let s = skip(T, h.end), e = nxt ? nxt.start : T.length;
    while (e > s && (FILLER.has(T[e - 1].n) || T[e - 1].n === ',')) e--;
    const rawSeg = T.slice(s, e);
    const commaBeforeNext = rawSeg[0]?.n === ',' || T.slice(h.end, s).some((t) => t.n === ',');
    const seg = rawSeg.filter((t) => t.n !== ',');

    // If a comma immediately followed a non-text keyword (e.g. "30 goli, ..."), check pre-label tokens in the same clause first.
    if (fd.type !== 'text' && (seg.length === 0 || commaBeforeNext)) {
      const prevEnd = k > 0 ? clean[k - 1].end : 0;
      const prefix = T.slice(prevEnd, h.start);
      const lastComma = prefix.map((t) => t.n).lastIndexOf(',');
      const candOffset = lastComma >= 0 ? prevEnd + lastComma + 1 : prevEnd;
      const candRaw = (k === 0 && lastComma < 0 ? prefix : lastComma >= 0 ? prefix.slice(lastComma + 1) : [])
        .filter((t) => !FILLER.has(t.n));
      const cand = candRaw.filter((t) => t.n !== ',');
      if (cand.length) {
        const { usedEnd: _, ...res } = coerce(fd, cand, today, candRaw);
        const okPre = res.status !== 'unsure' || (res.value !== '' && !(Array.isArray(res.value) && !res.value.length));
        if (okPre || seg.length === 0) {
          out[h.idx] = res;
          markConsumed(candOffset, h.end);
          return;
        }
      }
    }

    if (seg.length) {
      const { usedEnd, ...res } = coerce(fd, seg, today, rawSeg);
      out[h.idx] = res;
      const isEmptyUnsure = res.status === 'unsure' && (res.value === '' || (Array.isArray(res.value) && !res.value.length));
      markConsumed(h.start, isEmptyUnsure ? h.end : usedEnd != null ? s + usedEnd : e);
    }
  });
  return { tokens: T, results: out, consumed };
}

export function extractGeneric(text: string, fields: FormField[], today = new Date()): Record<number, FieldResult> {
  return extractGenericDetailed(text, fields, today).results;
}

export function isYes(text: string): boolean {
  const n = tokenize(text).map((t) => t.n).filter((w) => w !== ',');
  return n.length > 0 && n.length <= 4 && YES.has(n[0]) && !n.some((w) => NEG.has(w));
}
