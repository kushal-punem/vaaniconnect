export interface Token {
  o: string;
  n: string;
}

// ---------- Devanagari -> Roman (rough, good enough for matching) ----------
const CONS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', ळ: 'l',
};
const VOW: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ii', उ: 'u', ऊ: 'uu',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri', ऑ: 'o',
};
const MAT: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o', 'ॅ': 'e',
};
const DIG: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

export function translit(word: string): string {
  const ch = [...word.normalize('NFC')];
  if (!ch.some((c) => /[\u0900-\u097f]/.test(c))) return word;
  let out = '';
  for (let i = 0; i < ch.length; i++) {
    let c = ch[i];
    if (ch[i + 1] === '़' && CONS[c + '़']) { c += '़'; i++; }
    if (DIG[c]) { out += DIG[c]; continue; }
    // Common conjunct ज्ञ -> gy (e.g. gyaan)
    if (c === 'ज' && ch[i + 1] === '्' && ch[i + 2] === 'ञ') {
      out += 'gy';
      i += 2;
      const n = ch[i + 1];
      if (!MAT[n] && i + 1 < ch.length) out += 'a';
      continue;
    }
    if (CONS[c]) {
      out += CONS[c];
      const n = ch[i + 1];
      if (n === '्') { i++; continue; }        // virama: no vowel
      if (MAT[n]) continue;                     // vowel sign follows
      if (i + 1 >= ch.length) continue;         // inherent vowel dropped at word end
      // medial schwa deletion: vowel + C(a) + C+vowel-sign -> drop 'a' (raamapur -> raampur)
      const prevVowel = /[aeiou]$/.test(out.slice(0, -CONS[c].length));
      const n2 = ch[i + 2];
      if (prevVowel && out.length > CONS[c].length && CONS[n] && MAT[n2]) continue;
      out += 'a';
      continue;
    }
    if (MAT[c]) out += MAT[c];
    else if (VOW[c]) out += VOW[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c === 'ः') out += 'h';
    else out += c;
  }
  return out;
}

/** Canonical Roman form: lowercase, Devanagari transliterated, phonetic/dialect variants collapsed. */
export function norm(word: string): string {
  if (/^\d+\.\d+$/.test(word)) return word;
  const w = translit(word)
    .toLowerCase()
    .replace(/[^a-z0-9/]/g, '')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/w/g, 'v')
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/z/g, 'j')
    .replace(/chh/g, 'ch');
  return w.replace(/([a-z])\1+/g, '$1');
}

export const S = (list: string[]): Set<string> => new Set(list.map(norm));
export const K = (list: string[]): string[][] =>
  list.map((s) => s.split(/[\s\-]+/).map(norm).filter(Boolean));

/** Split input into normalized tokens while preserving comma boundaries, decimals, numeric dates, and email dots. */
export function tokenize(text: string): Token[] {
  const t = String(text)
    .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, (m) => m.replace(/\./g, '\u2024'))
    .replace(/(\d{1,2})\.(\d{1,2})\.(\d{4})/g, '$1 $2 $3')
    .replace(/(\d)\s*\/\s*(\d)/g, '$1 / $2')
    .replace(/(\d)\.(\d)/g, '$1\u2024$2')
    .replace(/([a-z\u0900-\u097f])(\d|[\u0966-\u096f])/gi, '$1 $2')
    .replace(/[-–—]/g, ' ')
    .replace(/[,.;!?।॥|:]/g, ' , ')
    .replace(/\u2024/g, '.');
  return t
    .split(/\s+/)
    .filter(Boolean)
    .map((o) => ({ o, n: o === ',' ? ',' : norm(o) }))
    .filter((x) => x.n !== '');
}

export const FILLER = S([
  'ki', 'ka', 'ke', 'ko', 'hai', 'he', 'h', 'tha', 'thi', 'the',
  'di', 'diye', 'diya', 'de', 'gai', 'gaya', 'gail', 'bhail',
  'laga', 'lagi', 'lage', 'lagal', 'hua', 'hui', 'huya',
  'aur', 'or', 'and', 'is', 'was', 'at', 'of', 'to', 'for', 'from', 'with',
  'me', 'mein', 'mai', 'se', 'pe', 'par', 'tak',
  'ji', 'didi', 'behen', 'bhi', 'ab', 'abhi', 'kul', 'wala', 'wali', 'vala', 'vali',
  'bate', 'baate', 'bani', 'raha', 'rahi', 'rahe', 'bas', 'sirf', 'mila', 'mili', 'mile',
  'mera', 'meri', 'hamar', 'hamra', 'unka', 'unki', 'iska', 'uski',
  ',',
]);

export const NEG = S([
  'nahi', 'nahin', 'nai', 'naikhe', 'naikhi', 'naa', 'na',
  'no', 'not', 'mat', 'galat', 'none', 'nothing', 'nil',
]);

export const PRE_NEG = S([
  'no', 'not', 'without', 'bina', 'naikhe', 'naikhi', 'none', 'nothing', 'nil', 'mat',
]);

export const YES = S([
  'haan', 'han', 'ha', 'haanji', 'hanji', 'haji',
  'yes', 'ok', 'okay', 'sahi', 'theek', 'thik', 'bilkul', 'correct', 'hm', 'hmm',
]);
