import type { FieldResult, FormSchema, FormValue, FormValues } from './types';
import { formatOptionDisplay, toFieldInput } from './fieldAdapter';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? `${d} ${MON[m - 1]} ${y}` : iso;
};
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const DOSE: Record<string, string> = { '1st': 'pehla', '2nd': 'dusra', Booster: 'booster' };
const SIGN: Record<string, string> = { bleeding: 'khoon aana', headache: 'tez sar dard', swelling: 'sujan', fever: 'bukhar' };

// Turn a server result into what the input shows
export function toInput(form: FormSchema, id: string, r: FieldResult): FormValue {
  return toFieldInput(form.fields.find((x) => x.id === id), r);
}

// Same risk rules as the server, so manual edits update the alert too
export function ancRisks(v: FormValues): string[] {
  const out: string[] = [];
  const [sys, dia] = String(v.bp || '/').split('/').map((x) => (x ? Number(x) : NaN));
  if (sys >= 140 || dia >= 90) out.push('High BP');
  if (v.hb !== undefined && v.hb !== '' && Number(v.hb) < 7) out.push('Severe anaemia (Hb below 7)');
  if (Array.isArray(v.signs) && v.signs.length) out.push('Danger sign reported');
  return out;
}

export const riskText = (risks: string[]) =>
  risks.length ? `Dhyan dein: ${risks.join(', ')}. Aaj hi ANM ya PHC ko refer karein.` : '';

// The sentence VaaniConnect says back. `only` = ids changed by a correction.
export function readBack(form: FormSchema, v: FormValues, results: Record<string, FieldResult>, risks: string[], only?: string[]): string {
  const has = (id: string) => (!only || only.includes(id)) && v[id] !== undefined && v[id] !== '' && !(Array.isArray(v[id]) && !v[id].length && !results[id]);
  const parts: string[] = [];
  if (form.engine === 'anc') {
    if (has('name')) parts.push(`${v.name}${has('village') ? ', ' + v.village : ''}`);
    else if (has('village')) parts.push(String(v.village));
    if (has('months')) parts.push(`${v.months} mahine`);
    if (has('bp')) { const [s, d] = String(v.bp).split('/'); parts.push(`BP ${s} by ${d || 'kitna?'}`); }
    if (has('hb')) parts.push(`Hb ${v.hb}`);
    if (has('ifa')) parts.push(`IFA ${v.ifa} goli`);
    if (has('td')) parts.push(`Td ${DOSE[String(v.td)] || v.td}`);
    if (results.signs && (!only || only.includes('signs'))) {
      const s = (v.signs as string[]) || [];
      parts.push(s.length ? s.map((x) => SIGN[x] || x).join(', ') : 'koi dikkat nahi');
    }
    if (has('next')) parts.push(`Agla checkup ${fmtDate(String(v.next))}`);
  } else {
    for (const f of form.fields) {
      if (!has(f.id)) continue;
      const label = f.label.split(' · ')[0];
      const val = v[f.id];
      if (f.type === 'date') parts.push(`${label} ${fmtDate(String(val))}`);
      else if (f.type === 'bp') {
        const [s, d] = String(val).split('/');
        parts.push(`${label} ${s} by ${d || 'kitna?'}`);
      } else if (f.type === 'checkboxes') {
        const list = Array.isArray(val) ? val : [];
        parts.push(list.length ? `${label} ${list.map((id) => formatOptionDisplay(f, id)).join(', ')}` : `${label} koi nahi`);
      } else if (f.type === 'dropdown') {
        parts.push(`${label} ${formatOptionDisplay(f, String(val))}`);
      } else {
        parts.push(`${label} ${val}`);
      }
    }
  }
  let t = (parts.map(cap).join('. ') || 'Kuch samajh nahi aaya') + (only ? ' kar diya.' : '.');
  const unsure = Object.entries(results).filter(([, r]) => r.status === 'unsure' && r.note).map(([, r]) => r.note);
  if (unsure.length) t += ' Dhyan dein: ' + unsure.join('; ') + '.';
  if (!only && form.engine === 'anc') {
    const missing = (['name', 'months', 'bp', 'hb'] as const).filter((k) => !results[k]);
    if (missing.length) t += ` ${missing.map((k) => ({ name: 'Naam', months: 'Mahine', bp: 'BP', hb: 'Hb' })[k]).join(', ')} nahi mila.`;
  }
  if (risks.length) t += ' ' + riskText(risks);
  return t + (only ? ' Aur kuch?' : ' Sahi hai?');
}
