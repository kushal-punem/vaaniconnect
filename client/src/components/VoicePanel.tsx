import { useEffect, useRef, useState } from 'react';
import { listen, speechSupported } from '../voice/webSpeech';
import { isSpeaking, stopSpeaking } from '../voice/tts';
import { isEcho, stripEcho } from '../logic/echo';

/** Ask the panel to open the mic. `echo`: the question being read aloud right now (barge-in mode). */
export interface ListenRequest { n: number; echo: string }

interface Props {
  heard: string;
  setHeard: (t: string) => void;
  onText: (text: string) => void;
  /** The mic opened (a new utterance). */
  onListenStart?: () => void;
  /** Interim transcript while the user is still speaking. */
  onInterim?: (text: string) => void;
  /** The mic closed. */
  onListenEnd?: () => void;
  /** Each new `n` opens the mic without a tap (after VaaniConnect names the problems). */
  listenNow?: ListenRequest;
  samples: string[];
  correction?: string;
  awaiting: boolean;
  /** VaaniConnect named the problems and waits for a correction: shows Haan / Ruko. */
  reviewing?: boolean;
  /** The reply checks guesses ("Gaon Belha suna, sahi hai?") or is the final "Sahi hai?": show "Haan". */
  confirmable?: boolean;
  onStop?: () => void;
  say: string;
  onYes: () => void;
  readAloud: boolean;
  setReadAloud: (b: boolean) => void;
  bargeIn: boolean;
  setBargeIn: (b: boolean) => void;
  children?: React.ReactNode;
}

// Mic (tap or hold Space), typing fallback, sample sentences and the read-back card.
export function VoicePanel(p: Props) {
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState(speechSupported ? '' : 'This browser has no speech recognition. Use Chrome or Edge, or type below.');
  const [typed, setTyped] = useState('');
  const rec = useRef<{ stop: () => void } | null>(null);
  const on = useRef(false);              // listening right now (state is one render late inside callbacks)

  /**
   * Open the mic. With `echo` (the question still being read aloud), words that are only the app's own
   * voice are ignored; a real word from the user stops the voice (barge-in).
   */
  const begin = (echo = '', retries = 0) => {
    if (!speechSupported || on.current) return;
    if (!echo) stopSpeaking();           // tapping the mic silences the read-back at once
    on.current = true;
    setListening(true);
    p.onListenStart?.();
    let spoke = false, echoSeen = false, again = false, gotFinal = false;
    rec.current = listen({
      onInterim: (t) => {
        if (echo && isSpeaking() && isEcho(t, echo)) { echoSeen = true; return; }   // our own voice
        if (!spoke) { spoke = true; stopSpeaking(); }                               // barge-in: the user is talking
        p.setHeard(echoSeen ? stripEcho(t, echo) || t : t);
        p.onInterim?.(t);
      },
      onFinal: (t) => {
        gotFinal = true;
        const text = echo && echoSeen ? stripEcho(t, echo) : t;
        if (!text) { again = true; return; }                                        // heard only the question
        setTyped(text);
        p.onText(text);
      },
      onError: (e) => {
        if (e === 'not-allowed' || e === 'service-not-allowed') setMicNote('Microphone blocked. Allow mic access, open the app on localhost or HTTPS in Chrome, or type below.');
        if (e === 'no-speech' && !echo) setMicNote('No voice heard. Hold the phone closer and try again.');
      },
      onEnd: () => {
        on.current = false;
        setListening(false);
        p.onListenEnd?.();
        // in barge-in mode the mic may close on the question itself: keep listening for the real answer
        if (echo && (again || !gotFinal) && retries < 2) setTimeout(() => begin(isSpeaking() ? echo : '', retries + 1), 0);
      },
    });
  };

  const start = () => {
    if (!on.current) { begin(); return; }
    if (isSpeaking()) { stopSpeaking(); return; }   // already listening during a question: the tap just silences it
    rec.current?.stop();
  };

  // Open the mic after VaaniConnect names the problems (or while it speaks, in barge-in mode)
  useEffect(() => {
    if (p.listenNow?.n) begin(p.listenNow.echo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.listenNow?.n]);

  // Hold Space to talk (when not typing in a field)
  useEffect(() => {
    let down = false;
    const kd = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || down || e.repeat) return;
      if (/INPUT|TEXTAREA|SELECT|BUTTON/.test((document.activeElement as HTMLElement)?.tagName)) return;
      e.preventDefault(); down = true; start();
    };
    const ku = (e: KeyboardEvent) => { if (e.code === 'Space' && down) { down = false; rec.current?.stop(); } };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  });

  const send = (t: string) => { stopSpeaking(); setTyped(t); p.onText(t); };

  return (
    <aside className="card voice">
      <div className="micwrap">
        <button className={`mic ${listening ? 'on' : ''}`} onClick={start} aria-label="Tap to speak" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </button>
        <div>
          <b>{listening ? 'Listening… boliye' : p.reviewing ? 'Correct the highlighted fields in one sentence, or say "haan"' : p.awaiting ? 'Say "haan" or correct a field' : 'Tap and speak one sentence'}</b>
          <span>Or hold the Space bar. Hindi, English or both. Say “sab clear karo” to start again, “undo” to go back.</span>
        </div>
      </div>
      <div className="heard">{p.heard || <em>What you say appears here…</em>}</div>
      <div className="typebox">
        <textarea value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="No mic? Type what you would say, then press Fill"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(typed); } }} aria-label="Type what you would say" />
        <button className="btn primary" type="button" onClick={() => send(typed)}>Fill</button>
      </div>
      <div className="chips">
        {p.samples.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s.length > 70 ? s.slice(0, 68) + '…' : s}</button>)}
        {p.awaiting && p.correction && <button type="button" onClick={() => send(p.correction!)}>Try a correction: “{p.correction}”</button>}
      </div>
      {p.say && (
        <div className="say">
          <div className="who">VaaniConnect says</div>
          <p>{p.say}</p>
          {p.reviewing ? (
            <div className="row">
              {p.confirmable && <button className="btn primary" type="button" onClick={p.onYes}>Haan, sahi hai</button>}
              <button className="btn" type="button" onClick={() => begin()}>Correct by voice</button>
              <button className="btn" type="button" onClick={p.onStop}>Ruko</button>
            </div>
          ) : p.awaiting && (
            <div className="row">
              <button className="btn primary" type="button" onClick={p.onYes}>Haan, sahi hai</button>
              <button className="btn" type="button" onClick={() => begin()}>Correct by voice</button>
            </div>
          )}
        </div>
      )}
      <label className="tts"><input type="checkbox" checked={p.readAloud} onChange={(e) => p.setReadAloud(e.target.checked)} /> Read the answer aloud (Hindi voice)</label>
      <label className="tts"><input type="checkbox" checked={p.bargeIn} onChange={(e) => p.setBargeIn(e.target.checked)} /> Beech mein bol sakte hain (mic stays open while VaaniConnect speaks; turn off if it hears its own voice)</label>
      {micNote && <p className="small">{micNote}</p>}
      {p.children}
    </aside>
  );
}
