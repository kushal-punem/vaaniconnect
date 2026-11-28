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
      <div className="mb-4">
        <h2 className="text-2xl font-bold tracking-wider text-[#214D3B]">
          {form.title}
        </h2>

        <p className="mt-1.5 text-sm leading-5 text-[#5F7466]">
          {form.subtitle}
        </p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-[#214D3B]">
            Beneficiary & Visit Details
          </h3>

          <p className="mt-1 text-sm text-[#5F7466]">
            Enter or Capture the Antenatal Visit Information.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <FormField
            field={form.fields.find((field) => field.id === "name")!}
            value={values.name}
            status={status.name}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "village")!}
            value={values.village}
            status={status.village}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "months")!}
            value={values.months}
            status={status.months}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "bp")!}
            value={values.bp}
            status={status.bp}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "hb")!}
            value={values.hb}
            status={status.hb}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "ifa")!}
            value={values.ifa}
            status={status.ifa}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "td")!}
            value={values.td}
            status={status.td}
            popKey={popKey}
            onChange={onChange}
          />

          <FormField
            field={form.fields.find((field) => field.id === "next")!}
            value={values.next}
            status={status.next}
            popKey={popKey}
            onChange={onChange}
          />

          <div className="sm:col-span-2">
            <FormField
              field={form.fields.find((field) => field.id === "signs")!}
              value={values.signs}
              status={status.signs}
              popKey={popKey}
              onChange={onChange}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export default ANCForm;
