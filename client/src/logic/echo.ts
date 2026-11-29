// Barge-in while a question is read aloud: the mic is open during TTS, so it may hear VaaniConnect's
// own voice. These helpers tell that echo apart from the user. Pure TypeScript: no React, no DOM.
// Chrome (hi-IN) writes what it hears mostly in Devanagari, while the question is Roman Hindi,
// so words are compared after a rough Devanagari -> Roman transliteration (same idea as the engine's).

const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l',
};
const VOW: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri', 'ऑ': 'o',
};
const MAT: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o',
};
const NUKTA = '़', VIRAMA = '्';

export function translit(word: string): string {
  if (!/[ऀ-ॿ]/.test(word)) return word;
  const ch = [...word.normalize('NFC')];
  let out = '';
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (c === NUKTA) continue;
    if (CONS[c]) {
      out += CONS[c];
      let n = ch[i + 1];
      if (n === NUKTA) n = ch[i + 2];
      if (n === VIRAMA || MAT[n] || i + 1 >= ch.length) continue;
      out += 'a';
    } else if (MAT[c]) out += MAT[c];
    else if (VOW[c]) out += VOW[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c !== VIRAMA) out += c;
  }
  return out;
}

/** Rough sound key: Roman, lowercase, vowels and doubled letters squeezed ("गांव" ~ "gaon", "सिरसा" ~ "sirsa"). */
export function soundKey(word: string): string {
  return translit(word).toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/[aeiou]+/g, (m, off: number) => (off === 0 ? m[0] : ''))   // keep a first vowel, drop the rest
    .replace(/w/g, 'v').replace(/z/g, 'j').replace(/ph/g, 'f');
}

const words = (s: string) => s.split(/[\s,.;!?।|:–—-]+/).filter(Boolean);
// the question as one run of sound keys, so "कौन सा" (two words) still lines up with "kaunsa" (one word)
const keyRun = (spoken: string) => words(spoken).map(soundKey).join('');
// where key `k` occurs in the run from `pos`; a key of 3+ letters may also match without its last letter
// ("गांव" -> gnv, "gaon" -> gn)
function find(run: string, k: string, pos: number): { at: number; len: number } | null {
  for (const c of k.length >= 3 ? [k, k.slice(0, -1)] : [k]) {
    const at = run.indexOf(c, pos);
    if (at >= 0) return { at, len: c.length };
  }
  return null;
}

/** True when every word heard could be VaaniConnect's own question (`spoken`) coming back through the mic. */
export function isEcho(heard: string, spoken: string): boolean {
  const run = keyRun(spoken);
  const h = words(heard).map(soundKey).filter(Boolean);
  return h.length > 0 && h.every((k) => find(run, k, 0) !== null);
}

/**
 * Remove the echo at the start of a final transcript: the longest run of heard words that follows the
 * question in order. "Gaon kaunsa hai … ya Dhanpur Rampur" -> "Rampur".
 * An answer that repeats the very next word of the question being read is lost (the user is asked again).
 */
export function stripEcho(heard: string, spoken: string): string {
  const run = keyRun(spoken);
  const h = words(heard);
  let i = 0, pos = 0;
  while (i < h.length) {
    const k = soundKey(h[i]);
    if (k) {
      const m = find(run, k, pos);
      if (!m) break;
      pos = m.at + m.len;
    }
    i++;
  }
  return h.slice(i).join(' ');
}
