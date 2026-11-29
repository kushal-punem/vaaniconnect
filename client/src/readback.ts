import type { FieldResult, FormSchema, FormValues } from './types';

// Turning results into form values, and the ANC risk rules (shown on screen and said aloud).

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? `${d} ${MON[m - 1]} ${y}` : iso;
};
const SIGN: Record<string, string> = { bleeding: 'khoon aana', headache: 'tez sar dard', swelling: 'sujan', fever: 'bukhar' };

// Turn a server result into what the input shows
export function toInput(form: FormSchema, id: string, r: FieldResult): string | string[] {
  const f = form.fields.find((x) => x.id === id);
  if (f?.type === 'checkboxes') return Array.isArray(r.value) ? (r.value as string[]) : [];
  if (f?.type === 'bp') return `${r.sys ?? ''}/${r.dia ?? ''}`;
  return r.value == null ? '' : String(r.value);
}

const bpNums = (v: FormValues) => String(v.bp || '/').split('/').map((x) => (x ? Number(x) : NaN));
const andList = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} aur ${xs[xs.length - 1]}`);

/** One ANC risk rule: its on-screen label, the field it is about, and how it is said with the value. */
export interface RiskRule {
  label: string; field: string; hit: (v: FormValues) => boolean; say: (v: FormValues) => string;
  /** For the on-screen banner: a short name and the reading that raised it ("High BP" · "150/100"). */
  title: string; detail: (v: FormValues) => string;
}
const SIGN_EN: Record<string, string> = { bleeding: 'Bleeding', headache: 'Severe headache', swelling: 'Swelling', fever: 'Fever' };

// Same risk rules as the server, so manual edits update the alert too
export const ANC_RISKS: RiskRule[] = [
  {
    label: 'High BP', field: 'bp',
    hit: (v) => { const [s, d] = bpNums(v); return s >= 140 || d >= 90; },
    say: (v) => { const [s, d] = bpNums(v); return `BP ${s}${Number.isNaN(d) ? '' : ` by ${d}`} high hai`; },
    title: 'High BP', detail: (v) => { const [s, d] = bpNums(v); return Number.isNaN(d) ? `${s}` : `${s}/${d}`; },
  },
  {
    label: 'Severe anaemia (Hb below 7)', field: 'hb',
    hit: (v) => v.hb !== undefined && v.hb !== '' && Number(v.hb) < 7,
    say: (v) => `Hb ${v.hb} bahut kam hai`,
    title: 'Severe anaemia', detail: (v) => `Hb ${v.hb}`,
  },
  {
    label: 'Danger sign reported', field: 'signs',
    hit: (v) => Array.isArray(v.signs) && v.signs.length > 0,
    say: (v) => `${andList((v.signs as string[]).map((x) => SIGN[x] || x))}, khatre ka lakshan`,
    title: 'Danger sign', detail: (v) => (v.signs as string[]).map((x) => SIGN_EN[x] || x).join(', '),
  },
];

/** The banner's chips: one per risk, with its field and the reading that raised it. */
export const riskChips = (v: FormValues, risks: string[]) =>
  ANC_RISKS.filter((r) => risks.includes(r.label)).map((r) => ({ field: r.field, title: r.title, detail: r.detail(v) }));

export const ancRisks = (v: FormValues): string[] => ANC_RISKS.filter((r) => r.hit(v)).map((r) => r.label);

/** Fields whose value is said inside the risk alert, so the read-back can leave them out. */
export const riskFields = (risks: string[]): string[] => ANC_RISKS.filter((r) => risks.includes(r.label)).map((r) => r.field);

const REFER = 'Aaj hi ANM ya PHC ko refer karein.';

/** Spoken, with the values that raised it: "Dhyan dein: BP 150 by 100 high hai, Hb 6.5 bahut kam hai. Aaj hi …" */
export function riskSpeech(v: FormValues, risks: string[]): string {
  const said = ANC_RISKS.filter((r) => risks.includes(r.label)).map((r) => r.say(v));
  return said.length ? `Dhyan dein: ${said.join(', ')}. ${REFER}` : '';
}
