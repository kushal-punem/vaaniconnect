import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { engines } from '../config';
import { loadForms, getForm } from '../forms';
import { extract, planFill, risks, isYes, type FormSchema, type RawScreenField } from '../engine';

export const api = Router();

// Which engines are active right now (shown in the status panel)
api.get('/status', (_req, res) => res.json({ ok: true, engines: engines() }));

// All forms (schemas)
api.get('/forms', (_req, res) => res.json(loadForms()));

// Sentence + form -> field values. Built-in engine needs no key.
api.post('/extract', (req, res) => {
  const { formId, text, form } = req.body as { formId?: string; text?: string; form?: FormSchema };
  const schema = form ?? (formId ? getForm(formId) : undefined);
  if (!schema || !Array.isArray(schema.fields)) return res.status(404).json({ error: 'Form not found' });
  if (!text || !text.trim()) return res.status(400).json({ error: 'No text provided' });
  if (isYes(text)) return res.json({ confirm: true, values: {}, risks: [] });
  const values = extract(schema, text);
  res.json({ confirm: false, values, risks: risks(schema, values), engine: 'builtin' });
});

// Phase 2: raw DOM/Android screen controls + sentence -> normalized schema + executable FillPlan
api.post('/plan', (req, res) => {
  const { fields, text, formMeta } = req.body as {
    fields?: RawScreenField[];
    text?: string;
    formMeta?: { id?: string; title?: string };
  };
  if (!Array.isArray(fields)) return res.status(400).json({ error: 'Fields array required' });
  if (!text || !text.trim()) return res.status(400).json({ error: 'No text provided' });
  res.json({ ...planFill(fields, text, { formMeta }), engine: 'builtin' });
});

// Speech-to-text on the server via Wispr Flow (only when a key is set).
api.post('/transcribe', (_req, res) => {
  if (!engines().wispr) return res.status(503).json({ error: 'key not set', hint: 'Add WISPR_API_KEY to .env. The app uses Chrome speech recognition meanwhile.' });
  // TODO (Team C): call Wispr Flow REST API with 16 kHz mono WAV, language ["hi","en"], context.dictionary_context
  res.status(501).json({ error: 'Wispr provider not implemented yet' });
});

// Register: submitted forms, stored in data/submissions.json (swap for SQLite later)
const DATA_DIR = path.resolve(__dirname, '../../../data'); // repo-root/data (and /app/data in Docker)
const REG_FILE = path.join(DATA_DIR, 'submissions.json');
const readReg = (): unknown[] => { try { return JSON.parse(fs.readFileSync(REG_FILE, 'utf8')); } catch { return []; } };

api.get('/submissions', (_req, res) => res.json(readReg()));
api.post('/submissions', (req, res) => {
  const list = readReg();
  const entry = { id: Date.now().toString(36), time: new Date().toISOString(), ...req.body };
  list.push(entry);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(REG_FILE, JSON.stringify(list, null, 2));
  res.status(201).json(entry);
});
