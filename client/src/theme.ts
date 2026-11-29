// Light / dark theme: follows the system until the user picks one with the header toggle, then remembers it.
// index.html applies the saved choice before the first paint, so the page never flashes the wrong theme.

export type Theme = 'light' | 'dark';
const KEY = 'vaani-theme';

export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* storage blocked */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Show `t` and remember it. */
export function applyTheme(t: Theme, remember = true): void {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#121211' : '#f7f5f0');
  if (remember) { try { localStorage.setItem(KEY, t); } catch { /* storage blocked */ } }
}
