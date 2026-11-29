export type FieldStatus = 'ok' | 'unsure' | 'missing';

export interface FormField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'phone' | 'date' | 'dropdown' | 'checkboxes' | 'bp';
  options?: string[];
  optionLabels?: string[];
  syn?: string[];
  min?: number;
  max?: number;
  /** Asked by voice follow-up when missing. */
  required?: boolean;
  /** Spoken question for the follow-up, when the default one does not sound right. */
  question?: string;
  /**
   * After a fill, 'value' reads this field's value back; 'silent' only counts it ("Baaki bhi bhar diya").
   * Default: required fields are read back, the rest are silent.
   */
  speak?: 'value' | 'silent';
  /** How the value is said: {} is the value, {first} its first word ("{} mahine", "{first} ji"). */
  phrase?: string;
  /** Hindi words for option values when spoken: {"2nd": "dusra", "headache": "tez sar dard"}. */
  say?: Record<string, string>;
  /**
   * For a known person (same name submitted before): 'carry' fills this field from the last visit when
   * nothing was said for it; 'add-months' suggests the last value plus the months since (a guess to confirm).
   */
  recall?: 'carry' | 'add-months';
  /** Which way is worse ('up' for BP, 'down' for Hb): a change that way since the last visit is said. */
  trend?: 'up' | 'down';
  /** The smallest change worth saying (default 1). */
  trendStep?: number;
}

export interface FormSchema {
  id: string;
  title: string;
  subtitle?: string;
  engine?: 'anc' | 'generic';
  samples?: string[];
  correctionSample?: string;
  fields: FormField[];
}

export interface FieldResult {
  value: unknown; status: FieldStatus; note?: string; label?: string; sys?: number; dia?: number | null;
  /** Unsure option fields: other options nearly as close to what was heard ("Ranpur": Rampur, then Dhanpur). */
  alts?: string[];
}

// Voice commands found in the sentence, in spoken order (only those after the last clear-all)
export type Op =
  | { op: 'clear_all' } | { op: 'clear'; field: string } | { op: 'undo' }
  | { op: 'ask_clear' }                                 // bare "clear karo": ask before clearing
  | { op: 'skip' } | { op: 'back' } | { op: 'stop' }    // follow-up: "chhod do", "pichla", "ruko"
  | { op: 'confirm' } | { op: 'reject' };               // "haan" / "nahi" to a question

export interface ExtractResponse { confirm: boolean; values: Record<string, FieldResult>; risks: string[]; ops?: Op[]; rest?: string }
export interface CommandsResponse { ops: Op[]; rest: string }

// What the form currently shows: text for inputs, string[] for checkboxes
export type FormValues = Record<string, string | string[]>;
/** `alts`: other options to offer for an unsure value ("Gaon Rampur ya Dhanpur?"). */
export type FormStatus = Record<string, { status: FieldStatus; note?: string; alts?: string[] }>;

export interface Engines { speech: string; understanding: string; wispr: boolean; ai: boolean }
