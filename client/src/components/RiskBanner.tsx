import type { FormValues } from '../types';
import { riskChips } from '../readback';

const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Jump to a field and put the cursor in it, so a reading that raised a risk can be checked or corrected. */
function goTo(field: string) {
  const box = document.querySelector<HTMLElement>(`[data-id="${CSS.escape(field)}"]`);
  box?.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
  box?.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true });
}

// The referral prompt: what to do first, then each risk with the reading that raised it.
// A prompt for the health worker, not a diagnosis.
export function RiskBanner({ risks, values }: { risks: string[]; values: FormValues }) {
  if (!risks.length) return null;
  return (
    <div className="alert" role="alert">
      <span className="alert-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.5 2.8 19.5h18.4L12 3.5z" /><path d="M12 10v4M12 17h.01" />
        </svg>
      </span>
      <div className="alert-body">
        <b>Aaj hi ANM ya PHC ko refer karein</b>
        <span className="alert-sub">Refer today · a prompt to act on, not a diagnosis</span>
        <div className="alert-chips">
          {riskChips(values, risks).map((c) => (
            <button key={c.field} type="button" onClick={() => goTo(c.field)} title="Show this field">
              {c.title} <span>· {c.detail}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
