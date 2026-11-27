import type { FormSchema, FormStatus, FormValues } from '../types';

interface Props {
  form: FormSchema;
  values: FormValues;
  status: FormStatus;
  popKey: string;
  onChange: (id: string, value: string | string[]) => void;
}

// Renders any form from its JSON schema. Fields light up green / yellow / grey after voice fill.
export function FormView({ form, values, status, popKey, onChange }: Props) {
  return (
    <div className="fields">
      {form.fields.map((f) => {
        const st = status[f.id];
        const val = values[f.id];
        const id = `f-${f.id}`;
        let input;
        if (f.type === 'dropdown') {
          input = (
            <select id={id} value={(val as string) || ''} onChange={(e) => onChange(f.id, e.target.value)}>
              <option value="">Select</option>
              {f.options?.map((o) => <option key={o}>{o}</option>)}
            </select>
          );
        } else if (f.type === 'checkboxes') {
          const list = (val as string[]) || [];
          input = (
            <div className="checks">
              {f.options?.map((o, i) => (
                <label key={o}>
                  <input type="checkbox" checked={list.includes(o)}
                    onChange={(e) => onChange(f.id, e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />
                  {f.optionLabels?.[i] || o}
                </label>
              ))}
            </div>
          );
        } else if (f.type === 'bp') {
          const [s = '', d = ''] = String(val || '/').split('/');
          input = (
            <div className="pair">
              <input aria-label="Upper BP" inputMode="numeric" value={s} onChange={(e) => onChange(f.id, `${e.target.value}/${d}`)} />
              <span>/</span>
              <input aria-label="Lower BP" inputMode="numeric" value={d} onChange={(e) => onChange(f.id, `${s}/${e.target.value}`)} />
            </div>
          );
        } else {
          input = (
            <input id={id} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' || f.type === 'phone' ? 'numeric' : undefined}
              value={(val as string) || ''} onChange={(e) => onChange(f.id, e.target.value)} />
          );
        }
        return (
          <div key={f.id} className={`f ${f.type === 'checkboxes' ? 'wide' : ''} ${popKey === f.id ? 'pop' : ''}`} data-s={st?.status}>
            {f.type === 'checkboxes' || f.type === 'bp' ? <span className="lab">{f.label}</span> : <label htmlFor={id}>{f.label}</label>}
            {input}
            <div className="note">{st?.note}</div>
          </div>
        );
      })}
    </div>
  );
}
