import type { FormSchema, FormStatus, FormValues } from "../../types";
import FormField from "./FormField";

interface Props {
  form: FormSchema;
  values: FormValues;
  status: FormStatus;
  popKey: string;
  onChange: (id: string, value: string | string[]) => void;
}

function ANCForm({ form, values, status, popKey, onChange }: Props) {
  return (
    <section>
      <div className="mb-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-green-700">
          Antenatal home visit
        </p>

        <h2 className="text-2xl font-semibold tracking-tight text-gray-900">
          {form.title}
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">
          {form.subtitle}
        </p>
      </div>

      <div className="space-y-5">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-gray-900">
              Beneficiary & visit details
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              Enter or capture the antenatal visit information.
            </p>
          </div>

          <div className="space-y-4">
            {form.fields
              .filter((field) =>
                ["name", "village", "months"].includes(field.id),
              )
              .map((field) => (
                <FormField
                  key={field.id}
                  field={field}
                  value={values[field.id]}
                  status={status[field.id]}
                  popKey={popKey}
                  onChange={onChange}
                />
              ))}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-gray-900">
              Clinical observations
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              Record the observations from the visit.
            </p>
          </div>

          <div className="space-y-4">
            {form.fields
              .filter((field) => ["bp", "hb", "ifa", "td"].includes(field.id))
              .map((field) => (
                <FormField
                  key={field.id}
                  field={field}
                  value={values[field.id]}
                  status={status[field.id]}
                  popKey={popKey}
                  onChange={onChange}
                />
              ))}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-gray-900">
              Follow-up & danger signs
            </h3>
          </div>

          <div className="space-y-4">
            {form.fields
              .filter((field) => ["next", "signs"].includes(field.id))
              .map((field) => (
                <FormField
                  key={field.id}
                  field={field}
                  value={values[field.id]}
                  status={status[field.id]}
                  popKey={popKey}
                  onChange={onChange}
                />
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default ANCForm;
