import { useEffect, useMemo, useRef, useState } from 'react';
import * as api from './api';
import type { Engines, FieldResult, FormSchema, FormStatus, FormValue, FormValues } from './types';
import { FormView } from './components/FormView';
import { FormBuilder, buildSampleForFields } from './components/FormBuilder';
import { VoicePanel } from './components/VoicePanel';
import { StatusPanel } from './components/StatusPanel';
import { Register } from './components/Register';
import { formatOptionDisplay, hasFieldValue, toFieldInput, validateManualField } from './fieldAdapter';
import { ancRisks, fmtDate, readBack, riskText } from './readback';
import { speak } from './voice/tts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const OVERRIDES_KEY = 'vaaniconnect:form-overrides';
const CUSTOM_KEY = 'vaaniconnect:custom-forms';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveStored(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore quota/private mode */ }
}

const CORRECTION_PREFIX = /^\s*(nahi|nahin|nai|no|not|galat|change|badal|karo|नहीं|ना|गलत)\b/i;

export default function App() {
  const [baseForms, setBaseForms] = useState<FormSchema[]>([]);
  const [overrides, setOverrides] = useState<Record<string, FormSchema>>(() => loadStored(OVERRIDES_KEY, {}));
  const [customForms, setCustomForms] = useState<FormSchema[]>(() => loadStored(CUSTOM_KEY, []));
  const [tab, setTab] = useState<string>('');           // form id or 'register'
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<FormValues>({});
  const [status, setStatus] = useState<FormStatus>({});
  const [popKey, setPopKey] = useState('');
  const [heard, setHeard] = useState('');
  const [say, setSay] = useState('');
  const [awaiting, setAwaiting] = useState(false);
  const [readAloud, setReadAloud] = useState(true);
  const [engines, setEngines] = useState<Engines | null>(null);
  const [submissions, setSubmissions] = useState<api.Submission[]>([]);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const fillRunRef = useRef(0);

  useEffect(() => {
    api.getForms()
      .then((f) => {
        setBaseForms(f);
        setTab(f.find((x) => x.engine === 'anc')?.id || f[0]?.id || 'register');
      })
      .catch((e) => setError(String(e.message)));
    api.getStatus().then((s) => setEngines(s.engines)).catch(() => {});
    api.getSubmissions().then(setSubmissions).catch(() => {});
  }, []);

  const forms = useMemo(
    () => [...baseForms.map((f) => overrides[f.id] || f), ...customForms],
    [baseForms, overrides, customForms],
  );
  const form = useMemo(() => forms.find((f) => f.id === tab), [forms, tab]);
  const isCustom = useMemo(() => Boolean(form && customForms.some((f) => f.id === form.id)), [customForms, form]);
  const isEdited = useMemo(() => Boolean(form && overrides[form.id]), [overrides, form]);
  const risks = form?.engine === 'anc' ? ancRisks(values) : [];

  const tell = (text: string) => { setSay(text); if (readAloud) speak(text); };
  const clear = () => {
    fillRunRef.current++;
    setValues({});
    setStatus({});
    setPopKey('');
    setSay('');
    setHeard('');
    setAwaiting(false);
  };
  const switchTab = (id: string) => {
    if (id !== 'register') {
      clear();
      setEditing(false);
    }
    setTab(id);
  };

  function handleFormSchemaChange(updated: FormSchema) {
    const validIds = new Set(updated.fields.map((f) => f.id));
    setValues((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => validIds.has(k))));
    setStatus((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => validIds.has(k))));
    if (customForms.some((f) => f.id === updated.id)) {
      const next = customForms.map((f) => (f.id === updated.id ? updated : f));
      setCustomForms(next);
      saveStored(CUSTOM_KEY, next);
    } else {
      const next = { ...overrides, [updated.id]: updated };
      setOverrides(next);
      saveStored(OVERRIDES_KEY, next);
    }
  }

  function handleResetForm() {
    if (!form) return;
    const next = { ...overrides };
    delete next[form.id];
    setOverrides(next);
    saveStored(OVERRIDES_KEY, next);
    clear();
  }

  function handleCreateCustomForm() {
    const id = `custom_${Date.now().toString(36)}`;
    const created: FormSchema = {
      id,
      title: `Custom form${customForms.length ? ` ${customForms.length + 1}` : ''}`,
      subtitle: 'Custom form: add fields and fill by voice',
      engine: 'generic',
      fields: [
        { id: 'name', label: 'Naam', type: 'text', syn: ['name'] },
        { id: 'age', label: 'Umar', type: 'number', syn: ['age'] },
        { id: 'notes', label: 'Notes', type: 'text', syn: ['remark', 'note'] },
      ],
    };
    const next = [...customForms, created];
    setCustomForms(next);
    saveStored(CUSTOM_KEY, next);
    clear();
    setTab(id);
    setEditing(true);
  }

  function handleDeleteCustomForm() {
    if (!form || !isCustom) return;
    const next = customForms.filter((f) => f.id !== form.id);
    setCustomForms(next);
    saveStored(CUSTOM_KEY, next);
    setEditing(false);
    clear();
    setTab(baseForms.find((x) => x.engine === 'anc')?.id || baseForms[0]?.id || 'register');
  }

  async function handleText(text: string) {
    if (!form || !text.trim()) return;
    setHeard(text);
    const runId = ++fillRunRef.current;
    const hasCurrent = form.fields.some((f) => hasFieldValue(values[f.id]));
    try {
      const res = await api.extract(form, text);
      if (fillRunRef.current !== runId) return;
      if (res.confirm) {
        if (awaiting || hasCurrent) {
          setAwaiting(false);
          tell('Theek hai. Form bhar diya. Check karke Submit dabaayein.');
        } else {
          tell('Pehle form ki jankari boliye, jaise naam, gaon ya BP.');
        }
        return;
      }
      const ids = Object.keys(res.values);
      if (!ids.length) {
        tell('Awaaz saaf nahi aayi ya kuch samajh nahi aaya. Phone paas rakh kar phir se boliye.');
        return;
      }

      // Preserve existing values on corrections, post-confirm edits, and partial updates; also never wipe manual edits.
      const isCorrectionCue = CORRECTION_PREFIX.test(text);
      const isPartial = ids.length <= 2 && ids.length < form.fields.length;
      const isMidFlowPartial = awaiting && ids.length < Math.max(3, Math.ceil(form.fields.length * 0.6));
      const merging = hasCurrent && (isCorrectionCue || isPartial || isMidFlowPartial);

      const next: FormValues = merging ? { ...values } : {};
      const nextStatus: FormStatus = merging ? { ...status } : {};

      // fill one field at a time, in form order, for the "filling itself" effect
      for (const f of form.fields) {
        if (fillRunRef.current !== runId) return;
        const r: FieldResult | undefined = res.values[f.id];
        if (!r) {
          if (!merging) {
            if (status[f.id]?.source === 'manual' && hasFieldValue(values[f.id])) {
              next[f.id] = values[f.id];
              nextStatus[f.id] = status[f.id];
            } else {
              nextStatus[f.id] = { status: 'missing' };
            }
          }
          continue;
        }
        next[f.id] = toFieldInput(f, r);
        nextStatus[f.id] = { status: r.status, note: r.note, source: 'voice' };
        setValues({ ...next });
        setStatus({ ...nextStatus });
        setPopKey(f.id);
        if (!REDUCED) await wait(160);
      }
      if (fillRunRef.current !== runId) return;
      setValues(next);
      setStatus(nextStatus);
      setPopKey('');
      const nextRisks = form.engine === 'anc' ? ancRisks(next) : (res.risks || []);
      tell(readBack(form, next, res.values, nextRisks, merging ? ids : undefined));
      setAwaiting(true);
    } catch (e) {
      tell('Server se jawab nahi aaya. Phir se koshish karein.');
      console.error(e);
    }
  }

  function handleManualChange(id: string, v: FormValue) {
    const field = form?.fields.find((f) => f.id === id);
    setValues((s) => ({ ...s, [id]: v }));
    setStatus((s) => ({
      ...s,
      [id]: field ? validateManualField(field, v) : { status: 'ok', source: 'manual' },
    }));
  }

  async function handleSubmit() {
    if (!form || !form.fields.length) return;
    const nameField = form.fields.find((f) => f.id === 'name' || /naam|name/i.test(f.label)) || form.fields[0];
    const nameVal = nameField ? values[nameField.id] : '';
    const details = form.fields
      .filter((f) => f.id !== nameField?.id && hasFieldValue(values[f.id]))
      .slice(0, 4)
      .map((f) => {
        const val = values[f.id];
        const display = f.type === 'checkboxes' && Array.isArray(val)
          ? val.map((id) => formatOptionDisplay(f, id)).join(', ')
          : f.type === 'dropdown' ? formatOptionDisplay(f, String(val))
          : f.type === 'date' ? fmtDate(String(val))
          : String(val);
        return `${f.label.split(' · ').pop()}: ${display}`;
      })
      .join(' · ');
    const saved = await api.submit({
      formId: form.id,
      formTitle: form.title.split(' · ').pop() || form.title,
      name: Array.isArray(nameVal) ? nameVal.join(', ') : String(nameVal || ''),
      details,
      risks,
    });
    setSubmissions((s) => [...s, saved]);
    clear();
    setToast('Submitted by you and saved to the register');
    setTimeout(() => setToast(''), 2600);
  }

  const canSubmit = Boolean(form && form.fields.some((f) => hasFieldValue(values[f.id])));
  const activeSamples = useMemo(() => {
    if (!form) return [];
    if (isCustom || isEdited) {
      const s = buildSampleForFields(form.fields);
      return s ? [s] : [];
    }
    return form.samples || [];
  }, [form, isCustom, isEdited]);

  return (
    <>
      <header>
        <div className="brand">
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="10" fill="#f3a22b" /><rect x="9" y="15" width="3" height="10" rx="1.5" fill="#0b5d66" /><rect x="14.5" y="10" width="3" height="20" rx="1.5" fill="#0b5d66" /><rect x="20" y="13" width="3" height="14" rx="1.5" fill="#0b5d66" /><rect x="25.5" y="17" width="6" height="2.6" rx="1.3" fill="#0b5d66" /><rect x="25.5" y="21.5" width="6" height="2.6" rx="1.3" fill="#0b5d66" /></svg>
          <div><h1>VaaniConnect</h1><p>Bolo, form bhar jaayega. One sentence fills the whole form.</p></div>
        </div>
        <nav role="tablist">
          {forms.map((f) => (
            <button key={f.id} role="tab" aria-selected={tab === f.id} onClick={() => switchTab(f.id)}>
              {f.engine === 'anc' ? 'ANC visit form' : f.title.split(' · ').pop()}
            </button>
          ))}
          <button type="button" onClick={handleCreateCustomForm}>+ New form</button>
          <button role="tab" aria-selected={tab === 'register'} onClick={() => switchTab('register')}>
            Register {submissions.length ? `(${submissions.length})` : ''}
          </button>
        </nav>
      </header>

      <main>
        {error && <p className="risk show">Could not load forms: {error}</p>}
        {tab === 'register' ? (
          <section className="card">
            <div className="formhead"><h2>Register</h2><span>Forms submitted from this device</span></div>
            <Register items={submissions} />
          </section>
        ) : form ? (
          <div className="grid">
            <section className="card" aria-live="polite">
              <div className="formhead">
                <h2>{form.title}</h2>
                <span>{form.subtitle}</span>
                {form.engine !== 'anc' && (
                  <button type="button" className="btn sm" onClick={() => setEditing((e) => !e)}>
                    {editing ? 'Hide editor' : "Edit this form's fields"}
                  </button>
                )}
              </div>
              {editing && form.engine !== 'anc' && (
                <FormBuilder
                  form={form}
                  isCustom={isCustom}
                  canReset={isEdited}
                  onChange={handleFormSchemaChange}
                  onReset={handleResetForm}
                  onDelete={handleDeleteCustomForm}
                  onClose={() => setEditing(false)}
                />
              )}
              {risks.length > 0 && <div className="risk show">{riskText(risks)} (Referral prompt, not a diagnosis.)</div>}
              <FormView form={form} values={values} status={status} popKey={popKey} onChange={handleManualChange} />
              <div className="actions">
                <small>Fields fill from your voice. You can still edit any field by hand.</small>
                <button className="btn" type="button" onClick={clear}>Clear</button>
                <button className={`btn primary ${!awaiting && canSubmit ? 'go' : ''}`} type="button" disabled={!canSubmit} onClick={handleSubmit}>Submit</button>
              </div>
            </section>
            <VoicePanel heard={heard} setHeard={setHeard} onText={handleText} samples={activeSamples}
              correction={isCustom || isEdited ? undefined : form.correctionSample}
              awaiting={awaiting} say={say} readAloud={readAloud} setReadAloud={setReadAloud}
              onYes={() => { setAwaiting(false); tell('Theek hai. Form bhar diya. Check karke Submit dabaayein.'); }}>
              <StatusPanel engines={engines} />
            </VoicePanel>
          </div>
        ) : null}
      </main>
      <div className={`toast ${toast ? 'show' : ''}`} role="status">{toast}</div>
    </>
  );
}
