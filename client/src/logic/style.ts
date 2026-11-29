// Says the same thing in different words, so VaaniConnect does not sound like a recording.
// Each reply is split into sentences; a sentence that matches a known pattern is said one of a few ways,
// never the same way twice in a row. Meaning never changes: values in the sentence are kept as they are.
// Applied once, just before a reply is shown and spoken. Pure TypeScript: no React, no DOM.

type Rule = [RegExp, string[]];

// First match wins, so specific sentences come before general ones. Variant 0 is the plain wording.
const RULES: Rule[] = [
  [/^Sahi hai\?$/, ['Sahi hai?', 'Sab sahi hai?', 'Theek hai na?']],
  [/^Samajh nahi aaya\.$/, ['Samajh nahi aaya.', 'Maaf kijiye, samajh nahi aaya.', 'Ye samajh nahi aaya.']],
  [/^Sab bhar gaya\.$/, ['Sab bhar gaya.', 'Ho gaya, sab bhar gaya.', 'Form poora ho gaya.']],
  [/^Baaki bhi bhar diya\.$/, ['Baaki bhi bhar diya.', 'Baaki sab bhar diya.']],
  [/^Sab clear kar diya\.$/, ['Sab clear kar diya.', 'Sab hata diya.', 'Form khaali kar diya.']],
  [/^Pichla badlav wapas kar diya\.$/, ['Pichla badlav wapas kar diya.', 'Wapas kar diya.', 'Pehle jaisa kar diya.']],
  [/^Kya badalna hai\?$/, ['Kya badalna hai?', 'Kya theek karna hai?']],
  [/^Baaki screen par dekhiye\.$/, ['Baaki screen par dekhiye.', 'Baaki screen par hai.']],
  [/^Theek hai\.$/, ['Theek hai.', 'Achha.', 'Ji.']],
  // no "Ji, …" opener: it doubles up with the name ("Ji, Rekha ji")
  [/^Theek hai, (.+)$/, ['Theek hai, $1', 'Achha, $1', 'Haan, $1']],
  [/^(.+) kar diya\.$/, ['$1 kar diya.', 'Theek hai, $1.', '$1, badal diya.']],
  [/^(.+) suna, sahi hai\?$/, ['$1 suna, sahi hai?', '$1 suna, theek hai?', 'Maine $1 suna, sahi?']],
  [/^(.+) hoga, sahi hai\?$/, ['$1 hoga, sahi hai?', '$1 hoga, theek hai?']],
  [/^(.+) nahi mila\.$/, ['$1 nahi mila.', '$1 bhi bataiye.']],
  [/^(.+) nahi mile\.$/, ['$1 nahi mile.', '$1 bhi bataiye.']],
  [/^(.+) kitna hai\?$/, ['$1 kitna hai?', '$1 kitna aaya?']],
];

/** Sentence ends: ". ", "? ", "! " (not the dot in "9.5" or "5 Dec 2026"). */
const split = (text: string) => text.split(/(?<=[.?!])\s+/).filter(Boolean);

export type Styler = (text: string) => string;

/** A styler that remembers the last wording per pattern. `rand` is for tests. */
export function createStyler(rand: () => number = Math.random): Styler {
  const last = new Map<number, number>();
  const sentence = (s: string) => {
    const i = RULES.findIndex(([re]) => re.test(s));
    if (i < 0) return s;
    const [re, variants] = RULES[i];
    const choices = variants.map((_, k) => k).filter((k) => variants.length < 2 || k !== last.get(i));
    const k = choices[Math.min(choices.length - 1, Math.floor(rand() * choices.length))];
    last.set(i, k);
    return s.replace(re, variants[k]);
  };
  return (text) => split(text).map(sentence).join(' ');
}
