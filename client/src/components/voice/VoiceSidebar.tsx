import { useEffect, useRef, useState } from "react";
import { listen, speechSupported } from "../../voice/webSpeech";
import { stopSpeaking } from "../../voice/tts";

interface Props {
  heard: string;
  setHeard: (text: string) => void;
  onText: (text: string) => void;
  onCorrect: () => void;
  onCorrectByVoice: () => void;
  samples: string[];
  correction?: string;
  awaiting: boolean;
  say: string;
  onYes: () => void;
  readAloud: boolean;
  setReadAloud: (value: boolean) => void;
  engines: unknown;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function MicIcon() {
  return (
    <svg
      className="h-7 w-7"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 19v3" />
      <path d="M8 22h8" />
    </svg>
  );
}

function VoiceSidebar({
  heard,
  setHeard,
  onText,
  onCorrect,
  onCorrectByVoice,
}: Props) {
  const [listening, setListening] = useState(false);
  const [voiceSession, setVoiceSession] = useState(false);

  const [micNote, setMicNote] = useState(
    speechSupported
      ? ""
      : "This browser has no speech recognition. Use Chrome or Edge, or type below.",
  );

  const [elapsed, setElapsed] = useState(0);

  const rec = useRef<{ stop: () => void } | null>(null);
  const silenceTimer = useRef<number | null>(null);
  const restartAfterStop = useRef(false);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  function resetSilenceTimer() {
    if (silenceTimer.current) {
      window.clearTimeout(silenceTimer.current);
    }

    silenceTimer.current = window.setTimeout(() => {
      rec.current?.stop();
      silenceTimer.current = null;
    }, 4000);
  }

  function start() {
    if (!speechSupported) {
      return;
    }

    if (listening) {
      rec.current?.stop();
      return;
    }

    stopSpeaking();

    setVoiceSession(true);
    setElapsed(0);
    setListening(true);
    setMicNote("");

    resetSilenceTimer();

    rec.current = listen({
      onInterim: (text) => {
        setHeard(text);
        resetSilenceTimer();
      },

      onFinal: (text) => {
        onText(text);
      },

      onError: (error) => {
        if (error === "not-allowed" || error === "service-not-allowed") {
          setMicNote(
            "Microphone blocked. Allow mic access, open the app on localhost or HTTPS in Chrome, or type below.",
          );
        }

        if (error === "no-speech") {
          setMicNote("No voice heard. Hold the phone closer and try again.");
        }
      },

      onEnd: () => {
        rec.current = null;

        if (silenceTimer.current) {
          window.clearTimeout(silenceTimer.current);
          silenceTimer.current = null;
        }

        if (restartAfterStop.current) {
          restartAfterStop.current = false;

          // Give the browser a moment to fully finish
          // the previous recognition session before
          // starting a new one.
          window.setTimeout(() => {
            start();
          }, 50);

          return;
        }

        setListening(false);
      },
    });
  }

  function handleCorrectByVoice() {
    onCorrectByVoice();

    if (listening) {
      restartAfterStop.current = true;
      rec.current?.stop();
      return;
    }

    start();
  }

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [heard]);

  useEffect(() => {
    return () => {
      if (silenceTimer.current) {
        window.clearTimeout(silenceTimer.current);
        silenceTimer.current = null;
      }

      restartAfterStop.current = false;
      rec.current?.stop();
      rec.current = null;
    };
  }, []);

  useEffect(() => {
    if (!listening) {
      return;
    }

    const startedAt = Date.now();

    const interval = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [listening]);

  useEffect(() => {
    let down = false;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || down || event.repeat) {
        return;
      }

      const activeElement = document.activeElement as HTMLElement | null;

      if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(activeElement?.tagName || "")) {
        return;
      }

      event.preventDefault();

      down = true;
      start();
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.code === "Space" && down) {
        down = false;
        rec.current?.stop();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  });

  const timer = formatTime(elapsed);

  return (
    <aside className="lg:sticky lg:top-20 lg:self-start">
      <div className="overflow-hidden rounded-3xl border border-[#C5E6D3] bg-white shadow-sm">
        {/* Top section */}
        <div className="bg-[#E7F2EA] px-5 py-5">
          <p className="text-xs font-semibold tracking-wide text-[#48775B]">
            Your voice, less paperwork
          </p>

          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#214D3B]">
            {listening ? "Listening to you ..." : "Say it. We'll fill it"}
          </h2>

          <p className="mt-2 text-sm leading-5 text-[#5F7466]">
            {listening
              ? "Your words are turning into ANC entry"
              : "Speak in your language, at your pace"}
          </p>

          {/* Mic */}
          <div className="mt-5 flex flex-col items-center">
            <div className="relative flex h-28 w-28 items-center justify-center">
              {listening && (
                <>
                  <span className="mic-pulse mic-pulse-one" />
                  <span className="mic-pulse mic-pulse-two" />
                  <span className="mic-pulse mic-pulse-three" />
                </>
              )}

              <button
                type="button"
                onClick={start}
                aria-label={
                  listening ? "Stop recording" : "Tap to start recording"
                }
                className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-[#137C66] text-white shadow-md transition-transform duration-200 hover:scale-105 active:scale-95"
              >
                <MicIcon />
              </button>
            </div>

            <p className="text-sm font-medium text-[#345C46]">
              {listening ? `Listening: ${timer}` : "Tap mic to start"}
            </p>

            <p className="mt-1 max-w-xs text-center text-xs leading-5 text-[#5F7466]">
              {listening
                ? "Tap on the mic again to stop recording"
                : "Speak in Hindi, English or both."}
            </p>

            {micNote && (
              <p className="mt-3 max-w-xs text-center text-xs leading-5 text-[#48775B]">
                {micNote}
              </p>
            )}
          </div>
        </div>

        {/* Bottom section */}
        {!voiceSession ? (
          <div className="px-5 py-5">
            <h3 className="text-base font-semibold text-[#214D3B]">
              From voice to fill record
            </h3>

            <div className="mt-5 space-y-5">
              <Guideline
                number="1"
                title="Speak Manually"
                description="Say the name, address, dates and observations"
              />

              <Guideline
                number="2"
                title="Check the filled details"
                description="You can edit field before saving"
              />

              <Guideline
                number="3"
                title="Review, then Submit"
                description="You're always in control of the record."
              />
            </div>
          </div>
        ) : (
          <div className="px-5 py-5">
            {/* Live Transcript Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    listening ? "bg-[#137C66]" : "bg-[#5F7466]"
                  }`}
                />

                <h3 className="text-base font-semibold text-[#214D3B]">
                  Live Transcript
                </h3>
              </div>

              <span className="text-sm font-medium tabular-nums text-[#345C46]">
                {timer}
              </span>
            </div>

            {/* Transcript */}
            <div
              ref={transcriptRef}
              className="mt-4 h-44 overflow-y-auto rounded-2xl border border-[#C5E6D3] bg-[#E7F2EA] p-4"
            >
              <p className="text-sm leading-6 text-[#5F7466]">
                {heard || "Listening for your words..."}
              </p>
            </div>

            {/* Correction actions */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onCorrect}
                className="rounded-xl border border-[#345C46] bg-white px-4 py-2.5 text-sm font-semibold text-[#345C46] transition hover:bg-[#E7F2EA]"
              >
                Correct
              </button>

              <button
                type="button"
                onClick={handleCorrectByVoice}
                className="rounded-xl bg-[#345C46] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#214D3B]"
              >
                Correct by voice
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function Guideline({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C5E6D3] text-xs font-semibold text-[#345C46]">
        {number}
      </div>

      <div>
        <p className="text-sm font-semibold text-[#214D3B]">{title}</p>

        <p className="mt-1 text-xs leading-5 text-[#5F7466]">{description}</p>
      </div>
    </div>
  );
}

export default VoiceSidebar;
