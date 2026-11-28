import { useEffect, useRef, useState } from "react";
import { listen, speechSupported } from "../../voice/webSpeech";
import { stopSpeaking } from "../../voice/tts";
import StatusPanel from "../StatusPanel";
import type { Engines } from "../../types";

interface Props {
  heard: string;
  setHeard: (text: string) => void;
  onText: (text: string) => void;
  samples: string[];
  correction?: string;
  awaiting: boolean;
  say: string;
  onYes: () => void;
  readAloud: boolean;
  setReadAloud: (value: boolean) => void;
  engines: Engines | null;
}

function VoiceSidebar({
  heard,
  setHeard,
  onText,
  samples,
  correction,
  awaiting,
  say,
  onYes,
  readAloud,
  setReadAloud,
  engines,
}: Props) {
  const [listening, setListening] = useState(false);

  const [micNote, setMicNote] = useState(
    speechSupported
      ? ""
      : "This browser has no speech recognition. Use Chrome or Edge, or type below.",
  );

  const [typed, setTyped] = useState("");

  const rec = useRef<{ stop: () => void } | null>(null);

  const start = () => {
    if (!speechSupported) {
      return;
    }

    if (listening) {
      rec.current?.stop();
      return;
    }

    stopSpeaking();

    setListening(true);

    rec.current = listen({
      onInterim: setHeard,

      onFinal: (text) => {
        setTyped(text);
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
        setListening(false);
      },
    });
  };

  useEffect(() => {
    let down = false;

    const handleKeyDown = (event: KeyboardEvent) => {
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
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space" && down) {
        down = false;
        rec.current?.stop();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  });

  const send = (text: string) => {
    setTyped(text);
    onText(text);
  };

  return (
    <aside className="lg:sticky lg:top-6 lg:self-start">
      <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
        {/* Voice header */}
        <div className="bg-gray-900 px-6 py-6 text-white">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            Your voice, less paperwork
          </p>

          <h2 className="mt-2 text-xl font-semibold">
            {listening
              ? "Listening… boliye"
              : awaiting
                ? 'Say "haan" or correct a field'
                : "Speak naturally"}
          </h2>

          <p className="mt-2 text-sm leading-6 text-gray-300">
            Tell us the visit details and VaaniConnect will fill the form for
            you.
          </p>
        </div>

        <div className="p-6">
          {/* Microphone */}
          <div className="flex flex-col items-center">
            <div className="relative flex h-32 w-32 items-center justify-center">
              {listening && (
                <>
                  <span className="mic-pulse" />
                  <span className="mic-pulse" />
                  <span className="mic-pulse" />
                </>
              )}
              <button
                type="button"
                onClick={start}
                aria-label="Tap to speak"
                className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition ${
                  listening
                    ? "scale-105 bg-red-500 hover:bg-red-600"
                    : "bg-green-600 hover:bg-green-700"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="h-9 w-9"
                >
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0" />
                  <path d="M12 18v3" />
                </svg>
              </button>
            </div>

            <p className="mt-5 text-sm font-medium text-gray-900">
              {listening
                ? "Listening…"
                : awaiting
                  ? "Review the captured information"
                  : "Tap mic to start"}
            </p>

            <p className="mt-1 text-center text-xs leading-5 text-gray-500">
              Hindi, English or both. You can also hold the Space bar.
            </p>
          </div>

          {/* Current speech */}
          <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-400">
              What you said
            </p>

            <p className="min-h-10 text-sm leading-6 text-gray-700">
              {heard || (
                <em className="text-gray-400">What you say appears here…</em>
              )}
            </p>
          </div>

          {/* Typing fallback */}
          <div className="mt-4">
            <textarea
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send(typed);
                }
              }}
              placeholder="No mic? Type what you would say, then press Fill"
              aria-label="Type what you would say"
              className="min-h-24 w-full resize-none rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-gray-400 focus:ring-2 focus:ring-gray-100"
            />

            <button
              type="button"
              onClick={() => send(typed)}
              disabled={!typed.trim()}
              className={`mt-2 w-full rounded-xl px-4 py-2.5 text-sm font-medium text-white transition ${
                typed.trim()
                  ? "bg-gray-900 hover:bg-gray-800"
                  : "cursor-not-allowed bg-gray-300"
              }`}
            >
              Fill form
            </button>
          </div>

          {/* Sample sentences */}
          {samples.length > 0 && (
            <div className="mt-6">
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-400">
                Try a sample
              </p>

              <div className="space-y-2">
                {samples.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => send(sample)}
                    className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-xs leading-5 text-gray-600 transition hover:border-gray-300 hover:bg-gray-50"
                  >
                    {sample.length > 70 ? `${sample.slice(0, 68)}…` : sample}
                  </button>
                ))}

                {awaiting && correction && (
                  <button
                    type="button"
                    onClick={() => send(correction)}
                    className="w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-xs leading-5 text-amber-800 transition hover:bg-amber-100"
                  >
                    Try a correction: “{correction}”
                  </button>
                )}
              </div>
            </div>
          )}

          {/* VaaniConnect response */}
          {say && (
            <div className="mt-6 rounded-2xl border border-green-100 bg-green-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-green-700">
                VaaniConnect says
              </p>

              <p className="mt-2 text-sm leading-6 text-gray-700">{say}</p>

              {awaiting && (
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onYes}
                    className="w-full rounded-xl bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700"
                  >
                    Haan, sahi hai
                  </button>

                  <button
                    type="button"
                    onClick={start}
                    className="w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    Correct by voice
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Read aloud */}
          <label className="mt-5 flex cursor-pointer items-center gap-3 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={readAloud}
              onChange={(event) => setReadAloud(event.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />

            <span>Read the answer aloud (Hindi voice)</span>
          </label>

          {/* Microphone status */}
          {micNote && (
            <p className="mt-4 rounded-xl bg-gray-50 p-3 text-xs leading-5 text-gray-500">
              {micNote}
            </p>
          )}
        </div>

        <StatusPanel engines={engines} />
      </div>
    </aside>
  );
}

export default VoiceSidebar;
