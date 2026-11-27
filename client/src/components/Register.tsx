import type { Submission } from '../api';

export function Register({ items }: { items: Submission[] }) {
  if (!items.length) return <p className="empty">Nothing submitted yet. Fill a form by voice and press Submit.</p>;
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Time</th><th>Form</th><th>Name</th><th>Details</th><th>Risk</th></tr></thead>
        <tbody>
          {items.slice().reverse().map((r) => (
            <tr key={r.id}>
              <td>{new Date(r.time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
              <td>{r.formTitle}</td>
              <td>{r.name}</td>
              <td>{r.details}</td>
              <td>{r.risks.length ? <span className="pill">{r.risks.join(', ')}</span> : <span className="pill ok">None</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
