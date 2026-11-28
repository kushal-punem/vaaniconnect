// Focused extraction: VaaniConnect just asked about ONE field ("Gaon kaunsa hai?"), so a short answer
// ("Rampur", "ek sau tees by nabbe", "paanch December") is read as that field's value.
// Other fields are filled only when the answer names them ("nahi, Hb 9").
import type { FieldResult, FormField, FormSchema, Op } from './index';
import { namedFields, parseFollowup } from './commands';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const VE = require('./engine.js');

interface Tok { o: string; n: string }
const S = (list: string[]) => new Set(list.map((w) => VE.norm(w) as string));
const YES = S(['haan', 'han', 'ha', 'haanji', 'hanji', 'haji', 'ji', 'yes', 'ok', 'okay', 'sahi', 'theek', 'thik', 'bilkul', 'correct']);
const NEG = S(['nahi', 'nahin', 'nai', 'no', 'not', 'na', 'galat', 'wrong']);
// words that may sit around a plain yes / no: "haan sahi hai", "nahi galat hai", "koi nahi", "kuch bhi nahi"
const SOFT = S(['hai', 'he', 'h', 'ji', 'to', 'bhi', 'koi', 'kuch', 'bilkul', 'ye', 'yeh', 'wo', 'woh', 'please']);

const wordsOf = (text: string) => (VE.tokenize(text) as Tok[]).filter((t) => t.n !== ',');

export interface FocusResult { values: Record<string, FieldResult>; ops: Op[] }

/** "haan (sahi hai)" -> yes, "nahi (galat hai)" / "koi nahi" -> no, anything with content -> null */
export function plainAnswer(text: string): 'yes' | 'no' | null {
  const n = wordsOf(text).map((t) => t.n);
  if (!n.length || !n.every((w) => YES.has(w) || NEG.has(w) || SOFT.has(w))) return null;
  if (n.some((w) => NEG.has(w))) return 'no';
  return n.some((w) => YES.has(w)) ? 'yes' : null;
}

/** "haan, BP 130 by 90" -> { yes: true, body: "BP 130 by 90" }: a yes in front of a correction. */
export function leadingYes(text: string): { yes: boolean; body: string } {
  const T = VE.tokenize(text) as Tok[];
  let k = 0, yes = false;
  while (k < T.length && (T[k].n === ',' || YES.has(T[k].n))) { if (T[k].n !== ',') yes = true; k++; }
  // keep the commas: "BP 130 by 90, saat mahine" must not become "90 saat"
  return { yes, body: yes ? T.slice(k).map((t) => t.o).join(' ').replace(/\s+,/g, ',') : text };
}

export function extractFocused(
  form: FormSchema, field: FormField, text: string, current: string | undefined,
  extract: (form: FormSchema, text: string) => Record<string, FieldResult>,
): FocusResult {
  const W = wordsOf(text);
  if (!W.length) return { values: {}, ops: [] };

  const fu = parseFollowup(text);
  if (fu) return { values: {}, ops: [{ op: fu }] };

  const plain = plainAnswer(text);
  if (plain === 'yes') return { values: {}, ops: [{ op: 'confirm' }] };
  if (plain === 'no') {
    // "koi nahi" to "Koi khatre ka lakshan?" is an answer: no danger signs
    if (field.type === 'checkboxes') return { values: { [field.id]: { value: [], status: 'ok', note: 'No problems reported' } }, ops: [] };
    return { values: {}, ops: [{ op: 'reject' }] };
  }

  // "haan, Rampur" -> "Rampur"
  const { body } = leadingYes(text);

  const named = namedFields(form, body);
  const prefix = field.syn?.[0] || field.label.split('·')[0].replace(/\([^)]*\)/g, '').trim();
  const all = extract(form, named.has(field.id) ? body : `${prefix} ${body}`);

  // BP asked as "BP 130 suna. Neeche wala kitna hai?": "nabbe" alone is the lower number
  const bp = all[field.id];
  const sys = /^(\d+)\/$/.exec(current || '')?.[1];
  if (field.type === 'bp' && sys && (!bp || bp.dia == null)) {
    const again = extract(form, `${prefix} ${sys} by ${body}`)[field.id];
    if (again && again.dia != null) all[field.id] = again;
  }

  const values: Record<string, FieldResult> = {};
  for (const [id, r] of Object.entries(all)) if (id === field.id || named.has(id)) values[id] = r;
  return { values, ops: [] };
}
