import type { Submission } from '../api';

export function Register({ items }: { items: Submission[] }) {
  if (!items.length) return <p className="empty">Nothing submitted yet. Fill a form by voice and press Submit.</p>;
  return (
    <div className="scroll">
      <table className="stack">
        <thead><tr><th>Time</th><th>Form</th><th>Name</th><th>Details</th><th>Risk</th></tr></thead>
        <tbody>
          {items.slice().reverse().map((r) => (
            <tr key={r.id}>
              <td data-l="Time">{new Date(r.time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
              <td data-l="Form">{r.formTitle}</td>
              <td data-l="Name">{r.name || '—'}</td>
              <td data-l="Details">{r.details}</td>
              <td data-l="Risk">{r.risks.length ? <span className="pill">{r.risks.join(', ')}</span> : <span className="pill ok">None</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
