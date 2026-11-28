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

export interface FieldResult { value: unknown; status: FieldStatus; note?: string; label?: string; sys?: number; dia?: number | null }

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
export type FormStatus = Record<string, { status: FieldStatus; note?: string }>;

export interface Engines { speech: string; understanding: string; wispr: boolean; ai: boolean }
