export type FieldStatus = 'ok' | 'unsure' | 'missing';
export type FieldType = 'text' | 'number' | 'phone' | 'date' | 'dropdown' | 'checkboxes' | 'bp';

export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  options?: string[];
  optionLabels?: string[];
  syn?: string[];
  min?: number;
  max?: number;
  placeholder?: string;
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
  value: unknown;
  status: FieldStatus;
  note?: string;
  label?: string;
  sys?: number;
  dia?: number | null;
}

export interface ExtractResponse {
  confirm: boolean;
  values: Record<string, FieldResult>;
  risks: string[];
  engine?: string;
}

// What the form currently shows: text for inputs, string[] for checkboxes
export type FormValue = string | string[];
export type FormValues = Record<string, FormValue>;
export type FormStatus = Record<string, { status: FieldStatus; note?: string; source?: 'voice' | 'manual' }>;

export interface Engines { speech: string; understanding: string; wispr: boolean; ai: boolean }
