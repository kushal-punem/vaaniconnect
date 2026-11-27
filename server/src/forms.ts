import fs from 'fs';
import path from 'path';
import type { FormSchema } from './engine';

// Forms are JSON files in server/forms. Adding a form = adding a file.
const FORMS_DIR = path.resolve(__dirname, '../forms');

export function loadForms(): FormSchema[] {
  return fs.readdirSync(FORMS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(FORMS_DIR, f), 'utf8')) as FormSchema);
}

export function getForm(id: string): FormSchema | undefined {
  return loadForms().find((f) => f.id === id);
}
