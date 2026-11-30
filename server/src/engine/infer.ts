import { ANC_SYN, type FormField, type FormSchema } from './extract';
import { FILLER, norm } from './normalize';

export interface RawOption {
  value: string;
  label?: string;
}

export interface RawScreenField {
  targetId: string;
  tag?: string;          // e.g. 'input' | 'select' | 'textarea' | 'radio-group' | 'checkbox-group' | 'combobox' | 'EditText' | 'Spinner'
  inputType?: string;    // e.g. 'text' | 'number' | 'tel' | 'date' | 'email' | 'password' | 'hidden' | 'checkbox' | 'radio'
  label?: string;
  placeholder?: string;
  name?: string;
  pattern?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  options?: RawOption[];
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
}

export type DateMask = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DD-MM-YYYY' | 'MM/DD/YYYY';

export type TargetBinding =
  | { mode: 'single'; targetId: string; tag?: string; dateMask?: DateMask; rawOptions?: RawOption[] }
  | { mode: 'bp-split'; sysTargetId: string; diaTargetId: string }
  | { mode: 'name-split'; firstTargetId: string; lastTargetId: string }
  | { mode: 'date-split'; dayTargetId: string; monthTargetId: string; yearTargetId: string; dayOptions?: RawOption[]; monthOptions?: RawOption[]; yearOptions?: RawOption[] };

export interface InferredField {
  field: FormField;
  concept?: string;
  binding: TargetBinding;
}

export interface SkippedTarget {
  targetId: string;
  reason: string;
}

export interface InferredScreen {
  schema: FormSchema;
  items: InferredField[];
  skipped: SkippedTarget[];
}

const UNSAFE_INPUT_TYPES = new Set(['hidden', 'password', 'submit', 'button', 'reset', 'image', 'file']);
const SENSITIVE_NAME_RE = /\b(password|passcode|pwd|otp|cvv|captcha|csrf|xsrf|token|secret)\b|\bpin\b(?!\s*code\b)/i;

function checkUnsafe(raw: RawScreenField): string | null {
  if (raw.disabled) return 'disabled';
  if (raw.readOnly) return 'readonly';
  const it = (raw.inputType || '').toLowerCase();
  if (UNSAFE_INPUT_TYPES.has(it)) return `unsupported inputType:${it}`;
  const combined = `${raw.label || ''} ${raw.name || ''} ${raw.placeholder || ''} ${raw.targetId}`;
  if (!/\b(pin\s*code|pincode|postal)\b/i.test(combined) && SENSITIVE_NAME_RE.test(combined)) return 'sensitive-or-captcha';
  if (/\b(password|passcode|pwd|otp|cvv|captcha|csrf|xsrf|token|secret)\b/i.test(combined)) return 'sensitive-or-captcha';
  return null;
}

function humanizeIdentifier(rawName: string): string {
  const tail = rawName.split(/[$./:#]/).pop() || rawName;
  const stripped = tail.replace(/^(txt|et|tv|spn|ddl|sel|chk|cb|rad|fld|inp)(?=[A-Z_])/, '');
  return stripped
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanLabelText(raw: RawScreenField): string {
  let text = (raw.label || '').trim();
  if (!text && raw.placeholder && !/^[dmy/\-.\s]+$/i.test(raw.placeholder)) {
    text = raw.placeholder.trim();
  }
  if (!text && raw.name) {
    text = humanizeIdentifier(raw.name);
  }
  if (!text) text = humanizeIdentifier(raw.targetId);
  return text
    .replace(/\*+/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^(please\s+)?(enter|select|choose|type|provide|pick)\s+/i, '')
    .replace(/[:?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectDateMask(raw: RawScreenField): DateMask {
  const hint = `${raw.placeholder || ''} ${raw.label || ''} ${raw.pattern || ''}`;
  if (/mm\s*\/\s*dd\s*\/\s*yyyy/i.test(hint)) return 'MM/DD/YYYY';
  if (/dd\s*\/\s*mm\s*\/\s*yyyy/i.test(hint)) return 'DD/MM/YYYY';
  if (/dd\s*-\s*mm\s*-\s*yyyy/i.test(hint)) return 'DD-MM-YYYY';
  if (raw.inputType === 'date') return 'YYYY-MM-DD';
  if (/yyyy\s*-\s*mm\s*-\s*dd/i.test(hint)) return 'YYYY-MM-DD';
  return raw.inputType === 'text' && /dd|mm|yyyy/i.test(hint) ? 'DD/MM/YYYY' : 'YYYY-MM-DD';
}

export function formatDateForMask(iso: string, mask: DateMask): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  if (mask === 'DD/MM/YYYY') return `${d}/${mo}/${y}`;
  if (mask === 'DD-MM-YYYY') return `${d}-${mo}-${y}`;
  if (mask === 'MM/DD/YYYY') return `${mo}/${d}/${y}`;
  return iso;
}

interface ConceptRule {
  concept: string;
  re: RegExp;
  type?: string;
  min?: number;
  max?: number;
  syn: string[];
}

const CONCEPT_RULES: ConceptRule[] = [
  { concept: 'bp_sys', re: /\b(systolic|bp\s*sys|sys\s*bp|upper\s*bp|bp\s*upper)\b/i, type: 'number', min: 70, max: 250, syn: ['systolic'] },
  { concept: 'bp_dia', re: /\b(diastolic|bp\s*dia|dia\s*bp|lower\s*bp|bp\s*lower)\b/i, type: 'number', min: 40, max: 150, syn: ['diastolic'] },
  { concept: 'bp', re: /\b(blood\s*pressure|bp|bipi)\b/i, type: 'bp', syn: ANC_SYN.bp },
  { concept: 'first_name', re: /\b(first\s*name|given\s*name|fname)\b/i, type: 'text', syn: ['first name'] },
  { concept: 'last_name', re: /\b(last\s*name|surname|family\s*name|lname)\b/i, type: 'text', syn: ['last name', 'surname'] },
  { concept: 'child_name', re: /\b(child\s*name|baby\s*name|infant\s*name|bacch?a.*naam|shishu)\b/i, type: 'text', syn: ['child name', 'baby name', 'baccha', 'bachha', 'shishu'] },
  { concept: 'guardian_name', re: /\b(husband\s*name|father\s*name|spouse\s*name|guardian\s*name|pati\s*ka\s*naam|pita\s*ka\s*naam)\b/i, type: 'text', syn: ['husband', 'father', 'pati', 'pita', 'guardian'] },
  { concept: 'name', re: /\b(full\s*name|patient\s*name|mother\s*name|beneficiary\s*name|applicant\s*name|woman\s*name|mahila\s*ka\s*naam|naam|name)\b/i, type: 'text', syn: ['naam', 'nam', 'name'] },
  { concept: 'hb', re: /\b(hb|haemoglobin|hemoglobin)\b/i, type: 'number', min: 3, max: 18, syn: ANC_SYN.hb },
  { concept: 'ifa', re: /\b(ifa|iron\s*(tab|tablet|tablets|goli)|folic)\b/i, type: 'number', min: 0, max: 200, syn: [...ANC_SYN.ifa, ...ANC_SYN.goli] },
  { concept: 'td', re: /\b(td|tt|tetanus|dose|vaccine|tika|teeka|immunis|immuniz)\b/i, syn: [...ANC_SYN.td, 'dose', 'vaccine', 'immunisation'] },
  { concept: 'months', re: /\b(gestational|months?\s*pregnant|pregnancy\s*months?|garbh.*mahine|mahine)\b/i, type: 'number', min: 1, max: 9, syn: ANC_SYN.months },
  { concept: 'weight', re: /\b(weight|wajan|vajan)\b/i, type: 'number', min: 0.5, max: 250, syn: ['weight', 'wajan', 'vajan', 'kg', 'kilo'] },
  { concept: 'height', re: /\b(height|lambai|kad)\b/i, type: 'number', min: 30, max: 250, syn: ['height', 'lambai', 'kad', 'cm'] },
  { concept: 'temp', re: /\b(temperature|temp|taapman)\b/i, type: 'number', min: 90, max: 110, syn: ['temperature', 'temp', 'taapman'] },
  { concept: 'pulse', re: /\b(pulse|heart\s*rate|hr|dhadkan|nabz)\b/i, type: 'number', min: 30, max: 220, syn: ['pulse', 'heart rate', 'dhadkan', 'nabz'] },
  { concept: 'spo2', re: /\b(spo2|oxygen|o2\s*sat)\b/i, type: 'number', min: 50, max: 100, syn: ['spo2', 'oxygen'] },
  { concept: 'age', re: /\b(age|umar|umr)\b/i, type: 'number', min: 0, max: 120, syn: ['umar', 'umr', 'age', 'saal'] },
  { concept: 'village', re: /\b(village|gaon|gram|town|locality)\b/i, syn: ['gaon', 'gram', 'village'] },
  { concept: 'address', re: /\b(address|pata|niwas|residence)\b/i, type: 'text', syn: ['address', 'pata'] },
  { concept: 'pincode', re: /\b(pin\s*code|pincode|postal\s*code|zip)\b/i, type: 'pincode', syn: ['pincode', 'pin code', 'pin'] },
  { concept: 'aadhaar', re: /\b(aadhaa?r|uid)\b/i, type: 'aadhaar', syn: ['aadhaar', 'aadhar', 'uid'] },
  { concept: 'phone', re: /\b(mobile|phone|contact|whatsapp|tel|cell)\b/i, type: 'phone', syn: ['mobile', 'phone', 'contact', 'number'] },
  { concept: 'email', re: /\b(e-?mail)\b/i, type: 'email', syn: ['email', 'mail'] },
  { concept: 'signs', re: /\b(danger\s*signs?|symptoms?|complications?|lakshan)\b/i, type: 'checkboxes', syn: ['symptoms', 'lakshan', 'khatre ke lakshan', 'complications', 'danger signs'] },
  { concept: 'next', re: /\b(next\s*(visit|checkup|appointment)|agla\s*checkup)\b/i, type: 'date', syn: ANC_SYN.next },
  { concept: 'date', re: /\b(date|dob|birth|tarikh|dinank|visit\s*date)\b/i, type: 'date', syn: ['tarikh', 'date', 'dinank', 'dob', 'janm', 'janam'] },
  { concept: 'date_day', re: /\b(day|dd|din|tareekh\s*day)\b/i, syn: ['day'] },
  { concept: 'date_month', re: /\b(month|mm|mahina)\b/i, syn: ['month'] },
  { concept: 'date_year', re: /\b(year|yyyy|saal|varsh)\b/i, syn: ['year'] },
  { concept: 'scheme', re: /\b(scheme|yojana|program)\b/i, syn: ['yojana', 'scheme'] },
  { concept: 'gender', re: /\b(gender|sex|ling)\b/i, syn: ['gender', 'ling', 'sex'] },
];

function cleanOptions(rawOpts?: RawOption[]): RawOption[] {
  if (!rawOpts?.length) return [];
  return rawOpts.filter((o) => {
    const val = (o.value ?? '').trim();
    const lab = (o.label ?? o.value ?? '').trim();
    if (!val && (!lab || /^(select|choose|--|none|please)/i.test(lab))) return false;
    return !/^(select(\s+one)?|--\s*select\s*--|choose)$/i.test(lab);
  });
}

function enrichOptionLabels(concept: string | undefined, opts: RawOption[]): { options: string[]; optionLabels?: string[] } {
  const values = opts.map((o) => o.value);
  const labels = opts.map((o) => {
    const base = (o.label || o.value).trim();
    const lc = `${o.value} ${base}`.toLowerCase();
    if (concept === 'gender') {
      if (/^m(ale)?$/i.test(base) || /^m(ale)?$/i.test(o.value)) return `${base} · Purush · Ladka`;
      if (/^f(emale)?$/i.test(base) || /^f(emale)?$/i.test(o.value)) return `${base} · Mahila · Aurat · Ladki`;
    }
    if (concept === 'td') {
      if (/\b(1st|first|1)\b/.test(lc)) return `${base} · pehla · pahla · pahile · pahilka · first`;
      if (/\b(2nd|second|2)\b/.test(lc)) return `${base} · dusra · doosra · dusri · dusar · second`;
      if (/\b(booster|3rd|third|3)\b/.test(lc)) return `${base} · booster · bustar · tisra`;
    }
    if (concept === 'signs') {
      if (lc.includes('bleed')) return `${base} · khoon aa · khoon beh · rakt srav`;
      if (lc.includes('head')) return `${base} · sar dard · sir dard · sardard · sirdard · matha dard`;
      if (lc.includes('swell')) return `${base} · sujan · soojan · pair suje`;
      if (lc.includes('fever')) return `${base} · bukhar · bukhaar · taap · jar`;
    }
    return base;
  });
  const differs = labels.some((l, i) => l !== values[i]);
  return differs ? { options: values, optionLabels: labels } : { options: values };
}

function inferType(raw: RawScreenField, rule?: ConceptRule, hasOpts?: boolean): string {
  const tag = (raw.tag || '').toLowerCase();
  const it = (raw.inputType || '').toLowerCase();
  if (tag === 'checkbox-group') return 'checkboxes';
  if (tag === 'select' || tag === 'radio-group' || tag === 'combobox' || tag === 'spinner') return 'dropdown';
  if (it === 'checkbox') return hasOpts ? 'checkboxes' : 'boolean';
  if (it === 'date') return 'date';
  if (it === 'tel') return 'phone';
  if (it === 'email') return 'email';
  if (rule?.type) return rule.type;
  if (hasOpts) return 'dropdown';
  if (it === 'number') return 'number';
  return 'text';
}

function makeUniqueId(base: string, used: Set<string>): string {
  let id = base.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'field';
  if (!used.has(id)) { used.add(id); return id; }
  let n = 2;
  while (used.has(`${id}_${n}`)) n++;
  const unique = `${id}_${n}`;
  used.add(unique);
  return unique;
}

/**
 * Convert raw DOM / Android Accessibility UI controls into a normalized FormSchema
 * plus target bindings (splitting composite BP, First/Last Name, and Day/Month/Year dates).
 */
export function inferSchema(
  rawFields: RawScreenField[],
  opts?: { id?: string; title?: string },
): InferredScreen {
  const skipped: SkippedTarget[] = [];
  const usedIds = new Set<string>();

  interface PreItem {
    raw: RawScreenField;
    label: string;
    rule?: ConceptRule;
    field: FormField;
    rawOptions: RawOption[];
    dateMask?: DateMask;
  }

  const pre: PreItem[] = [];
  for (const raw of rawFields) {
    const reason = checkUnsafe(raw);
    if (reason) {
      skipped.push({ targetId: raw.targetId, reason });
      continue;
    }
    const label = cleanLabelText(raw);
    const phText = raw.placeholder && !/[dmy]{2}[/\-.]/i.test(raw.placeholder) ? raw.placeholder : '';
    const matchText = `${raw.label || ''} ${phText} ${humanizeIdentifier(raw.name || '')}`;
    const rule = CONCEPT_RULES.find((r) => r.re.test(matchText));
    const cleanedOpts = cleanOptions(raw.options);
    const type = inferType(raw, rule, cleanedOpts.length > 0);
    const syn = new Set<string>(rule?.syn || []);
    const shortLabel = label
      .replace(/\b(submitted|required|optional|details|information|info|list|category|status|given|taken|count|card\s*holder|holder|checkbox|field|input)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (shortLabel.length >= 3 && !FILLER.has(norm(shortLabel)) && shortLabel.toLowerCase() !== label.toLowerCase()) {
      syn.add(shortLabel);
    }
    if (raw.name) {
      const hum = humanizeIdentifier(raw.name);
      if (hum && hum.toLowerCase() !== label.toLowerCase()) syn.add(hum);
    }
    const optPair = cleanedOpts.length ? enrichOptionLabels(rule?.concept, cleanedOpts) : undefined;
    const id = makeUniqueId(rule?.concept || label || raw.targetId, usedIds);
    const field: FormField = {
      id,
      label: label || id,
      type,
      ...(optPair || {}),
      ...(syn.size ? { syn: [...syn] } : {}),
      ...(raw.min != null ? { min: raw.min } : rule?.min != null ? { min: rule.min } : {}),
      ...(raw.max != null ? { max: raw.max } : rule?.max != null ? { max: rule.max } : {}),
    };
    pre.push({
      raw,
      label: field.label,
      rule,
      field,
      rawOptions: cleanedOpts,
      dateMask: type === 'date' ? detectDateMask(raw) : undefined,
    });
  }

  const consumed = new Set<number>();
  const items: InferredField[] = [];

  // Pair Systolic + Diastolic BP into one logical bp field
  const sysIdx = pre.findIndex((p) => p.rule?.concept === 'bp_sys');
  const diaIdx = pre.findIndex((p) => p.rule?.concept === 'bp_dia');
  const hasCompositeBp = sysIdx >= 0 && diaIdx >= 0;

  // Pair First Name + Last Name into one logical name field when no single full-name field exists
  const fnIdx = pre.findIndex((p) => p.rule?.concept === 'first_name');
  const lnIdx = pre.findIndex((p) => p.rule?.concept === 'last_name');
  const hasSingleName = pre.some((p) => p.rule?.concept === 'name');
  const hasCompositeName = fnIdx >= 0 && lnIdx >= 0 && !hasSingleName;

  // Pair Day + Month + Year controls into one logical date field
  const dayIdx = pre.findIndex((p) => p.rule?.concept === 'date_day');
  const monIdx = pre.findIndex((p) => p.rule?.concept === 'date_month');
  const yrIdx = pre.findIndex((p) => p.rule?.concept === 'date_year');
  const hasCompositeDate = dayIdx >= 0 && monIdx >= 0 && yrIdx >= 0;

  for (let i = 0; i < pre.length; i++) {
    if (consumed.has(i)) continue;
    const p = pre[i];

    if (hasCompositeBp && (i === sysIdx || i === diaIdx)) {
      consumed.add(sysIdx);
      consumed.add(diaIdx);
      const bpId = makeUniqueId('bp_composite', usedIds);
      items.push({
        concept: 'bp',
        field: { id: bpId, label: 'BP', type: 'bp', syn: ['bp', 'bipi', 'blood pressure'] },
        binding: { mode: 'bp-split', sysTargetId: pre[sysIdx].raw.targetId, diaTargetId: pre[diaIdx].raw.targetId },
      });
      continue;
    }

    if (hasCompositeName && (i === fnIdx || i === lnIdx)) {
      consumed.add(fnIdx);
      consumed.add(lnIdx);
      const nameId = makeUniqueId('name_composite', usedIds);
      items.push({
        concept: 'name',
        field: { id: nameId, label: 'Name', type: 'text', syn: ['naam', 'nam', 'name'] },
        binding: { mode: 'name-split', firstTargetId: pre[fnIdx].raw.targetId, lastTargetId: pre[lnIdx].raw.targetId },
      });
      continue;
    }

    if (hasCompositeDate && (i === dayIdx || i === monIdx || i === yrIdx)) {
      consumed.add(dayIdx);
      consumed.add(monIdx);
      consumed.add(yrIdx);
      const dtId = makeUniqueId('date_composite', usedIds);
      items.push({
        concept: 'date',
        field: { id: dtId, label: 'Date', type: 'date', syn: ['tarikh', 'date', 'dob', 'dinank'] },
        binding: {
          mode: 'date-split',
          dayTargetId: pre[dayIdx].raw.targetId,
          monthTargetId: pre[monIdx].raw.targetId,
          yearTargetId: pre[yrIdx].raw.targetId,
          dayOptions: pre[dayIdx].rawOptions,
          monthOptions: pre[monIdx].rawOptions,
          yearOptions: pre[yrIdx].rawOptions,
        },
      });
      continue;
    }

    consumed.add(i);
    items.push({
      concept: p.rule?.concept,
      field: p.field,
      binding: {
        mode: 'single',
        targetId: p.raw.targetId,
        tag: p.raw.tag,
        dateMask: p.dateMask,
        rawOptions: p.rawOptions,
      },
    });
  }

  return {
    schema: {
      id: opts?.id || 'inferred-screen',
      title: opts?.title || 'Detected Form',
      engine: 'generic',
      fields: items.map((it) => it.field),
    },
    items,
    skipped,
  };
}
