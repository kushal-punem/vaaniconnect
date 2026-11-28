import { useEffect, useRef, useState } from 'react';
import { listen, speechSupported } from '../voice/webSpeech';
import { stopSpeaking } from '../voice/tts';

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
  samples: string[];
  correction?: string;
  awaiting: boolean;
  say: string;
  onYes: () => void;
  readAloud: boolean;
  setReadAloud: (b: boolean) => void;
  children?: React.ReactNode;
}

// Mic (tap or hold Space), typing fallback, sample sentences and the read-back card.
export function VoicePanel(p: Props) {
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState(speechSupported ? '' : 'This browser has no speech recognition. Use Chrome or Edge, or type below.');
  const [typed, setTyped] = useState('');
  const rec = useRef<{ stop: () => void } | null>(null);

  const start = () => {
    if (!speechSupported) return;
    if (listening) { rec.current?.stop(); return; }
    stopSpeaking();                       // barge-in: tapping the mic silences the read-back at once
    setListening(true);
    p.onListenStart?.();
    let spoke = false;
    rec.current = listen({
      onInterim: (t) => {
        if (!spoke) { spoke = true; stopSpeaking(); }   // barge-in: the user started talking
        p.setHeard(t);
        p.onInterim?.(t);
      },
      onFinal: (t) => { setTyped(t); p.onText(t); },
      onError: (e) => {
        if (e === 'not-allowed' || e === 'service-not-allowed') setMicNote('Microphone blocked. Allow mic access, open the app on localhost or HTTPS in Chrome, or type below.');
        if (e === 'no-speech') setMicNote('No voice heard. Hold the phone closer and try again.');
      },
      onEnd: () => { setListening(false); p.onListenEnd?.(); },
    });
  };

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
          <b>{listening ? 'Listening… boliye' : p.awaiting ? 'Say "haan" or correct a field' : 'Tap and speak one sentence'}</b>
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
          {p.awaiting && (
            <div className="row">
              <button className="btn primary" type="button" onClick={p.onYes}>Haan, sahi hai</button>
              <button className="btn" type="button" onClick={start}>Correct by voice</button>
            </div>
          )}
        </div>
      )}
      <label className="tts"><input type="checkbox" checked={p.readAloud} onChange={(e) => p.setReadAloud(e.target.checked)} /> Read the answer aloud (Hindi voice)</label>
      {micNote && <p className="small">{micNote}</p>}
      {p.children}
    </aside>
  );
}
