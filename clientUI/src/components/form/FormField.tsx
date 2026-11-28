import type {
  FormField as FormFieldType,
  FormStatus,
  FormValues,
} from "../../types";

interface Props {
  field: FormFieldType;
  value: FormValues[string];
  status?: FormStatus[string];
  popKey: string;
  onChange: (id: string, value: string | string[]) => void;
}

function FormField({ field, value, status, popKey, onChange }: Props) {
  const inputId = `f-${field.id}`;
  const fieldStatus = status?.status;

  const inputClass = `
    w-full rounded-xl border bg-white px-4 py-3 text-sm text-gray-900
    outline-none transition
    placeholder:text-gray-400
    focus:border-green-500 focus:ring-2 focus:ring-green-100
  `;

  let input: React.ReactNode;

  if (field.type === "dropdown") {
    input = (
      <select
        id={inputId}
        value={(value as string) || ""}
        onChange={(e) => onChange(field.id, e.target.value)}
        className={inputClass}
      >
        <option value="">Select</option>

        {field.options?.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  } 
  else if (field.type === "checkboxes") {
    const list = (value as string[]) || [];

    input = (
      <div className="grid gap-3 sm:grid-cols-2">
        {field.options?.map((option, index) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-700 transition hover:bg-gray-50"
          >
            <input
              type="checkbox"
              checked={list.includes(option)}
              onChange={(e) =>
                onChange(
                  field.id,
                  e.target.checked
                    ? [...list, option]
                    : list.filter((item) => item !== option),
                )
              }
              className="h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
            />

            <span>{field.optionLabels?.[index] || option}</span>
          </label>
        ))}
      </div>
    );
  } 
  else if (field.type === "bp") {
    const [systolic = "", diastolic = ""] = String(value || "/").split("/");

    input = (
      <div className="flex items-center gap-3">
        <input
          aria-label="Upper BP"
          inputMode="numeric"
          value={systolic}
          onChange={(e) => onChange(field.id, `${e.target.value}/${diastolic}`)}
          placeholder="Systolic"
          className={inputClass}
        />

        <span className="text-lg font-medium text-gray-400">/</span>

        <input
          aria-label="Lower BP"
          inputMode="numeric"
          value={diastolic}
          onChange={(e) => onChange(field.id, `${systolic}/${e.target.value}`)}
          placeholder="Diastolic"
          className={inputClass}
        />
      </div>
    );
  } 
  else {
    input = (
      <input
        id={inputId}
        type={field.type === "date" ? "date" : "text"}
        inputMode={
          field.type === "number" || field.type === "phone"
            ? "numeric"
            : undefined
        }
        value={(value as string) || ""}
        onChange={(e) => onChange(field.id, e.target.value)}
        className={inputClass}
      />
    );
  }

  return (
    <div
      className={`
        rounded-2xl border p-4 transition-all duration-300
        ${
          fieldStatus === "ok"
            ? "border-green-200 bg-green-50/60"
            : fieldStatus === "unsure"
              ? "border-yellow-200 bg-yellow-50/60"
              : fieldStatus === "missing"
                ? "border-gray-200 bg-gray-50/70"
                : "border-gray-200 bg-white"
        }
        ${popKey === field.id ? "ring-2 ring-green-200" : ""}
      `}
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <label
          htmlFor={
            field.type === "checkboxes" || field.type === "bp"
              ? undefined
              : inputId
          }
          className="text-sm font-medium text-gray-800"
        >
          {field.label}
        </label>

        {fieldStatus === "ok" && (
          <span className="text-xs font-medium text-green-700">
            Voice filled
          </span>
        )}

        {fieldStatus === "unsure" && (
          <span className="text-xs font-medium text-yellow-700">Review</span>
        )}
      </div>

      {input}

      {status?.note && (
        <p className="mt-2 text-xs leading-5 text-gray-500">{status.note}</p>
      )}
    </div>
  );
}

export default FormField;
