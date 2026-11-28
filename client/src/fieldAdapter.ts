import type { FieldResult, FieldStatus, FormField, FormValue } from './types';

/** Validate strict ISO YYYY-MM-DD dates before binding to <input type="date">. */
export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

/** Extract systolic/diastolic strings from either structured BP metadata or "sys/dia" text. */
export function parseBpValue(r: FieldResult): { sys: string; dia: string } {
  if (r.sys != null || r.dia != null) {
    return { sys: r.sys != null ? String(r.sys) : '', dia: r.dia != null ? String(r.dia) : '' };
  }
  const m = /^\s*(\d+)?\s*\/\s*(\d+|\?)?\s*$/.exec(String(r.value ?? ''));
  if (!m) return { sys: '', dia: '' };
  return { sys: m[1] || '', dia: m[2] && m[2] !== '?' ? m[2] : '' };
}

/** Match an extracted option label or ID against field.options and field.optionLabels. */
export function resolveOptionId(field: FormField, raw: unknown): string {
  const needle = String(raw ?? '').trim();
  if (!needle) return '';
  const opts = field.options || [];
  if (!opts.length) return needle;
  if (opts.includes(needle)) return needle;
  const labels = field.optionLabels || [];
  const exactLabelIdx = labels.findIndex((l) => l.trim() === needle);
  if (exactLabelIdx >= 0 && opts[exactLabelIdx] != null) return opts[exactLabelIdx];
  const lower = needle.toLowerCase();
  const ciOpt = opts.find((o) => o.trim().toLowerCase() === lower);
  if (ciOpt) return ciOpt;
  const ciLabelIdx = labels.findIndex((l) => l.trim().toLowerCase() === lower);
  if (ciLabelIdx >= 0 && opts[ciLabelIdx] != null) return opts[ciLabelIdx];
  return '';
}

/** Human-readable label for a stored option ID. */
export function formatOptionDisplay(field: FormField, optionId: string): string {
  const idx = field.options?.indexOf(optionId) ?? -1;
  return (idx >= 0 && field.optionLabels?.[idx]) || optionId;
}

/** Adapt an extraction result into the exact React input value expected by FormView. */
export function toFieldInput(field: FormField | undefined, r: FieldResult): FormValue {
  if (!field) return r.value == null ? '' : String(r.value);
  if (field.type === 'checkboxes') {
    const rawList = Array.isArray(r.value) ? r.value : typeof r.value === 'string' && r.value ? [r.value] : [];
    if (!field.options?.length) return rawList.map(String);
    const out: string[] = [];
    for (const item of rawList) {
      const id = resolveOptionId(field, item);
      if (id && !out.includes(id)) out.push(id);
    }
    return out;
  }
  if (field.type === 'bp') {
    const { sys, dia } = parseBpValue(r);
    return sys || dia ? `${sys}/${dia}` : '';
  }
  if (field.type === 'dropdown') return resolveOptionId(field, r.value);
  if (field.type === 'date') {
    const iso = String(r.value ?? '').trim();
    return isValidIsoDate(iso) ? iso : '';
  }
  return r.value == null ? '' : String(r.value);
}

/** Check whether a form input currently holds a non-empty user/voice value. */
export function hasFieldValue(v: FormValue | undefined): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v !== 'string') return false;
  return v.replace('/', '').trim().length > 0;
}

function rangeNote(min?: number, max?: number): string {
  if (min != null && max != null) return `Should be ${min} to ${max}`;
  if (min != null) return `Should be at least ${min}`;
  return `Should be at most ${max}`;
}

/** Validate manual edits using the same domain rules as the voice engine. */
export function validateManualField(
  field: FormField,
  value: FormValue,
): { status: FieldStatus; note?: string; source: 'manual' } {
  if (field.type === 'checkboxes') {
    return { status: 'ok', source: 'manual' };
  }
  if (field.type === 'bp') {
    const [sStr = '', dStr = ''] = String(value).split('/');
    if (!sStr.trim() && !dStr.trim()) return { status: 'missing', source: 'manual' };
    if (!sStr.trim() || !dStr.trim()) {
      return { status: 'unsure', note: !dStr.trim() ? 'Enter lower BP number' : 'Enter upper BP number', source: 'manual' };
    }
    const s = Number(sStr), d = Number(dStr);
    if (Number.isNaN(s) || Number.isNaN(d) || s < 70 || s > 250 || d < 40 || d > 150) {
      return { status: 'unsure', note: `BP ${sStr}/${dStr} is unusual – please confirm`, source: 'manual' };
    }
    return { status: 'ok', source: 'manual' };
  }
  const str = String(value ?? '').trim();
  if (!str) return { status: 'missing', source: 'manual' };
  if (field.type === 'number') {
    const n = Number(str);
    if (Number.isNaN(n)) return { status: 'unsure', note: 'Expected a number', source: 'manual' };
    if ((field.min != null && n < field.min) || (field.max != null && n > field.max)) {
      return { status: 'unsure', note: rangeNote(field.min, field.max), source: 'manual' };
    }
  }
  if (field.type === 'phone') {
    const digits = str.replace(/\D/g, '');
    if (digits.length !== 10) return { status: 'unsure', note: `Entered ${digits.length} digits, expected 10`, source: 'manual' };
  }
  if (field.type === 'date' && !isValidIsoDate(str)) {
    return { status: 'unsure', note: 'Enter a valid date', source: 'manual' };
  }
  return { status: 'ok', source: 'manual' };
}

