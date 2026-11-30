import { FILLER, K, NEG, type Token } from './normalize';
import { numberAt, type NumberMatch } from './numbers';

export interface OptionItem {
  label: string;
  syn?: string[];
}

export interface OptionMatch {
  option: string;
  exact: boolean;
  dist: number;
  len: number;
  start: number;
  end: number;
}

export function kwAt(T: Token[], i: number, kws: string[][]): number {
  for (const k of kws) {
    if (!k.length) continue;
    if (k.every((p, d) => T[i + d] && T[i + d].n === p)) return k.length;
    if (k.length === 2 && T[i] && T[i].n === k[0] + k[1]) return 1;
    if (k.length === 1 && k[0].length >= 4 && T[i] && T[i + 1] && T[i + 1].n !== ',' && T[i].n + T[i + 1].n === k[0]) return 2;
  }
  return 0;
}

export function skip(T: Token[], j: number, extra?: Set<string>): number {
  while (j < T.length && (FILLER.has(T[j].n) || (extra && extra.has(T[j].n)))) j++;
  return j;
}

/** Follow self-correction chains ("130 nahi 140") and keep the final spoken value. */
export function corrected<R extends { end: number }>(
  T: Token[],
  j: number,
  parse: (tokens: Token[], idx: number) => R | null,
): R | null {
  let k = j;
  while (k < T.length && (T[k].n === ',' || FILLER.has(T[k].n))) k++;
  if (T[k] && NEG.has(T[k].n)) {
    const v = parse(T, skip(T, k + 1));
    if (v) return corrected(T, v.end, parse) || v;
  }
  return null;
}

/** Return the token slice after the last negation word when present. */
export function afterLastNeg(seg: Token[]): Token[] {
  for (let i = seg.length - 2; i >= 0; i--) {
    if (NEG.has(seg[i].n)) return seg.slice(i + 1);
  }
  return seg;
}

/** Find a number right after a keyword (with correction), else right before it. */
export function numNear(T: Token[], kws: string[][], extra?: Set<string>): NumberMatch | null {
  let found: NumberMatch | null = null;
  for (let i = 0; i < T.length; i++) {
    const L = kwAt(T, i, kws);
    if (!L) continue;
    let v = numberAt(T, skip(T, i + L, extra));
    if (v) {
      v = corrected(T, v.end, numberAt) || v;
      found = v;
      continue;
    }
    let b = i - 1;
    while (b >= 0 && (FILLER.has(T[b].n) || (extra && extra.has(T[b].n)))) b--;
    for (let s = Math.max(0, b - 3); s <= b; s++) {
      const q = numberAt(T, s);
      if (q && q.end === b + 1) { found = q; break; }
    }
  }
  return found;
}

/** Damerau-Levenshtein distance (handles adjacent letter swaps like Belah <-> Belha). */
export function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let pp = prev;
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      }
    }
    pp = prev;
    prev = cur;
  }
  return prev[n];
}

/** Match a multi-token normalized phrase at T[i], allowing exact split/merged word boundaries ("ram pur" <-> "rampur"). */
export function phraseMatchAt(
  T: Token[],
  i: number,
  to: number,
  nm: string[],
): { dist: number; len: number; end: number } | null {
  if (!nm.length) return null;
  if (i + nm.length <= to) {
    let dist = 0;
    let ok = true;
    for (let d = 0; d < nm.length && ok; d++) {
      const e = lev(T[i + d].n, nm[d]);
      if (e > (nm[d].length >= 5 ? 1 : 0)) ok = false;
      else dist += e;
    }
    if (ok) return { dist, len: nm.length, end: i + nm.length };
  }
  // 2 spoken tokens -> 1 dictionary token (e.g. "ram pur" -> "rampur")
  if (nm.length === 1 && i + 1 < to && T[i].n !== ',' && T[i + 1].n !== ',') {
    const joined = T[i].n + T[i + 1].n;
    if (joined === nm[0]) return { dist: 0, len: 1, end: i + 2 };
  }
  // 1 spoken token -> 2 dictionary tokens (e.g. "bloodpressure" -> "blood pressure")
  if (nm.length === 2 && i < to && T[i].n === nm[0] + nm[1]) {
    return { dist: 0, len: 2, end: i + 1 };
  }
  return null;
}

export function matchOptAt(T: Token[], i: number, to: number, opt: OptionItem): OptionMatch | null {
  let best: OptionMatch | null = null;
  for (const nm of K([opt.label, ...(opt.syn || [])])) {
    const hit = phraseMatchAt(T, i, to, nm);
    if (hit && (!best || hit.dist < best.dist || (hit.dist === best.dist && hit.len > best.len))) {
      best = { option: opt.label, exact: hit.dist === 0, dist: hit.dist, len: hit.len, start: i, end: hit.end };
    }
  }
  return best;
}

export function matchOption(T: Token[], from: number, to: number, options: OptionItem[]): OptionMatch | null {
  let best: OptionMatch | null = null;
  for (const opt of options) {
    for (let i = from; i < to; i++) {
      const m = matchOptAt(T, i, to, opt);
      if (m && (!best || m.dist < best.dist || (m.dist === best.dist && m.len > best.len))) best = m;
    }
  }
  return best;
}

/** Match an option while honoring inline corrections ("Rampur nahi Ramnagar"). */
export function matchOptionCorrected(T: Token[], from: number, to: number, options: OptionItem[]): OptionMatch | null {
  let m = matchOption(T, from, to, options);
  while (m) {
    let k = m.end;
    while (k < to && FILLER.has(T[k].n)) k++;
    if (k < to && NEG.has(T[k].n)) {
      const nextM = matchOption(T, skip(T, k + 1), to, options);
      if (nextM) { m = nextM; continue; }
    }
    break;
  }
  return m;
}

