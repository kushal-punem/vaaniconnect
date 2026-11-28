import { useEffect, useMemo, useRef, useState } from 'react';
import * as api from './api';
import type { Engines, FieldResult, FormSchema, FormStatus, FormValues, Op } from './types';
import { FormView } from './components/FormView';
import { VoicePanel, type ListenRequest } from './components/VoicePanel';
import { StatusPanel } from './components/StatusPanel';
import { Register } from './components/Register';
import { ancRisks, readBack, riskText, toInput } from './readback';
import { speak, stopSpeaking } from './voice/tts';
import { createHistory, emptySnapshot, type Snapshot } from './logic/history';
import { applyOps, commandReply, hasValues, mergeFill, MSG, prefixForFill } from './logic/commands';
import { createLiveClear } from './logic/live';
import { focusOf, IDLE, inFollowup, isActive, next, settled, type FollowEvent, type FollowState, type Step } from './logic/followup';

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
  const [follow, setFollowState] = useState<FollowState>(IDLE);   // voice review: problems named, corrections heard
  const [marks, setMarks] = useState<string[]>([]);               // problem fields highlighted on screen
  const [listenNow, setListenNow] = useState<ListenRequest>({ n: 0, echo: '' });
  const [readAloud, setReadAloud] = useState(true);
  const [bargeIn, setBargeIn] = useState(true);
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
  const awaiting = isActive(follow);

  // Latest state for callbacks that outlive a render (speech recognition handlers, TTS end, timers)
  const live = useRef({ values, status, form, follow, readAloud, bargeIn });
  live.current = { values, status, form, follow, readAloud, bargeIn };
  const [history] = useState(() => createHistory());
  const snapshot = (): Snapshot => ({ values: live.current.values, status: live.current.status });
  const commit = (s: Snapshot) => {
    live.current = { ...live.current, values: s.values, status: s.status };
    setValues(s.values); setStatus(s.status);
  };
  const setFollow = (f: FollowState) => { live.current = { ...live.current, follow: f }; setFollowState(f); };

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
      setFollow(IDLE); setMarks([]);
      setSay(MSG.liveClear);
    },
  }));

  // Say something; with `listenAfter`, open the mic for the answer (after the voice ends, or at once in barge-in mode)
  const tell = (text: string, listenAfter = false) => {
    setSay(text);
    const { readAloud, bargeIn } = live.current;
    const listenFor = (echo = '') => setListenNow((l) => ({ n: l.n + 1, echo }));
    if (!readAloud) { stopSpeaking(); if (listenAfter) listenFor(); return; }
    if (listenAfter && bargeIn) { speak(text); listenFor(text); return; }
    speak(text, { onEnd: listenAfter ? () => listenFor() : undefined });
  };
  const clear = () => { commit(emptySnapshot()); setSay(''); setHeard(''); setFollow(IDLE); setMarks([]); stopSpeaking(); };
  const clearButton = () => { if (hasValues(values)) history.push(snapshot()); clear(); };
  const switchTab = (id: string) => { if (id !== 'register') { clear(); history.reset(); } setTab(id); };

  // Carry out one step of the review conversation
  function run(step: Step, base: Snapshot, f: FormSchema) {
    let s = base;
    if (step.patch) s = { values: s.values, status: { ...s.status, ...step.patch } };
    if (step.effect === 'clear_all') s = applyOps(s, [{ op: 'clear_all' }], history, f).state;
    commit(s);
    setFollow(step.state);
    setMarks(step.marks);
    if (step.say) tell(step.say, step.listen);
  }

  // A button in the "VaaniConnect says" card: same as saying it
  function press(op: Op) {
    const f = live.current.form;
    if (!f) return;
    stopSpeaking();
    const cur = snapshot();
    run(next(live.current.follow, { form: f, values: cur.values, status: cur.status, ops: [op], got: [], fresh: false, prefix: '' }), cur, f);
  }

  // Fill one field at a time, in form order, for the "filling itself" effect
  async function fill(f: FormSchema, base: Snapshot, results: Record<string, FieldResult>, fresh: boolean): Promise<Snapshot> {
    const v: FormValues = fresh ? {} : { ...base.values };
    const st: FormStatus = fresh ? {} : { ...base.status };
    for (const fd of f.fields) {
      const r = results[fd.id];
      if (!r) { if (fresh) st[fd.id] = { status: 'missing' }; continue; }
      v[fd.id] = toInput(f, fd.id, r);
      st[fd.id] = { status: r.status, note: r.note };
      setValues({ ...v }); setStatus({ ...st }); setPopKey(fd.id);
      if (!REDUCED) await wait(160);
    }
    setPopKey('');
    return { values: v, status: st };
  }

  async function handleText(text: string) {
    const f = live.current.form;
    if (!f || !text.trim()) return;
    const clearedLive = liveClear.finish();
    stopSpeaking();
    setHeard(text);
    const fs = live.current.follow;
    const focus = focusOf(fs);           // only one problem left: a short answer is its value
    try {
      const res = await api.extract(f, text, {
        focusField: focus,
        focusValue: focus ? String(live.current.values[focus] ?? '') : undefined,
        followup: inFollowup(fs),
        locked: isActive(fs) ? settled(f, live.current.values, live.current.status, f.fields.map((x) => x.id)) : undefined,
      });
      const ops: Op[] = [...(res.ops ?? [])];
      if (res.confirm && !ops.some((o) => o.op === 'confirm')) ops.push({ op: 'confirm' });
      const before = clearedLive ? emptySnapshot() : snapshot();
      const applied = applyOps(before, ops, history, f, clearedLive);
      const ids = Object.keys(res.values);
      const fresh = ids.length > 0 && !mergeFill(isActive(fs), ops, applied);
      let after = applied.state;
      if (ids.length) {
        if (!applied.saved) history.push(applied.state);   // one undo step per sentence
        after = await fill(f, applied.state, res.values, fresh);
      }
      commit(after);

      // Said first: command confirmations, then what was filled. Only fields with no problem are read back;
      // the problems (guesses, gaps, bad values) are named together after it.
      const shown = settled(f, after.values, after.status, ids);
      const pick = <T,>(o: Record<string, T>) => Object.fromEntries(shown.map((id) => [id, o[id]]).filter(([, x]) => x !== undefined));
      const now = f.engine === 'anc' ? ancRisks(after.values) : [];
      const was = f.engine === 'anc' && !fresh ? ancRisks(before.values) : [];
      const newRisks = now.filter((r) => !was.includes(r));
      const read = shown.length ? readBack(f, pick(after.values), pick(res.values), [], fresh ? undefined : shown, { brief: true }) : '';
      const prefix = [ids.length ? prefixForFill(applied).join(' ') : commandReply(applied), read].filter(Boolean).join(' ');
      const risk = newRisks.length ? riskText(newRisks) : '';

      const evOps: Op[] = clearedLive && !ops.some((o) => o.op === 'clear_all') ? [{ op: 'clear_all' }, ...ops] : ops;
      const ev: FollowEvent = { form: f, values: after.values, status: after.status, ops: evOps, got: ids, fresh, prefix, risk };
      run(next(fs, ev), after, f);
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
              <FormView form={form} values={values} status={status} popKey={popKey} marks={marks} hand={follow.hand}
                onChange={(id, v) => { setValues((s) => ({ ...s, [id]: v })); setStatus((s) => ({ ...s, [id]: { status: 'ok' } })); }} />
              <div className="actions">
                <small>Fields fill from your voice. You can still edit any field by hand.</small>
                <button className="btn" type="button" onClick={clearButton}>Clear</button>
                <button className={`btn primary ${!awaiting && canSubmit ? 'go' : ''}`} type="button" disabled={!canSubmit} onClick={handleSubmit}>Submit</button>
              </div>
            </section>
            <VoicePanel heard={heard} setHeard={setHeard} onText={handleText} listenNow={listenNow}
              onListenStart={liveClear.start} onInterim={liveClear.interim} onListenEnd={liveClear.finish} samples={form.samples || []} correction={form.correctionSample}
              awaiting={awaiting} say={say} readAloud={readAloud} setReadAloud={setReadAloud} bargeIn={bargeIn} setBargeIn={setBargeIn}
              reviewing={follow.kind === 'reviewing'} confirmable={follow.kind === 'reviewing' && (follow.final || follow.guesses.length > 0)}
              onStop={() => press({ op: 'stop' })}
              onYes={() => press({ op: 'confirm' })}>
              <StatusPanel engines={engines} />
            </VoicePanel>
          </div>
        ) : null}
      </main>
      <div className={`toast ${toast ? 'show' : ''}`} role="status">{toast}</div>
    </>
  );
}
