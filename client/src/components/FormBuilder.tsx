import { useEffect, useState } from 'react';
import type { FieldType, FormField, FormSchema } from '../types';

interface Props {
  form: FormSchema;
  isCustom: boolean;
  canReset: boolean;
  onChange: (next: FormSchema) => void;
  onReset?: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

const TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'phone', label: 'Phone' },
  { value: 'date', label: 'Date' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkboxes', label: 'Checkboxes' },
  { value: 'bp', label: 'BP (sys/dia)' },
];

const HAS_OPTIONS = (t: FieldType) => t === 'dropdown' || t === 'checkboxes';

function splitList(raw: string): string[] {
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

function initialDrafts(fields: FormField[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    out[f.id] = HAS_OPTIONS(f.type) ? (f.options || []).join(', ') : (f.syn || []).join(', ');
  }
  return out;
}

/** Generate a spoken example sentence matching the current form fields. */
export function buildSampleForFields(fields: FormField[]): string {
  const parts: string[] = [];
  for (const f of fields) {
    const kw = f.label.split(' · ')[0].replace(/\([^)]*\)/g, '').trim() || f.syn?.[0] || f.id;
    if (!kw) continue;
    if (f.type === 'number') {
      const sampleNum = f.min != null ? Math.min(f.max ?? f.min + 10, f.min + 5) : 32;
      parts.push(`${kw} ${sampleNum}`);
    } else if (f.type === 'phone') {
      parts.push(`${kw} 98765 43210`);
    } else if (f.type === 'date') {
      parts.push(`${kw} 12 December`);
    } else if (f.type === 'bp') {
      parts.push(`${kw} 130 by 80`);
    } else if (f.type === 'dropdown' || f.type === 'checkboxes') {
      const first = f.optionLabels?.[0] || f.options?.[0];
      if (first) parts.push(`${kw} ${first}`);
    } else {
      parts.push(`${kw} Sunita Devi`);
    }
  }
  return parts.join(', ');
}

// Inline "Any form" schema editor so users can add/rename fields and immediately fill by voice.
export function FormBuilder({ form, isCustom, canReset, onChange, onReset, onDelete, onClose }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>(() => initialDrafts(form.fields));

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const f of form.fields) {
        next[f.id] = f.id in prev ? prev[f.id] : (HAS_OPTIONS(f.type) ? (f.options || []).join(', ') : (f.syn || []).join(', '));
      }
      return next;
    });
  }, [form.id, form.fields.length]);

  const updateField = (idx: number, patch: Partial<FormField>) => {
    const fields = form.fields.map((f, i) => (i === idx ? { ...f, ...patch } : f));
    onChange({ ...form, fields });
  };

  const handleTypeChange = (idx: number, nextType: FieldType) => {
    const f = form.fields[idx];
    const wasOpts = HAS_OPTIONS(f.type);
    const nowOpts = HAS_OPTIONS(nextType);
    const patch: Partial<FormField> = { type: nextType };
    if (nowOpts && !wasOpts) {
      const defaultOpts = f.options?.length ? f.options : ['Option 1', 'Option 2'];
      patch.options = defaultOpts;
      setDrafts((d) => ({ ...d, [f.id]: defaultOpts.join(', ') }));
    } else if (!nowOpts && wasOpts) {
      setDrafts((d) => ({ ...d, [f.id]: (f.syn || []).join(', ') }));
    }
    updateField(idx, patch);
  };

  const handleListChange = (idx: number, raw: string) => {
    const f = form.fields[idx];
    setDrafts((d) => ({ ...d, [f.id]: raw }));
    const items = splitList(raw);
    if (HAS_OPTIONS(f.type)) {
      updateField(idx, { options: items, optionLabels: undefined });
    } else {
      updateField(idx, { syn: items.length ? items : undefined });
    }
  };

  const addField = () => {
    const id = `f_${Date.now().toString(36)}_${form.fields.length + 1}`;
    const newField: FormField = { id, label: `Field ${form.fields.length + 1}`, type: 'text' };
    setDrafts((d) => ({ ...d, [id]: '' }));
    onChange({ ...form, fields: [...form.fields, newField] });
  };

  const removeField = (idx: number) => {
    if (form.fields.length <= 1) return;
    onChange({ ...form, fields: form.fields.filter((_, i) => i !== idx) });
  };

  const previewSample = buildSampleForFields(form.fields);

  return (
    <div className="builder" aria-label="Form field editor">
      <div className="bhead">
        <h3>Edit this form&apos;s fields</h3>
        {isCustom && (
          <input
            className="btitle"
            aria-label="Custom form title"
            value={form.title}
            placeholder="Form title"
            onChange={(e) => onChange({ ...form, title: e.target.value })}
          />
        )}
        <button type="button" className="btn sm" onClick={onClose}>Done</button>
      </div>
      {form.fields.map((f, idx) => (
        <div key={f.id} className="brow">
          <input
            aria-label={`Field ${idx + 1} label`}
            placeholder="Field label (e.g. Umar)"
            value={f.label}
            onChange={(e) => updateField(idx, { label: e.target.value })}
          />
          <select
            aria-label={`Field ${idx + 1} type`}
            value={f.type}
            onChange={(e) => handleTypeChange(idx, e.target.value as FieldType)}
          >
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <input
            className="opts"
            aria-label={HAS_OPTIONS(f.type) ? `Field ${idx + 1} options` : `Field ${idx + 1} synonyms`}
            placeholder={HAS_OPTIONS(f.type) ? 'Options: Option 1, Option 2' : 'Synonyms (optional): age, umr'}
            value={drafts[f.id] ?? ''}
            onChange={(e) => handleListChange(idx, e.target.value)}
          />
          <button
            type="button"
            aria-label={`Remove ${f.label || `field ${idx + 1}`}`}
            disabled={form.fields.length <= 1}
            onClick={() => removeField(idx)}
          >
            ×
          </button>
        </div>
      ))}
      <div className="bfoot">
        <button type="button" className="btn sm" onClick={addField}>+ Add field</button>
        {canReset && onReset && <button type="button" className="btn sm" onClick={onReset}>Reset default</button>}
        {isCustom && onDelete && <button type="button" className="btn sm" onClick={onDelete}>Delete form</button>}
        {previewSample && <span className="small">Say the field name then value, e.g. &ldquo;{previewSample}&rdquo;</span>}
      </div>
    </div>
  );
}

