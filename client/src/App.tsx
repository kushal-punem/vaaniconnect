import { useEffect, useMemo, useRef, useState } from 'react';
import * as api from './api';
import type { Engines, FieldResult, FormSchema, FormStatus, FormValues } from './types';
import { FormView } from './components/FormView';
import { VoicePanel } from './components/VoicePanel';
import { StatusPanel } from './components/StatusPanel';
import { Register } from './components/Register';
import { ancRisks, readBack, riskText, toInput } from './readback';
import { speak, stopSpeaking } from './voice/tts';
import { createHistory, emptySnapshot, type Snapshot } from './logic/history';
import { applyOps, commandReply, hasValues, mergeFill, MSG, prefixForFill } from './logic/commands';
import { createLiveClear } from './logic/live';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const [forms, setForms] = useState<FormSchema[]>([]);
  const [tab, setTab] = useState<string>('');           // form id or 'register'
  const [engines, setEngines] = useState<Engines | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [status, setStatus] = useState<FormStatus>({});
  const [popKey, setPopKey] = useState('');
  const [heard, setHeard] = useState('');
  const [say, setSay] = useState('');
  const [awaiting, setAwaiting] = useState(false);
  const [readAloud, setReadAloud] = useState(true);
  const [submissions, setSubmissions] = useState<api.Submission[]>([]);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.getForms().then((f) => { setForms(f); setTab(f.find((x) => x.engine === 'anc')?.id || f[0]?.id || 'register'); }).catch((e) => setError(String(e.message)));
    api.getStatus().then((s) => setEngines(s.engines)).catch(() => {});
    api.getSubmissions().then(setSubmissions).catch(() => {});
  }, []);

  const form = useMemo(() => forms.find((f) => f.id === tab), [forms, tab]);
  const risks = form?.engine === 'anc' ? ancRisks(values) : [];

  // Latest state for callbacks that outlive a render (speech recognition handlers, timers)
  const live = useRef({ values, status, awaiting, form });
  live.current = { values, status, awaiting, form };
  const [history] = useState(() => createHistory());
  const snapshot = (): Snapshot => ({ values: live.current.values, status: live.current.status });
  const commit = (s: Snapshot) => {
    live.current = { ...live.current, values: s.values, status: s.status };
    setValues(s.values); setStatus(s.status);
  };

  // While the user is still speaking: "sab clear karo" in the interim text clears the form at once.
  // Text only, no voice: the mic is open and would hear it.
  const [liveClear] = useState(() => createLiveClear({
    detect: async (t) => {
      const f = live.current.form;
      return Boolean(f && (await api.commands(f, t)).ops.some((o) => o.op === 'clear_all'));
    },
    onClear: () => {
      if (hasValues(live.current.values)) history.push(snapshot());
      commit(emptySnapshot());
      setAwaiting(false);
      setSay(MSG.liveClear);
    },
  }));

  const tell = (text: string) => { setSay(text); if (readAloud) speak(text); };
  const clear = () => { commit(emptySnapshot()); setSay(''); setHeard(''); setAwaiting(false); };
  const clearButton = () => { if (hasValues(values)) history.push(snapshot()); clear(); };
  const switchTab = (id: string) => { if (id !== 'register') { clear(); history.reset(); } setTab(id); };

  async function handleText(text: string) {
    if (!form || !text.trim()) return;
    const clearedLive = liveClear.finish();
    stopSpeaking();
    setHeard(text);
    try {
      const res = await api.extract(form, text);
      const ops = res.ops ?? [];
      const { awaiting } = live.current;
      if (!ops.length && !clearedLive && res.confirm && awaiting) { setAwaiting(false); tell('Theek hai. Form bhar diya. Check karke Submit dabaayein.'); return; }
      const before = clearedLive ? emptySnapshot() : snapshot();
      const applied = applyOps(before, ops, history, form, clearedLive);
      const ids = Object.keys(res.values);
      if (!ids.length) {
        if (ops.length || clearedLive) {
          commit(applied.state);
          setAwaiting(!applied.clearedAll && hasValues(applied.state.values));
          tell(commandReply(applied));
          return;
        }
        tell('Awaaz saaf nahi aayi ya kuch samajh nahi aaya. Phone paas rakh kar phir se boliye.');
        return;
      }
      const correcting = mergeFill(awaiting, ops, applied);
      if (!applied.saved) history.push(applied.state);   // one undo step per sentence
      const next: FormValues = correcting ? { ...applied.state.values } : {};
      const nextStatus: FormStatus = correcting ? { ...applied.state.status } : {};
      // fill one field at a time, in form order, for the "filling itself" effect
      for (const f of form.fields) {
        const r: FieldResult | undefined = res.values[f.id];
        if (!r) { if (!correcting) nextStatus[f.id] = { status: 'missing' }; continue; }
        next[f.id] = toInput(form, f.id, r);
        nextStatus[f.id] = { status: r.status, note: r.note };
        setValues({ ...next }); setStatus({ ...nextStatus }); setPopKey(f.id);
        if (!REDUCED) await wait(160);
      }
      commit({ values: next, status: nextStatus }); setPopKey('');
      const r = form.engine === 'anc' ? ancRisks(next) : [];
      tell([...prefixForFill(applied), readBack(form, next, res.values, r, correcting ? ids : undefined)].join(' '));
      setAwaiting(true);
    } catch (e) {
      tell('Server se jawab nahi aaya. Phir se koshish karein.');
      console.error(e);
    }
  }

  async function handleSubmit() {
    if (!form) return;
    const nameField = form.fields.find((f) => f.id === 'name') || form.fields[0];
    const details = form.fields.filter((f) => f.id !== nameField.id && values[f.id] && !(Array.isArray(values[f.id]) && !values[f.id].length))
      .slice(0, 4).map((f) => `${f.label.split(' · ').pop()}: ${Array.isArray(values[f.id]) ? (values[f.id] as string[]).join(', ') : values[f.id]}`).join(' · ');
    const saved = await api.submit({ formId: form.id, formTitle: form.title.split(' · ').pop() || form.title, name: String(values[nameField.id] || ''), details, risks });
    setSubmissions((s) => [...s, saved]);
    clear();
    history.reset();
    setToast('Submitted by you and saved to the register');
    setTimeout(() => setToast(''), 2600);
  }

  const canSubmit = Object.values(values).some((v) => (Array.isArray(v) ? v.length : v));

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
              <div className="formhead"><h2>{form.title}</h2><span>{form.subtitle}</span></div>
              {risks.length > 0 && <div className="risk show">{riskText(risks)} (Referral prompt, not a diagnosis.)</div>}
              <FormView form={form} values={values} status={status} popKey={popKey}
                onChange={(id, v) => { setValues((s) => ({ ...s, [id]: v })); setStatus((s) => ({ ...s, [id]: { status: 'ok' } })); }} />
              <div className="actions">
                <small>Fields fill from your voice. You can still edit any field by hand.</small>
                <button className="btn" type="button" onClick={clearButton}>Clear</button>
                <button className={`btn primary ${!awaiting && canSubmit ? 'go' : ''}`} type="button" disabled={!canSubmit} onClick={handleSubmit}>Submit</button>
              </div>
            </section>
            <VoicePanel heard={heard} setHeard={setHeard} onText={handleText}
              onListenStart={liveClear.start} onInterim={liveClear.interim} onListenEnd={liveClear.finish} samples={form.samples || []} correction={form.correctionSample}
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
