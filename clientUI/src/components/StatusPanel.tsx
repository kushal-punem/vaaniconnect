import type { Engines } from "../types";
import { speechSupported } from "../voice/webSpeech";

interface Props {
  engines: Engines | null;
}

function StatusPanel({ engines }: Props) {
  const row = (label: string, on: boolean, onText: string, offText: string) => (
    <div className="flex items-center justify-between gap-4 border-b border-gray-100 py-3 last:border-0">
      <span className="text-xs leading-5 text-gray-600">{label}</span>
      <span
        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
          on ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"
        }`}
      >
        {on ? onText : offText}
      </span>
    </div>
  );

  return (
    <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50 p-4">
      <h3 className="text-sm font-semibold text-gray-900">
        What is running right now
      </h3>

      <div className="mt-2">
        {row(
          "Speech to text: Chrome speech recognition (hi-IN)",
          speechSupported,
          "Ready · no key",
          "Use Chrome or type",
        )}

        {row(
          "Understanding: built-in Hinglish engine",
          true,
          "Active · no key",
          "",
        )}

        {row(
          "Wispr Flow API (better speech)",
          !!engines?.wispr,
          "Key set",
          "Key not set",
        )}

        {row(
          "AI model (free-form speech, photo to form)",
          !!engines?.ai,
          "Key set",
          "Key not set",
        )}
      </div>
    </div>
  );
}

export default StatusPanel;
