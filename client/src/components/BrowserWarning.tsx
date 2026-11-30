import { useState } from "react";
import { isBrowserSupported } from "../voice/webSpeech";

function BrowserWarning() {
  const [dismissed, setDismissed] = useState(false);

  if (isBrowserSupported() || dismissed) {
    return null;
  }

  return (
    <div
      role="alert"
      className="fixed bottom-4 left-4 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-lg"
    >
      <svg
        className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>

      <p className="leading-5">
        Browser is not compatible. Please use Chrome or Edge browser.
      </p>

      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss browser compatibility warning"
        className="ml-1 shrink-0 rounded-lg p-1 text-amber-700 transition hover:bg-amber-100 hover:text-amber-900"
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}

export default BrowserWarning;
