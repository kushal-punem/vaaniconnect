import type { CommandsResponse, Engines, ExtractResponse, FormSchema, FormValues } from './types';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export const getStatus = () => fetch('/api/status').then((r) => json<{ engines: Engines }>(r));
export const getForms = () => fetch('/api/forms').then((r) => json<FormSchema[]>(r));
// focusField: the field VaaniConnect just asked about, so a short answer fills it (focusValue = what it holds now).
// followup: a voice follow-up is running, so "ruko", "pichla", "skip" and a plain "nahi" are understood.
export interface ExtractOptions { focusField?: string; focusValue?: string; followup?: boolean; locked?: string[] }
export const extract = (form: FormSchema, text: string, opts: ExtractOptions = {}) =>
  fetch('/api/extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form, text, ...opts }) })
    .then((r) => json<ExtractResponse>(r));
// Commands only (no extraction), used on the interim transcript while the user is still speaking
export const commands = (form: FormSchema, text: string, signal?: AbortSignal) =>
  fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form, text }), signal })
    .then((r) => json<CommandsResponse>(r));
export const getSubmissions = () => fetch('/api/submissions').then((r) => json<Submission[]>(r));
export const submit = (entry: Omit<Submission, 'id' | 'time'>) =>
  fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) })
    .then((r) => json<Submission>(r));

export interface Submission {
  id: string; time: string; formId: string; formTitle: string; name: string; details: string; risks: string[];
  /** The whole form as submitted: lets VaaniConnect recall this person next time. Older entries do not have it. */
  values?: FormValues;
}
