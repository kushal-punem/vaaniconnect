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

  const inputClass = `
    w-full rounded-lg border border-[#C5E6D3] bg-white px-3 py-2 text-xs text-[#214D3B]
    outline-none transition
    placeholder:text-[#5F7466]
    focus:border-[#137C66] focus:ring-2 focus:ring-[#A9D9BF]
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
  } else if (field.type === "checkboxes") {
    const list = (value as string[]) || [];

    input = (
      <div className="grid grid-cols-4 gap-2">
        {field.options?.map((option, index) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#C5E6D3] px-3 py-2 text-sm text-[#345C46] transition hover:bg-[#E7F2EA]"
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
              className="h-4 w-4 rounded border-[#5F7466] text-[#137C66] focus:ring-[#137C66]"
            />

            <span>{field.optionLabels?.[index] || option}</span>
          </label>
        ))}
      </div>
    );
  } else if (field.type === "bp") {
    const [systolic = "", diastolic = ""] = String(value || "/").split("/");

    input = (
      <div className="flex items-center gap-2">
        <input
          aria-label="Upper BP"
          inputMode="numeric"
          value={systolic}
          onChange={(e) => onChange(field.id, `${e.target.value}/${diastolic}`)}
          placeholder="Systolic"
          className={inputClass}
        />

        <span className="text-base font-medium text-[#5F7466]">/</span>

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
  } else {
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
        min-w-0
        ${popKey === field.id ? "rounded-lg ring-2 ring-[#A9D9BF] ring-offset-1" : ""}
      `}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label
          htmlFor={
            field.type === "checkboxes" || field.type === "bp"
              ? undefined
              : inputId
          }
          className="text-xs font-bold text-[#345c46]"
        >
          {field.label}
        </label>

        {status?.status === "ok" && (
          <span className="text-[10px] font-medium text-[#48775B]">
            Voice filled
          </span>
        )}

        {status?.status === "unsure" && (
          <span className="text-[10px] font-medium text-yellow-700">
            Review
          </span>
        )}
      </div>

      {input}

      {status?.note && (
        <p className="mt-1 text-[10px] leading-4 text-[#5F7466]">
          {status.note}
        </p>
      )}
    </div>
  );
}

export default FormField;
