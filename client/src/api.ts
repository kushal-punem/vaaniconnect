import type { CommandsResponse, Engines, ExtractResponse, FormSchema } from './types';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export const getStatus = () => fetch('/api/status').then((r) => json<{ engines: Engines }>(r));
export const getForms = () => fetch('/api/forms').then((r) => json<FormSchema[]>(r));
export const extract = (form: FormSchema, text: string) =>
  fetch('/api/extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form, text }) })
    .then((r) => json<ExtractResponse>(r));
// Commands only (no extraction), used on the interim transcript while the user is still speaking
export const commands = (form: FormSchema, text: string, signal?: AbortSignal) =>
  fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form, text }), signal })
    .then((r) => json<CommandsResponse>(r));
export const getSubmissions = () => fetch('/api/submissions').then((r) => json<Submission[]>(r));
export const submit = (entry: Omit<Submission, 'id' | 'time'>) =>
  fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) })
    .then((r) => json<Submission>(r));

export interface Submission { id: string; time: string; formId: string; formTitle: string; name: string; details: string; risks: string[] }
