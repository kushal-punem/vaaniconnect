// When has the user finished speaking? Chrome's own end-of-speech cuts people off at the first pause
// ("BP ek sau tees… by… nabbe"). Instead the mic stays open and the app waits for silence: a short wait
// when the sentence sounds finished, a long one when it ends mid-thought: on a joining word ("by",
// "aur"), a number still being said ("ek sau"), or a field name with no value yet ("BP", "gaon").
// Works on Roman and Devanagari text. Pure TypeScript: no React, no DOM.
import { translit } from './echo';

/** Silence (ms) after which a finished-sounding sentence ends. */
export const END_SHORT = 900;
/** Silence (ms) allowed when the sentence ends mid-thought. */
export const END_LONG = 2200;

/** A word as plain lowercase Roman letters, vowel length and doubled letters ignored. */
const norm = (w: string) =>
  translit(w).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1');

// A sentence does not end on these. Field names whose value comes after them; "mahine" is not here
// ("saat mahine": the value came first).
const OPEN_WORDS = [
  // joining words
  'by', 'bay', 'bai', 'baay', 'aur', 'and', 'or', 'ya', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'me', 'par', 'phir', 'fir', 'then',
  'बाय', 'और', 'या', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'फिर',
  // a number still being said
  'sau', 'so', 'hazar', 'hajar', 'hundred', 'thousand', 'point', 'dashamlav',
  'सौ', 'हजार', 'हज़ार', 'दशमलव', 'प्वाइंट', 'पॉइंट',
  // a field name, value still to come
  'bp', 'bipi', 'hb', 'echbi', 'ifa', 'td', 'tidi', 'naam', 'name', 'gaon', 'ganv', 'gav', 'village', 'umar', 'umr', 'age',
  'mobile', 'number', 'tarikh', 'date', 'checkup', 'agla', 'yojana', 'scheme',
  'बीपी', 'एचबी', 'आईएफए', 'टीडी', 'नाम', 'गांव', 'गाँव', 'उम्र', 'मोबाइल', 'नंबर', 'तारीख', 'चेकअप', 'अगला', 'योजना',
].map(norm);
const OPEN = new Set(OPEN_WORDS);

/** Does the text end mid-thought? */
export function soundsUnfinished(text: string): boolean {
  const words = text.trim().split(/[\s,।|]+/).filter(Boolean);
  if (!words.length) return false;
  const last = norm(words[words.length - 1]);
  if (OPEN.has(last)) return true;
  // "bukhar nahi" is finished; "nahi nahi" is not: the right value is coming
  const no = (w: string) => w === 'nahi' || w === 'nahin';   // "नहीं" -> nahin
  return words.length >= 2 && no(last) && no(norm(words[words.length - 2]));
}

/** How long to wait in silence before the sentence ends. */
export const endDelay = (text: string): number => (soundsUnfinished(text) ? END_LONG : END_SHORT);
