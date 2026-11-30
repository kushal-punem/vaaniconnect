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
      <div className="mb-3">
        <div className="text-xl font-bold tracking-wider text-[#214D3B]">
          {form.title}
        </div>

        <p className="text-xs text-[#5F7466]">{form.subtitle}</p>
      </div>

      <div className="rounded-2xl border border-[#C5E6D3] bg-white px-5 py-4">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-[#214D3B]">
            Beneficiary & visit details
          </h3>

          <p className="mt-0.5 text-xs text-[#5F7466]">
            Enter or capture the antenatal visit information.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-4">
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

          <div className="col-span-2">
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
