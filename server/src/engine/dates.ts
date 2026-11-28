import { norm, S, type Token } from './normalize';
import { numberAt } from './numbers';

export interface DateMatch {
  date: Date;
  end: number;
}

const MONTHS = [
  ['january', 'janvari', 'janavari', 'jan'],
  ['february', 'farvari', 'faravari', 'feb'],
  ['march', 'marc'],
  ['april', 'aprail', 'apral'],
  ['may', 'mai', 'mayi'],
  ['june', 'jun'],
  ['july', 'julai'],
  ['august', 'agast', 'agst'],
  ['september', 'sitambar', 'sitanbar', 'sept', 'sep'],
  ['october', 'aktubar', 'aktobar', 'oct'],
  ['november', 'navambar', 'navanbar', 'nov'],
  ['december', 'disambar', 'disanbar', 'dishambar', 'dec'],
].map((a) => a.map(norm));

const monthIdx = (t: string) => MONTHS.findIndex((a) => a.includes(t));
const WEEK = S(['hafte', 'hapte', 'week', 'weeks', 'saptah']);
const DAYS = S(['din', 'day', 'days', 'roz']);
const MONTH_WORD = S(['mahine', 'mahina', 'month', 'months', 'maah']);
const YEAR_WORD = S(['saal', 'sal', 'year', 'years', 'varsh']);
const NEXT_WORD = S(['agle', 'agli', 'agla', 'next']);
const AFTER_WORD = S(['baad', 'bad', 'after', 'later']);
const TODAY_WORD = S(['aaj', 'today']);
const TOMORROW_WORD = S(['kal', 'tomorrow']);
const DAY_AFTER_WORD = S(['parso', 'parson']);
const ORD_DAY: Record<string, number> = {};
for (const [k, v] of Object.entries({
  pehli: 1, pahli: 1, dusri: 2, doosri: 2, tisri: 3, teesri: 3, chauthi: 4, paanchvi: 5, panchvi: 5,
  chhati: 6, chhathi: 6, saatvi: 7, satvi: 7, aathvi: 8, athvi: 8, nauvi: 9, dasvi: 10,
})) ORD_DAY[norm(k)] = v;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  // Clamp month overflow (e.g. Jan 31 + 1 month -> Feb 28/29)
  if (d.getMonth() !== (base.getMonth() + months) % 12) d.setDate(0);
  return d;
}

/** Find the first date expression inside [from, to) and return both Date and ending token index. */
export function dateAt(T: Token[], from: number, to: number, today = new Date()): DateMatch | null {
  const limit = Math.min(T.length, to);
  for (let j = from; j < limit; j++) {
    const w = T[j].n;

    if (TODAY_WORD.has(w)) return { date: new Date(today.getFullYear(), today.getMonth(), today.getDate()), end: j + 1 };
    if (TOMORROW_WORD.has(w)) return { date: new Date(today.getTime() + 864e5), end: j + 1 };
    if (DAY_AFTER_WORD.has(w)) return { date: new Date(today.getTime() + 2 * 864e5), end: j + 1 };

    // Named month: "5 December", "paanch December", "pehli December", "December 5"
    const m = monthIdx(w);
    if (m >= 0) {
      let day: number | null = null;
      let end = j + 1;
      for (let s = Math.max(from, j - 3); s < j; s++) {
        const q = numberAt(T, s);
        if (q && q.end === j) { day = q.value; break; }
      }
      if (day == null && j > from && T[j - 1].n in ORD_DAY) {
        day = ORD_DAY[T[j - 1].n];
      }
      const after = j + 1 < limit ? numberAt(T, j + 1) : null;
      if (day == null && after && after.value >= 1 && after.value <= 31) {
        day = after.value;
        end = after.end;
      }
      if (day && day >= 1 && day <= 31) {
        let year = today.getFullYear();
        const yearTok = end < limit ? numberAt(T, end) : null;
        if (yearTok && yearTok.value >= 2000 && yearTok.value <= 2100) {
          year = yearTok.value;
          end = yearTok.end;
          return { date: new Date(year, m, day), end };
        }
        let dt = new Date(year, m, day);
        if (dt < new Date(year, today.getMonth(), today.getDate())) dt = new Date(year + 1, m, day);
        return { date: dt, end };
      }
      return null;
    }

    // Numeric date: DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD
    if (/^\d+$/.test(w)) {
      const a = Number(w);
      let k = j + 1;
      if (T[k]?.n === '/') k++;
      const bStr = T[k]?.n;
      if (bStr && /^\d+$/.test(bStr)) {
        const b = Number(bStr);
        let k2 = k + 1;
        if (T[k2]?.n === '/') k2++;
        const cStr = T[k2]?.n;
        if (cStr && /^\d+$/.test(cStr)) {
          const c = Number(cStr);
          if (a >= 2000 && a <= 2100 && b >= 1 && b <= 12 && c >= 1 && c <= 31) {
            return { date: new Date(a, b - 1, c), end: k2 + 1 };
          }
          if (c >= 2000 && c <= 2100 && b >= 1 && b <= 12 && a >= 1 && a <= 31) {
            return { date: new Date(c, b - 1, a), end: k2 + 1 };
          }
        }
      }
    }

    // Relative dates: "agle hafte", "next month", "2 hafte baad", "10 din", "2 mahine baad"
    const w2 = T[j + 1]?.n;
    if (NEXT_WORD.has(w) && w2) {
      if (WEEK.has(w2)) return { date: new Date(today.getTime() + 7 * 864e5), end: j + 2 };
      if (MONTH_WORD.has(w2)) return { date: addMonths(today, 1), end: j + 2 };
    }
    const q = numberAt(T, j);
    if (q && q.end < limit && T[q.end]) {
      const unit = T[q.end].n;
      const hasAfter = q.end + 1 < limit && AFTER_WORD.has(T[q.end + 1].n);
      const end = hasAfter ? q.end + 2 : q.end + 1;
      if (WEEK.has(unit)) return { date: new Date(today.getTime() + q.value * 7 * 864e5), end };
      if (DAYS.has(unit)) return { date: new Date(today.getTime() + q.value * 864e5), end };
      if (MONTH_WORD.has(unit) && hasAfter) return { date: addMonths(today, q.value), end };
      if (YEAR_WORD.has(unit) && hasAfter) return { date: addMonths(today, q.value * 12), end };
    }
  }
  return null;
}

export function dateFrom(T: Token[], from: number, to: number, today = new Date()): Date | null {
  return dateAt(T, from, to, today)?.date ?? null;
}

export const fmtDate = (d: Date | null): string => (d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : '');
export const isoDate = (d: Date | null): string =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
export function fromIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

