import { dateAt, fmtDate, isoDate } from './dates';
import {
  ANC,
  bpParse,
  extractGenericDetailed,
  formatBp,
  isNegatedInClause,
  isYes,
  type FieldResult,
  type FieldStatus,
  type FormField,
  type FormSchema,
} from './extract';
import {
  formatDateForMask,
  inferSchema,
  type InferredField,
  type InferredScreen,
  type RawOption,
  type RawScreenField,
  type SkippedTarget,
} from './infer';
import { corrected, kwAt, matchOptAt, matchOptionCorrected, skip, type OptionItem } from './matcher';
import { FILLER, NEG, S, type Token } from './normalize';
import { extractPhoneDigits, numberAt } from './numbers';

export type FillActionType =
  | 'setText'
  | 'selectOption'
  | 'setChecked'
  | 'openAndSelect'
  | 'highlightOnly';

export interface FillAction {
  targetId: string;
  fieldId: string;
  fieldLabel: string;
  action: FillActionType;
  value: string | string[] | boolean;
  displayValue: string;
  status: FieldStatus;
  note?: string;
  optionLabel?: string;
  concept?: string;
}

export interface MissingTarget {
  targetId: string;
  fieldId: string;
  label: string;
  concept?: string;
}

export interface FillPlan {
  confirm: boolean;
  isCorrection: boolean;
  schema: FormSchema;
  actions: FillAction[];
  values: Record<string, FieldResult>;
  missing: MissingTarget[];
  skipped: SkippedTarget[];
  risks: string[];
  readBack: string;
}

const CORRECTION_RE = /^\s*(nahi|nahin|nai|no|not|galat|change|badal|karo|नहीं|ना|गलत)\b/i;
const MON_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NAME_STOP = S(['gaon', 'village', 'gram', 'garbh', 'umar', 'age', 'ji', 'naam', 'nam', 'name']);

function contiguousUnconsumedSpans(T: Token[], consumed: boolean[]): { start: number; end: number; tokens: Token[] }[] {
  const spans: { start: number; end: number; tokens: Token[] }[] = [];
  let i = 0;
  while (i < T.length) {
    if (consumed[i]) { i++; continue; }
    const start = i;
    while (i < T.length && !consumed[i]) i++;
    spans.push({ start, end: i, tokens: T.slice(start, i) });
  }
  return spans;
}

function buildFieldOptionItems(field: FormField, fallbackSyns?: Record<string, string[]>): OptionItem[] {
  return (field.options || []).map((opt, idx) => {
    const label = field.optionLabels?.[idx];
    const syn: string[] = [];
    if (label && label !== opt) syn.push(...label.split(/[·|]/).map((s) => s.trim()).filter(Boolean));
    if (fallbackSyns) {
      for (const [k, list] of Object.entries(fallbackSyns)) {
        if (opt.toLowerCase().includes(k) || (label || '').toLowerCase().includes(k)) syn.push(...list);
      }
    }
    return { label: opt, syn };
  });
}

function fillClinicalFallbacks(
  screen: InferredScreen,
  T: Token[],
  consumed: boolean[],
  results: Record<number, FieldResult>,
  today: Date,
  mark: (from: number, to: number) => void,
): void {
  screen.items.forEach((item, idx) => {
    if (results[idx]) return;
    const c = item.concept;
    if (c === 'months') {
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (let i = 0; i < sp.tokens.length; i++) {
          const L = kwAt(sp.tokens, i, ANC.kw.months);
          if (!L) continue;
          let q = null;
          let corrFrom = i + L;
          for (let s = Math.max(0, i - 3); s < i; s++) {
            const x = numberAt(sp.tokens, s);
            if (x && x.end === i) { q = x; mark(sp.start + s, sp.start + i + L); break; }
          }
          if (!q) {
            q = numberAt(sp.tokens, skip(sp.tokens, i + L));
            if (q) { corrFrom = q.end; mark(sp.start + i, sp.start + q.end); }
          }
          if (q) {
            const corr = corrected(sp.tokens, corrFrom, numberAt);
            if (corr) { q = corr; mark(sp.start + corrFrom, sp.start + corr.end); }
            const min = item.field.min ?? 1, max = item.field.max ?? 9;
            const ok = q.value >= min && q.value <= max;
            results[idx] = { value: q.value, status: ok ? 'ok' : 'unsure', note: ok ? '' : `Should be ${min} to ${max}` };
          }
        }
      }
    } else if (c === 'bp') {
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (let i = 0; i < sp.tokens.length; i++) {
          const L = kwAt(sp.tokens, i, ANC.kw.bp);
          if (!L) continue;
          let v = bpParse(sp.tokens, skip(sp.tokens, i + L));
          if (!v) continue;
          const corr = corrected(sp.tokens, v.end, bpParse);
          if (corr) v = corr;
          mark(sp.start + i, sp.start + v.end);
          results[idx] = formatBp(v.value[0], v.value[1]);
        }
      }
    } else if (c === 'hb') {
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (let i = 0; i < sp.tokens.length; i++) {
          const L = kwAt(sp.tokens, i, ANC.kw.hb);
          if (!L) continue;
          let v = numberAt(sp.tokens, skip(sp.tokens, i + L));
          if (!v) continue;
          const corr = corrected(sp.tokens, v.end, numberAt);
          if (corr) v = corr;
          mark(sp.start + i, sp.start + v.end);
          const min = item.field.min ?? 3, max = item.field.max ?? 18;
          const ok = v.value >= min && v.value <= max;
          results[idx] = { value: v.value, status: ok ? 'ok' : 'unsure', note: ok ? '' : `Hb should be ${min} to ${max}` };
        }
      }
    } else if (c === 'ifa') {
      const extra = new Set([...ANC.kw.ifa, ...ANC.kw.goli].flat());
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (let i = 0; i < sp.tokens.length; i++) {
          const L = kwAt(sp.tokens, i, ANC.kw.ifa) || kwAt(sp.tokens, i, ANC.kw.goli);
          if (!L) continue;
          let q = numberAt(sp.tokens, skip(sp.tokens, i + L, extra));
          let from = i;
          if (!q) {
            let b = i - 1;
            while (b >= 0 && (FILLER.has(sp.tokens[b].n) || extra.has(sp.tokens[b].n))) b--;
            for (let s = Math.max(0, b - 3); s <= b; s++) {
              const x = numberAt(sp.tokens, s);
              if (x && x.end === b + 1) { q = x; from = s; break; }
            }
          }
          if (q) {
            const corr = corrected(sp.tokens, Math.max(q.end, i + L), numberAt);
            if (corr) q = corr;
            mark(sp.start + from, sp.start + Math.max(q.end, i + L));
            results[idx] = { value: q.value, status: q.value <= 200 ? 'ok' : 'unsure', note: q.value > 200 ? 'Very high count – confirm' : '' };
          }
        }
      }
    } else if (c === 'td') {
      const doseOpts = buildFieldOptionItems(item.field, {
        '1': ANC.dose[0].syn || [],
        first: ANC.dose[0].syn || [],
        '2': ANC.dose[1].syn || [],
        second: ANC.dose[1].syn || [],
        boost: ANC.dose[2].syn || [],
      });
      if (!doseOpts.length) return;
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (let i = 0; i < sp.tokens.length; i++) {
          const L = kwAt(sp.tokens, i, ANC.kw.td);
          if (!L) continue;
          const m = matchOptionCorrected(sp.tokens, Math.max(0, i - 2), Math.min(sp.tokens.length, i + L + 6), doseOpts);
          if (m) {
            mark(sp.start + Math.min(i, m.start), sp.start + Math.max(i + L, m.end));
            results[idx] = { value: m.option, status: m.exact ? 'ok' : 'unsure', note: m.exact ? '' : `Confirm ${m.option}` };
          }
        }
      }
    } else if (c === 'next') {
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (let i = 0; i < sp.tokens.length; i++) {
          const L = kwAt(sp.tokens, i, ANC.kw.next);
          if (!L) continue;
          let dm = dateAt(sp.tokens, i, Math.min(sp.tokens.length, i + L + 8), today);
          if (dm) {
            const c2 = corrected(sp.tokens, dm.end, (T2, j) => dateAt(T2, j, Math.min(T2.length, j + 6), today));
            if (c2) dm = c2;
            mark(sp.start + i, sp.start + dm.end);
            results[idx] = { value: isoDate(dm.date), label: fmtDate(dm.date), status: 'ok' };
          }
        }
      }
    } else if (c === 'signs' && item.field.type === 'checkboxes') {
      const signSyns: Record<string, string[]> = {};
      for (const s of ANC.signs) signSyns[s.id] = s.syn;
      const signOpts = buildFieldOptionItems(item.field, signSyns);
      let lastNoProb = -1;
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (const k of ANC.noProblem) {
          for (let i = 0; i < sp.tokens.length; i++) {
            const L = kwAt(sp.tokens, i, [k]);
            if (L) { lastNoProb = Math.max(lastNoProb, sp.start + i + L); mark(sp.start + i, sp.start + i + L); }
          }
        }
      }
      const picked: string[] = [];
      let lastSignPos = -1;
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        for (const opt of signOpts) {
          for (let i = 0; i < sp.tokens.length; i++) {
            const m = matchOptAt(sp.tokens, i, sp.tokens.length, opt);
            if (!m) continue;
            if (!isNegatedInClause(sp.tokens, i, m.end) && !picked.includes(m.option)) picked.push(m.option);
            lastSignPos = Math.max(lastSignPos, sp.start + i);
            mark(sp.start + i, sp.start + m.end);
            i = m.end - 1;
          }
        }
      }
      if (lastNoProb >= 0 && lastNoProb > lastSignPos) {
        results[idx] = { value: [], status: 'ok', note: 'No problems reported' };
      } else if (picked.length) {
        results[idx] = { value: picked, status: 'ok', note: '' };
      }
    }
  });
}

function fillGeneralFallbacks(
  screen: InferredScreen,
  T: Token[],
  consumed: boolean[],
  results: Record<number, FieldResult>,
  mark: (from: number, to: number) => void,
): void {
  const dropdownCount = screen.items.filter((it) => it.field.type === 'dropdown').length;
  screen.items.forEach((item, idx) => {
    if (results[idx]) return;
    if (item.field.type === 'dropdown' && item.field.options?.length && (item.concept === 'village' || item.concept === 'scheme' || item.concept === 'gender' || dropdownCount === 1)) {
      const opts = buildFieldOptionItems(item.field);
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        const m = matchOptionCorrected(sp.tokens, 0, sp.tokens.length, opts);
        if (m && (m.exact || item.concept === 'village')) {
          mark(sp.start + m.start, sp.start + m.end);
          results[idx] = {
            value: m.option,
            status: m.exact ? 'ok' : 'unsure',
            note: m.exact ? '' : `Heard "${sp.tokens[m.start].o}" – confirm?`,
          };
          break;
        }
      }
    } else if (item.field.type === 'phone') {
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        const { digits, firstIndex, lastIndex } = extractPhoneDigits(sp.tokens, true);
        if (digits.length === 10 && firstIndex >= 0 && lastIndex > firstIndex) {
          mark(sp.start + firstIndex, sp.start + lastIndex);
          results[idx] = { value: digits, status: 'ok', note: '' };
          break;
        }
      }
    } else if (item.field.type === 'email') {
      for (const sp of contiguousUnconsumedSpans(T, consumed)) {
        const j = sp.tokens.findIndex((t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.o));
        if (j >= 0) {
          mark(sp.start + j, sp.start + j + 1);
          results[idx] = { value: sp.tokens[j].o.toLowerCase(), status: 'ok' };
          break;
        }
      }
    }
  });
}

function fillLeadingNameFallback(
  screen: InferredScreen,
  T: Token[],
  consumed: boolean[],
  results: Record<number, FieldResult>,
  isCorrection: boolean,
  mark: (from: number, to: number) => void,
): void {
  const anyAncKw = (idx: number) => Object.values(ANC.kw).some((k) => kwAt(T, idx, k) > 0);
  const nameIndices = screen.items
    .map((it, i) => (it.concept === 'name' || it.concept === 'first_name' ? i : -1))
    .filter((i) => i >= 0);
  if (isCorrection || nameIndices.length !== 1) return;
  const nameIdx = nameIndices[0];
  if (results[nameIdx]) return;

  const toks: Token[] = [];
  let endIdx = 0;
  for (let i = 0; i < T.length && toks.length < 4; i++) {
    if (T[i].n === ',' || (!toks.length && FILLER.has(T[i].n))) {
      if (toks.length) break;
      continue;
    }
    if (consumed[i]) break;
    if (numberAt(T, i) || anyAncKw(i)) break;
    if (NAME_STOP.has(T[i].n) || NEG.has(T[i].n)) { if (toks.length) break; continue; }
    toks.push(T[i]);
    endIdx = i + 1;
  }
  if (toks.length) {
    mark(0, endIdx);
    const formatted = toks
      .map((t) => (/^[a-z]/i.test(t.o) ? t.o[0].toUpperCase() + t.o.slice(1).toLowerCase() : t.o))
      .join(' ');
    results[nameIdx] = {
      value: formatted,
      status: toks.length >= 2 ? 'ok' : 'unsure',
      note: toks.length >= 2 ? '' : 'Only one name heard',
    };
  }
}

function applyUnclaimedFallbacks(
  screen: InferredScreen,
  T: Token[],
  consumed: boolean[],
  results: Record<number, FieldResult>,
  isCorrection: boolean,
  today: Date,
): void {
  const mark = (from: number, to: number) => {
    for (let i = from; i < to && i < consumed.length; i++) consumed[i] = true;
  };
  fillClinicalFallbacks(screen, T, consumed, results, today, mark);
  fillGeneralFallbacks(screen, T, consumed, results, mark);
  fillLeadingNameFallback(screen, T, consumed, results, isCorrection, mark);
}

function optionDisplay(options: RawOption[] | undefined, value: string): string {
  const hit = options?.find((o) => o.value === value);
  return hit?.label || value;
}

function pickSplitOption(options: RawOption[] | undefined, candidates: string[]): string {
  if (!options?.length) return candidates[0] || '';
  for (const cand of candidates) {
    const exact = options.find((o) => o.value === cand || (o.label || '').toLowerCase() === cand.toLowerCase());
    if (exact) return exact.value;
  }
  for (const cand of candidates) {
    const numCand = Number(cand);
    if (!Number.isNaN(numCand)) {
      const numHit = options.find((o) => Number(o.value) === numCand || Number(o.label) === numCand);
      if (numHit) return numHit.value;
    }
  }
  return candidates[0] || '';
}

function toFillActions(item: InferredField, r: FieldResult): FillAction[] {
  const { field, binding, concept } = item;

  if (binding.mode === 'bp-split') {
    const sys = r.sys != null ? String(r.sys) : '';
    const dia = r.dia != null ? String(r.dia) : '';
    const disp = String(r.value ?? '');
    const out: FillAction[] = [];
    if (sys) {
      out.push({
        targetId: binding.sysTargetId,
        fieldId: field.id,
        fieldLabel: `${field.label} (Systolic)`,
        action: 'setText',
        value: sys,
        displayValue: disp,
        status: r.status,
        note: r.note,
        concept,
      });
    }
    out.push({
      targetId: binding.diaTargetId,
      fieldId: field.id,
      fieldLabel: `${field.label} (Diastolic)`,
      action: dia ? 'setText' : 'highlightOnly',
      value: dia,
      displayValue: disp,
      status: dia ? r.status : 'unsure',
      note: dia ? r.note : r.note || 'Lower BP number not heard',
      concept,
    });
    return out;
  }

  if (binding.mode === 'name-split') {
    const words = String(r.value ?? '').trim().split(/\s+/).filter(Boolean);
    const first = words[0] || '';
    const last = words.slice(1).join(' ');
    const full = words.join(' ');
    const out: FillAction[] = [
      {
        targetId: binding.firstTargetId,
        fieldId: field.id,
        fieldLabel: 'First Name',
        action: first ? 'setText' : 'highlightOnly',
        value: first,
        displayValue: full,
        status: last ? r.status : 'unsure',
        note: last ? r.note : 'Last name not heard',
        concept,
      },
      {
        targetId: binding.lastTargetId,
        fieldId: field.id,
        fieldLabel: 'Last Name',
        action: last ? 'setText' : 'highlightOnly',
        value: last,
        displayValue: full,
        status: last ? r.status : 'unsure',
        note: last ? r.note : 'Last name not heard',
        concept,
      },
    ];
    return out;
  }

  if (binding.mode === 'date-split') {
    const iso = String(r.value ?? '');
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) {
      return [
        {
          targetId: binding.dayTargetId,
          fieldId: field.id,
          fieldLabel: field.label,
          action: 'highlightOnly',
          value: '',
          displayValue: '',
          status: 'unsure',
          note: r.note || 'Date not understood',
          concept,
        },
      ];
    }
    const [, yStr, moStr, dStr] = m;
    const moIdx = Number(moStr) - 1;
    const dVal = pickSplitOption(binding.dayOptions, [dStr, String(Number(dStr))]);
    const mVal = pickSplitOption(binding.monthOptions, [moStr, String(Number(moStr)), MON_FULL[moIdx] || '', MON_SHORT[moIdx] || '']);
    const yVal = pickSplitOption(binding.yearOptions, [yStr]);
    const disp = r.label || iso;
    return [
      {
        targetId: binding.dayTargetId,
        fieldId: field.id,
        fieldLabel: `${field.label} (Day)`,
        action: binding.dayOptions?.length ? 'selectOption' : 'setText',
        value: dVal,
        displayValue: disp,
        status: r.status,
        concept,
      },
      {
        targetId: binding.monthTargetId,
        fieldId: field.id,
        fieldLabel: `${field.label} (Month)`,
        action: binding.monthOptions?.length ? 'selectOption' : 'setText',
        value: mVal,
        displayValue: disp,
        status: r.status,
        concept,
      },
      {
        targetId: binding.yearTargetId,
        fieldId: field.id,
        fieldLabel: `${field.label} (Year)`,
        action: binding.yearOptions?.length ? 'selectOption' : 'setText',
        value: yVal,
        displayValue: disp,
        status: r.status,
        concept,
      },
    ];
  }

  // Single target control
  if (field.type === 'dropdown') {
    const val = String(r.value ?? '');
    if (!val) {
      return [{
        targetId: binding.targetId,
        fieldId: field.id,
        fieldLabel: field.label,
        action: 'highlightOnly',
        value: '',
        displayValue: '',
        status: 'unsure',
        note: r.note,
        concept,
      }];
    }
    const optLabel = optionDisplay(binding.rawOptions, val);
    return [{
      targetId: binding.targetId,
      fieldId: field.id,
      fieldLabel: field.label,
      action: (binding.tag || '').toLowerCase() === 'combobox' ? 'openAndSelect' : 'selectOption',
      value: val,
      optionLabel: optLabel,
      displayValue: optLabel,
      status: r.status,
      note: r.note,
      concept,
    }];
  }

  if (field.type === 'checkboxes') {
    const list = Array.isArray(r.value) ? r.value.map(String) : [];
    const disp = list.length ? list.map((id) => optionDisplay(binding.rawOptions, id)).join(', ') : 'koi nahi';
    return [{
      targetId: binding.targetId,
      fieldId: field.id,
      fieldLabel: field.label,
      action: 'setChecked',
      value: list,
      displayValue: disp,
      status: r.status,
      note: r.note,
      concept,
    }];
  }

  if (field.type === 'boolean') {
    const checked = Boolean(r.value);
    return [{
      targetId: binding.targetId,
      fieldId: field.id,
      fieldLabel: field.label,
      action: 'setChecked',
      value: checked,
      displayValue: checked ? 'Haan' : 'Nahi',
      status: r.status,
      note: r.note,
      concept,
    }];
  }

  if (field.type === 'date') {
    const iso = String(r.value ?? '');
    if (!iso) {
      return [{
        targetId: binding.targetId,
        fieldId: field.id,
        fieldLabel: field.label,
        action: 'highlightOnly',
        value: '',
        displayValue: '',
        status: 'unsure',
        note: r.note,
        concept,
      }];
    }
    return [{
      targetId: binding.targetId,
      fieldId: field.id,
      fieldLabel: field.label,
      action: 'setText',
      value: formatDateForMask(iso, binding.dateMask || 'YYYY-MM-DD'),
      displayValue: r.label || iso,
      status: r.status,
      note: r.note,
      concept,
    }];
  }

  const textVal = r.value == null ? '' : String(r.value);
  return [{
    targetId: binding.targetId,
    fieldId: field.id,
    fieldLabel: field.label,
    action: 'setText',
    value: textVal,
    displayValue: textVal,
    status: r.status,
    note: r.note,
    concept,
  }];
}

function clinicalRisks(items: InferredField[], values: Record<string, FieldResult>): string[] {
  const risks: string[] = [];
  for (const item of items) {
    const r = values[item.field.id];
    if (!r) continue;
    if (item.concept === 'bp' && r.sys && (r.sys >= 140 || (r.dia && r.dia >= 90))) {
      if (!risks.includes('High BP')) risks.push('High BP');
    }
    if (item.concept === 'hb' && Number(r.value) < 7) {
      if (!risks.includes('Severe anaemia (Hb below 7)')) risks.push('Severe anaemia (Hb below 7)');
    }
    if (item.concept === 'temp' && Number(r.value) >= 100.4) {
      if (!risks.includes('High fever (temp 100.4°F+)')) risks.push('High fever (temp 100.4°F+)');
    }
    if (item.concept === 'spo2' && Number(r.value) > 0 && Number(r.value) < 94) {
      if (!risks.includes('Low oxygen (SpO2 below 94%)')) risks.push('Low oxygen (SpO2 below 94%)');
    }
    if (item.concept === 'signs' && Array.isArray(r.value) && r.value.length) {
      if (!risks.includes('Danger sign reported')) risks.push('Danger sign reported');
    }
  }
  return risks;
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function buildHindiReadBack(
  items: InferredField[],
  values: Record<string, FieldResult>,
  risks: string[],
  isCorrection: boolean,
): string {
  const parts: string[] = [];
  const unsureNotes: string[] = [];

  for (const item of items) {
    const r = values[item.field.id];
    if (!r) continue;
    if (r.status === 'unsure' && r.note) unsureNotes.push(r.note);
    if (item.field.type === 'bp') {
      const [s, d] = String(r.value ?? '').split('/');
      if (s) parts.push(`${item.field.label} ${s} by ${d && d !== '?' ? d : 'kitna?'}`);
    } else if (item.field.type === 'checkboxes') {
      const list = Array.isArray(r.value) ? r.value.map(String) : [];
      const opts = item.binding.mode === 'single' ? item.binding.rawOptions : undefined;
      parts.push(list.length ? `${item.field.label} ${list.map((v) => optionDisplay(opts, v)).join(', ')}` : `${item.field.label} koi nahi`);
    } else if (item.field.type === 'dropdown') {
      const val = String(r.value ?? '');
      if (val) {
        const opts = item.binding.mode === 'single' ? item.binding.rawOptions : undefined;
        parts.push(`${item.field.label} ${optionDisplay(opts, val)}`);
      }
    } else if (item.field.type === 'date') {
      if (r.label || r.value) parts.push(`${item.field.label} ${r.label || r.value}`);
    } else if (item.field.type === 'boolean') {
      parts.push(`${item.field.label} ${r.value ? 'haan' : 'nahi'}`);
    } else if (r.value !== undefined && r.value !== '') {
      parts.push(`${item.field.label} ${r.value}`);
    }
  }

  let msg = (parts.map(cap).join('. ') || 'Kuch samajh nahi aaya') + (isCorrection && parts.length ? ' kar diya.' : '.');
  if (unsureNotes.length) msg += ` Dhyan dein: ${unsureNotes.join('; ')}.`;
  if (risks.length) msg += ` Dhyan dein: ${risks.join(', ')}. Aaj hi ANM ya PHC ko refer karein.`;
  return msg + (isCorrection && parts.length ? ' Aur kuch?' : ' Sahi hai?');
}

function primaryTargetId(binding: InferredField['binding']): string {
  if (binding.mode === 'single') return binding.targetId;
  if (binding.mode === 'bp-split') return binding.sysTargetId;
  if (binding.mode === 'name-split') return binding.firstTargetId;
  return binding.dayTargetId;
}

/**
 * Phase 2 screen-to-fill-plan pipeline:
 * 1) Infer normalized FormSchema + target bindings from raw DOM/Android UI controls
 * 2) Extract labeled values + run semantic fallback on unclaimed tokens
 * 3) Produce ordered, framework-ready FillActions + clinical risks + Hindi read-back (never auto-submits)
 */
export function planFill(
  rawFields: RawScreenField[],
  text: string,
  opts?: { today?: Date; formMeta?: { id?: string; title?: string } },
): FillPlan {
  const today = opts?.today ?? new Date();
  const screen = inferSchema(rawFields, opts?.formMeta);

  if (isYes(text)) {
    return {
      confirm: true,
      isCorrection: false,
      schema: screen.schema,
      actions: [],
      values: {},
      missing: screen.items.map((it) => ({
        targetId: primaryTargetId(it.binding),
        fieldId: it.field.id,
        label: it.field.label,
        concept: it.concept,
      })),
      skipped: screen.skipped,
      risks: [],
      readBack: 'Theek hai. Form bhar diya. Check karke Submit dabaayein.',
    };
  }

  const isCorrection = CORRECTION_RE.test(text);
  const { tokens, results, consumed } = extractGenericDetailed(text, screen.schema.fields, today);
  applyUnclaimedFallbacks(screen, tokens, consumed, results, isCorrection, today);

  const values: Record<string, FieldResult> = {};
  const actions: FillAction[] = [];
  const missing: MissingTarget[] = [];

  screen.items.forEach((item, idx) => {
    const r = results[idx];
    if (!r) {
      missing.push({
        targetId: primaryTargetId(item.binding),
        fieldId: item.field.id,
        label: item.field.label,
        concept: item.concept,
      });
      return;
    }
    values[item.field.id] = r;
    actions.push(...toFillActions(item, r));
  });

  const risks = clinicalRisks(screen.items, values);
  const readBack = buildHindiReadBack(screen.items, values, risks, isCorrection);

  return {
    confirm: false,
    isCorrection,
    schema: screen.schema,
    actions,
    values,
    missing,
    skipped: screen.skipped,
    risks,
    readBack,
  };
}
