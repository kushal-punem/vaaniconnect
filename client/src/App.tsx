import { useEffect, useMemo, useRef, useState } from 'react';
import * as api from './api';
import type { Engines, FormSchema, FormStatus, FormValues, Op } from './types';
import { FormView } from './components/FormView';
import { VoicePanel, type ListenRequest } from './components/VoicePanel';
import { StatusPanel } from './components/StatusPanel';
import { Register } from './components/Register';
import { ancRisks, riskFields, riskSpeech } from './readback';
import { RiskBanner } from './components/RiskBanner';
import { changedFields, mergeResults, previewValues, revealStep } from './logic/fill';
import { acknowledge } from './logic/reply';
import { createStyler } from './logic/style';
import { speak, stopSpeaking } from './voice/tts';
import { createHistory, emptySnapshot, type Snapshot } from './logic/history';
import { applyOps, commandReply, hasValues, mergeFill, MSG, prefixForFill } from './logic/commands';
import { createLiveClear, createLivePreview } from './logic/live';
import { lastVisit, recall } from './logic/memory';
import { applyTheme, initialTheme, type Theme } from './theme';
import { focusOf, IDLE, inFollowup, isActive, next, settled, type FollowEvent, type FollowState, type Step } from './logic/followup';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The field that names the person: "name", else the first field. */
const nameField = (f: FormSchema) => f.fields.find((x) => x.id === 'name') || f.fields[0];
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
  const [preview, setPreview] = useState<FormValues>({});         // heard so far, while the user is still speaking
  const [listenNow, setListenNow] = useState<ListenRequest>({ n: 0, echo: '' });
  const [readAloud, setReadAloud] = useState(true);
  const [bargeIn, setBargeIn] = useState(true);
  const [fastStop, setFastStop] = useState(false);   // earphones: loudness detector stops the voice at once
  const [submissions, setSubmissions] = useState<api.Submission[]>([]);
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const userTheme = useRef(false);                 // remember only a theme the user picked, not the system one
  useEffect(() => { applyTheme(theme, userTheme.current); }, [theme]);
  const toggleTheme = () => { userTheme.current = true; setTheme((t) => (t === 'dark' ? 'light' : 'dark')); };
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
  const live = useRef({ form, follow, readAloud, bargeIn, submissions });
  live.current = { form, follow, readAloud, bargeIn, submissions };
  // The form as the logic sees it. While the screen is still animating a fill, this already holds the result.
  const truth = useRef<Snapshot>({ values, status });
  const anim = useRef(0);                          // id of the running fill animation; a new change stops it
  const handling = useRef(false);                  // a spoken sentence is being worked on
  const [history] = useState(() => createHistory());
  const [vary] = useState(() => createStyler());   // same meaning, different words each time
  const snapshot = (): Snapshot => truth.current;
  const commit = (s: Snapshot) => {
    anim.current++;
    truth.current = s;
    setValues(s.values); setStatus(s.status); setPopKey('');
  };
  /** A hand edit: on screen and in the logic's copy at once. */
  const edit = (id: string, v: string | string[]) =>
    commit({ values: { ...truth.current.values, [id]: v }, status: { ...truth.current.status, [id]: { status: 'ok' } } });

  // Show a fill field by field while VaaniConnect is already speaking. The logic has the result at once.
  async function reveal(f: FormSchema, from: Snapshot, to: Snapshot) {
    const order = changedFields(f, from, to);
    setPreview({});
    if (REDUCED || order.length < 2) { commit(to); return; }
    const id = ++anim.current;
    truth.current = to;
    for (let n = 1; n <= order.length; n++) {
      const s = revealStep(order, from, to, n);
      setValues(s.values); setStatus(s.status); setPopKey(order[n - 1]);
      await wait(160);
      if (id !== anim.current) return;             // something else changed the form: it has committed already
    }
    commit(to);
  }
  const setFollow = (f: FollowState) => { live.current = { ...live.current, follow: f }; setFollowState(f); };

  // While the user is still speaking: "sab clear karo" in the interim text clears the form at once.
  // Text only, no voice: the mic is open and would hear it.
  const [liveClear] = useState(() => createLiveClear({
    detect: async (t) => {
      const f = live.current.form;
      return Boolean(f && (await api.commands(f, t)).ops.some((o) => o.op === 'clear_all'));
    },
    onClear: () => {
      if (hasValues(truth.current.values)) history.push(snapshot());
      commit(emptySnapshot());
      setFollow(IDLE); setMarks([]);
      setSay(MSG.liveClear);
    },
  }));

  // How the next sentence is read, given where the conversation is
  const extractOpts = (f: FormSchema, fs: FollowState): api.ExtractOptions => {
    const focus = focusOf(fs);           // only one problem left: a short answer is its value
    const { values: v, status: st } = truth.current;
    return {
      focusField: focus,
      focusValue: focus ? String(v[focus] ?? '') : undefined,
      followup: inFollowup(fs),
      locked: isActive(fs) ? settled(f, v, st, f.fields.map((x) => x.id)) : undefined,
    };
  };

  // While the user is still speaking: the values heard so far appear on the form, faded
  const [livePreview] = useState(() => createLivePreview<FormValues>({
    extract: async (t) => {
      const f = live.current.form;
      if (!f) return {};
      return previewValues(f, (await api.extract(f, t, extractOpts(f, live.current.follow))).values);
    },
    onPreview: setPreview,
  }));
  const listenStart = () => { liveClear.start(); livePreview.start(); setPreview({}); };
  const interim = (t: string) => { liveClear.interim(t); livePreview.interim(t); };
  const listenEnd = () => {
    liveClear.finish(); livePreview.finish();
    if (!handling.current) setPreview({});         // no sentence came (silence): drop the preview
  };

  // Say something; with `listenAfter`, open the mic for the answer (after the voice ends, or at once in barge-in mode)
  const tell = (said: string, listenAfter = false) => {
    const text = vary(said);
    setSay(text);
    const { readAloud, bargeIn } = live.current;
    const listenFor = (echo = '') => setListenNow((l) => ({ n: l.n + 1, echo }));
    if (!readAloud) { stopSpeaking(); if (listenAfter) listenFor(); return; }
    if (listenAfter && bargeIn) { speak(text); listenFor(text); return; }
    speak(text, { onEnd: listenAfter ? () => listenFor() : undefined });
  };
  const clear = () => { commit(emptySnapshot()); setSay(''); setHeard(''); setFollow(IDLE); setMarks([]); stopSpeaking(); };
  const clearButton = () => { if (hasValues(truth.current.values)) history.push(snapshot()); clear(); };
  const switchTab = (id: string) => { if (id !== 'register') { clear(); history.reset(); } setTab(id); };

  // Carry out one step of the review conversation. With `from`, speak first and show the fill while speaking.
  function run(step: Step, base: Snapshot, f: FormSchema, from?: Snapshot) {
    let s = base;
    if (step.patch) s = { values: s.values, status: { ...s.status, ...step.patch } };
    if (step.effect === 'clear_all') s = applyOps(s, [{ op: 'clear_all' }], history, f).state;
    setFollow(step.state);
    setMarks(step.marks);
    if (step.say) tell(step.say, step.listen);
    if (from) void reveal(f, from, s); else commit(s);
  }

  // A button in the "VaaniConnect says" card: same as saying it
  function press(op: Op) {
    const f = live.current.form;
    if (!f) return;
    stopSpeaking();
    const cur = snapshot();
    run(next(live.current.follow, { form: f, values: cur.values, status: cur.status, ops: [op], got: [], fresh: false, prefix: '' }), cur, f);
  }

  async function handleText(text: string) {
    const f = live.current.form;
    if (!f || !text.trim()) return;
    handling.current = true;
    const clearedLive = liveClear.finish();
    livePreview.finish();
    stopSpeaking();
    setHeard(text);
    const fs = live.current.follow;
    try {
      const res = await api.extract(f, text, extractOpts(f, fs));
      const ops: Op[] = [...(res.ops ?? [])];
      if (res.confirm && !ops.some((o) => o.op === 'confirm')) ops.push({ op: 'confirm' });
      const before = clearedLive ? emptySnapshot() : snapshot();
      const applied = applyOps(before, ops, history, f, clearedLive);
      const ids = Object.keys(res.values);
      const fresh = ids.length > 0 && !mergeFill(isActive(fs), ops, applied);
      let after = applied.state;
      let remembered = '';
      if (ids.length) {
        if (!applied.saved) history.push(applied.state);   // one undo step per sentence
        after = mergeResults(f, applied.state, res.values, fresh);
        // a person submitted before: fill what does not change, suggest what moves on, say what got worse
        const who = nameField(f).id;
        const prev = ids.includes(who) ? lastVisit(live.current.submissions, f.id, String(after.values[who] ?? '')) : undefined;
        if (prev) { const r = recall(f, after, prev, ids); after = r.state; remembered = r.say; }
      }

      // Said first: command confirmations, then what was filled. Only fields with no problem are read back;
      // the problems (guesses, gaps, bad values) are named together after it.
      // Confirms by risk: important values are read back, the rest only counted; a value that raised
      // a risk is said once, inside the alert ("BP 150 by 100 high hai").
      const shown = settled(f, after.values, after.status, ids);
      const now = f.engine === 'anc' ? ancRisks(after.values) : [];
      const was = f.engine === 'anc' && !fresh ? ancRisks(before.values) : [];
      const newRisks = now.filter((r) => !was.includes(r));
      const read = acknowledge(f, after.values, shown, { fresh, skip: riskFields(newRisks) });
      const prefix = [ids.length ? prefixForFill(applied).join(' ') : commandReply(applied), read, remembered].filter(Boolean).join(' ');
      const risk = riskSpeech(after.values, newRisks);

      const evOps: Op[] = clearedLive && !ops.some((o) => o.op === 'clear_all') ? [{ op: 'clear_all' }, ...ops] : ops;
      const ev: FollowEvent = { form: f, values: after.values, status: after.status, ops: evOps, got: ids, fresh, prefix, risk };
      run(next(fs, ev), after, f, ids.length ? applied.state : undefined);
    } catch (e) {
      setPreview({});
      tell('Server se jawab nahi aaya. Phir se koshish karein.');
      console.error(e);
    } finally {
      handling.current = false;
    }
  }

  async function handleSubmit() {
    if (!form) return;
    const who = nameField(form);
    const details = form.fields.filter((f) => f.id !== who.id && values[f.id] && !(Array.isArray(values[f.id]) && !values[f.id].length))
      .slice(0, 4).map((f) => `${f.label.split(' · ').pop()}: ${Array.isArray(values[f.id]) ? (values[f.id] as string[]).join(', ') : values[f.id]}`).join(' · ');
    const saved = await api.submit({ formId: form.id, formTitle: form.title.split(' · ').pop() || form.title, name: String(values[who.id] || ''), details, risks, values });
    setSubmissions((s) => [...s, saved]);
    clear();
    history.reset();
    setToast('Submitted by you and saved to the register');
    setTimeout(() => setToast(''), 2600);
  }

  const canSubmit = Object.values(values).some((v) => (Array.isArray(v) ? v.length : v));
  const compact = tab !== 'register' && hasValues(values);   // the headline has done its job

  return (
    <>
      <header className="top">
        <div className="brand">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <rect x="1" y="8" width="3" height="6" rx="1.5" /><rect x="6.3" y="4" width="3" height="14" rx="1.5" />
            <rect x="11.6" y="1" width="3" height="20" rx="1.5" /><rect x="16.9" y="6" width="3" height="10" rx="1.5" />
          </svg>
          <span>VaaniConnect</span>
        </div>
        <nav role="tablist" className="seg" aria-label="Forms">
          {forms.map((f) => (
            <button key={f.id} role="tab" aria-selected={tab === f.id} onClick={() => switchTab(f.id)}>
              {f.engine === 'anc' ? 'ANC visit' : f.title.split(' · ').pop()}
            </button>
          ))}
          <button role="tab" aria-selected={tab === 'register'} onClick={() => switchTab('register')}>
            Register{submissions.length ? <span className="count">{submissions.length}</span> : null}
          </button>
        </nav>
        <button className="themebtn" type="button" onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
          {theme === 'dark' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
            </svg>
          )}
        </button>
      </header>

      {/* folds away once the form has values, so form and voice panel fit on one screen; back after Clear or Submit */}
      <section className={`hero ${compact ? 'compact' : ''}`} aria-hidden={compact || undefined}>
        <div className="hero-in">
          <p className="eyebrow">Voice-first forms · Hindi, English, Hinglish</p>
          <h1>Bolo, <em>form bhar jaayega.</em></h1>
          <p className="lede">Speak one sentence. Every field fills, risks are flagged, and nothing is submitted until you press Submit.</p>
        </div>
      </section>

      <main>
        {error && <p className="risk show">Could not load forms: {error}</p>}
        {tab === 'register' ? (
          <section className="card">
            <div className="formhead"><div><h2>Register</h2><span>Forms submitted from this device</span></div></div>
            <Register items={submissions} />
          </section>
        ) : form ? (
          <div className="grid">
            <section className="card" aria-live="polite">
              <div className="formhead">
                <div>
                  <h2>{form.title.split(' · ').pop()}</h2>
                  <span>{form.title.includes(' · ') ? `${form.title.split(' · ')[0]} · ` : ''}{form.subtitle}</span>
                </div>
                <ul className="legend" aria-label="Field colours">
                  <li data-s="ok">Filled</li><li data-s="unsure">Check</li><li data-s="missing">Missing</li>
                </ul>
              </div>
              <RiskBanner risks={risks} values={values} />
              <FormView form={form} values={values} status={status} popKey={popKey} marks={marks} hand={follow.hand}
                preview={preview} onChange={edit} />
              <div className="actions">
                <small>You can edit any field by hand.</small>
                <button className="btn" type="button" onClick={clearButton}>Clear</button>
                <button className={`btn primary ${!awaiting && canSubmit ? 'go' : ''}`} type="button" disabled={!canSubmit} onClick={handleSubmit}>Submit</button>
              </div>
            </section>
            <VoicePanel heard={heard} setHeard={setHeard} onText={handleText} listenNow={listenNow}
              onListenStart={listenStart} onInterim={interim} onListenEnd={listenEnd} samples={form.samples || []} correction={form.correctionSample}
              awaiting={awaiting} say={say} readAloud={readAloud} setReadAloud={setReadAloud} bargeIn={bargeIn} setBargeIn={setBargeIn} fastStop={fastStop} setFastStop={setFastStop}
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
