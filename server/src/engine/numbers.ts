import { norm, S, type Token } from './normalize';

export interface NumberMatch {
  value: number;
  end: number;
}

const NUM_RAW: Record<string, number> = {
  shunya: 0, zero: 0, sifar: 0,
  ek: 1, one: 1, do: 2, two: 2, teen: 3, tin: 3, three: 3, chaar: 4, char: 4, four: 4,
  paanch: 5, panch: 5, five: 5, chhe: 6, chhah: 6, chah: 6, six: 6,
  saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9,
  das: 10, ten: 10, gyarah: 11, gyara: 11, eleven: 11, barah: 12, bara: 12, twelve: 12,
  terah: 13, tera: 13, thirteen: 13, chaudah: 14, chauda: 14, fourteen: 14,
  pandrah: 15, pandra: 15, fifteen: 15, solah: 16, sola: 16, sixteen: 16,
  satrah: 17, satra: 17, seventeen: 17, atharah: 18, athara: 18, eighteen: 18,
  unnis: 19, nineteen: 19,
  bees: 20, twenty: 20, ikkis: 21, ekis: 21, bais: 22, baais: 22, teis: 23, chaubis: 24,
  pachchis: 25, pachis: 25, chhabbis: 26, chhabis: 26, sattais: 27, atthais: 28, untis: 29,
  tees: 30, thirty: 30, ikattis: 31, iktis: 31, battis: 32, taintis: 33, tetis: 33,
  chautis: 34, chauntis: 34, paintis: 35, chhattis: 36, chhatis: 36, saintis: 37, saitis: 37,
  adtis: 38, artis: 38, untalis: 39, unchalis: 39,
  chalis: 40, chaalis: 40, forty: 40, iktalis: 41, bayalis: 42, byalis: 42,
  taintalis: 43, tetalis: 43, chauwalis: 44, chawalis: 44, paintalis: 45,
  chhiyalis: 46, saintalis: 47, adtalis: 48, artalis: 48, unchas: 49,
  pachas: 50, pachaas: 50, fifty: 50, ikyawan: 51, ekawan: 51, bawan: 52, tirpan: 53,
  chauwan: 54, chawan: 54, chavvan: 54, pachpan: 55, chhappan: 56, chhapan: 56, sattawan: 57, atthawan: 58, unsath: 59,
  saath: 60, sixty: 60, iksath: 61, basath: 62, tirsath: 63, chausath: 64,
  painsath: 65, chhiyasath: 66, sarsath: 67, arsath: 68, unhattar: 69,
  sattar: 70, seventy: 70, ikhattar: 71, ikhatar: 71, bahattar: 72, tihattar: 73, chauhattar: 74,
  pachhattar: 75, chhihattar: 76, sathattar: 77, athhattar: 78, unasi: 79, unyasi: 79,
  assi: 80, eighty: 80, ikyasi: 81, ekyasi: 81, bayasi: 82, byasi: 82, tirasi: 83,
  chaurasi: 84, pachasi: 85, chhiyasi: 86, sattasi: 87, athasi: 88, nawasi: 89, navasi: 89,
  nabbe: 90, ninety: 90, ikyanve: 91, ekyanbe: 91, bayanve: 92, bayanbe: 92,
  tiranve: 93, tiranbe: 93, chauranve: 94, chauranbe: 94, pachanve: 95, pachanbe: 95,
  chhiyanve: 96, chhiyanbe: 96, sattanve: 97, sattanbe: 97, atthanve: 98, atthanbe: 98,
  ninyanve: 99, ninyanbe: 99,
};

export const NUM: Record<string, number> = {};
for (const [k, v] of Object.entries(NUM_RAW)) NUM[norm(k)] = v;

const FRAC_RAW: Record<string, number> = { aadha: 0.5, adha: 0.5, half: 0.5, dedh: 1.5, derh: 1.5, dhai: 2.5, adhai: 2.5 };
const FRAC: Record<string, number> = {};
for (const [k, v] of Object.entries(FRAC_RAW)) FRAC[norm(k)] = v;

const SAADHE = S(['saadhe', 'sadhe', 'sade', 'sarhe', 'sarha']);
const SAVA = S(['sava', 'sawa']);
const PAUNE = S(['paune', 'pauna']);
const HUNDRED = S(['sau', 'hundred']);
const THOUSAND = S(['hazaar', 'hajar', 'thousand']);
const POINT = S(['point', 'paint', 'dashamlav', 'decimal', 'desimal', 'dot']);
const DOUBLE = S(['double', 'dabal']);
const TRIPLE = S(['triple', 'tripal']);
const isDigits = (t: string) => /^\d+(\.\d+)?$/.test(t);

function baseNumberAt(T: Token[], i: number): NumberMatch | null {
  if (i >= T.length) return null;
  let cur = 0, total = 0, j = i, used = false, lastHundred = false;
  while (j < T.length) {
    const w = T[j].n;
    if (isDigits(w)) {
      if (!used) { cur = parseFloat(w); used = true; j++; lastHundred = false; continue; }
      if (lastHundred) { cur += parseFloat(w); j++; lastHundred = false; continue; }
      break;
    }
    if (w in FRAC && !used) {
      cur = FRAC[w];
      used = true;
      lastHundred = false;
      j++;
      continue;
    }
    if (w in NUM) {
      const n = NUM[w];
      if (!used) cur = n;
      else if (lastHundred) cur += n;                                                             // ek sau tees = 130
      else if (Number.isInteger(cur) && cur > 0 && cur < 10 && n >= 10 && n < 100) cur = cur * 100 + n; // one thirty = 130
      else if (Number.isInteger(cur) && cur % 100 >= 20 && cur % 10 === 0 && n < 10) cur += n;  // twenty five / one thirty four
      else break;
      used = true; lastHundred = false; j++; continue;
    }
    if (lastHundred && (w === 'and' || w === norm('aur')) && T[j + 1] && (isDigits(T[j + 1].n) || T[j + 1].n in NUM)) {
      j++;
      continue;
    }
    if (HUNDRED.has(w) && !lastHundred) { cur = (cur || 1) * 100; used = true; lastHundred = true; j++; continue; }
    if (THOUSAND.has(w)) { total += (cur || 1) * 1000; cur = 0; used = true; lastHundred = true; j++; continue; }
    break;
  }
  if (used && T[j] && POINT.has(T[j].n) && T[j + 1]) {
    let frac = '';
    let k = j + 1;
    if (/^\d+$/.test(T[k].n)) {
      frac = T[k].n;
      k++;
    } else {
      while (k < T.length) {
        const d = T[k].n;
        const dv = /^\d$/.test(d) ? String(d) : (d in NUM && NUM[d] < 10 ? String(NUM[d]) : null);
        if (dv == null) break;
        frac += dv;
        k++;
      }
    }
    if (frac) {
      cur += parseFloat(`0.${frac}`);
      j = k;
    }
  }
  return used ? { value: total + cur, end: j } : null;
}

/** Parse numeric expressions at token index i, including Hindi fractions (saadhe/sava/paune/dedh/dhai). */
export function numberAt(T: Token[], i: number): NumberMatch | null {
  if (i >= T.length) return null;
  const w = T[i].n;
  const fracOffset = SAADHE.has(w) ? 0.5 : SAVA.has(w) ? 0.25 : PAUNE.has(w) ? -0.25 : null;
  if (fracOffset != null) {
    const next = baseNumberAt(T, i + 1);
    if (!next) return null;
    if (next.value >= 100 && next.value % 100 === 0) {
      const base = HUNDRED.has(T[i + 1]?.n || '') && fracOffset === -0.25 ? 100 : next.value;
      return { value: base + fracOffset * 100, end: next.end };
    }
    return { value: next.value + fracOffset, end: next.end };
  }
  return baseNumberAt(T, i);
}

/** Normalize spoken phone digit sequences ("double 9...", "+91 98765 43210", "09876543210"). */
export function extractPhoneDigits(
  tokens: Token[],
  contiguousOnly = false,
): { digits: string; firstIndex: number; lastIndex: number } {
  let digits = '';
  let firstIndex = -1;
  let lastIndex = -1;
  const finish = (d: string) => {
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return d;
  };
  const isCompleteIndian = (d: string) =>
    (d.length === 10 && !d.startsWith('91') && !d.startsWith('0')) ||
    (d.length === 11 && d.startsWith('0')) ||
    (d.length === 12 && d.startsWith('91'));

  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i].n;
    const rep = DOUBLE.has(w) ? 2 : TRIPLE.has(w) ? 3 : 0;
    if (rep > 0 && i + 1 < tokens.length) {
      const nxt = tokens[i + 1].n;
      const d = /^\d$/.test(nxt) ? nxt : (nxt in NUM && NUM[nxt] < 10 ? String(NUM[nxt]) : '');
      if (d) {
        if (firstIndex < 0) firstIndex = i;
        digits += d.repeat(rep);
        i++;
        lastIndex = i + 1;
        if (contiguousOnly && isCompleteIndian(digits)) break;
        continue;
      }
    }
    if (/^\d+$/.test(w)) {
      if (firstIndex < 0) firstIndex = i;
      digits += w;
      lastIndex = i + 1;
      if (contiguousOnly && isCompleteIndian(digits)) break;
    } else if (w in NUM && NUM[w] < 10) {
      if (firstIndex < 0) firstIndex = i;
      digits += String(NUM[w]);
      lastIndex = i + 1;
      if (contiguousOnly && isCompleteIndian(digits)) break;
    } else if (contiguousOnly && w !== ',') {
      if (digits.length === 10) break;
      digits = '';
      firstIndex = -1;
      lastIndex = -1;
    }
  }
  return { digits: finish(digits), firstIndex, lastIndex };
}
