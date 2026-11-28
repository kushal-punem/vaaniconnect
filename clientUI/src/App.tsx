import { useEffect, useMemo, useState } from "react";
import * as api from "./api";
import type {
  Engines,
  FieldResult,
  FormSchema,
  FormStatus,
  FormValues,
} from "./types";
import ANCForm from "./components/form/ANCForm";
import Header from "./components/Header";
import VoiceSidebar from "./components/voice/VoiceSidebar";
import { ancRisks, readBack, riskText, toInput } from "./readback";
import { speak } from "./voice/tts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const REDUCED =
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function App() {
  const [forms, setForms] = useState<FormSchema[]>([]);
  const [tab, setTab] = useState<string>("");
  const [engines, setEngines] = useState<Engines | null>(null);

  const [values, setValues] = useState<FormValues>({});
  const [status, setStatus] = useState<FormStatus>({});
  const [popKey, setPopKey] = useState("");

  const [heard, setHeard] = useState("");
  const [say, setSay] = useState("");
  const [awaiting, setAwaiting] = useState(false);

  const [readAloud, setReadAloud] = useState(true);

  const [submissions, setSubmissions] = useState<api.Submission[]>([]);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .getForms()
      .then((f) => {
        setForms(f);

        setTab(f.find((x) => x.engine === "anc")?.id || f[0]?.id || "register");
      })
      .catch((e) => setError(String(e.message)));

    api
      .getStatus()
      .then((s) => setEngines(s.engines))
      .catch(() => {});

    api
      .getSubmissions()
      .then(setSubmissions)
      .catch(() => {});
  }, []);

  const form = useMemo(() => forms.find((f) => f.id === tab), [forms, tab]);

  const risks = form?.engine === "anc" ? ancRisks(values) : [];

  function tell(text: string) {
    setSay(text);

    if (readAloud) {
      speak(text);
    }
  }

  function clear() {
    setValues({});
    setStatus({});
    setSay("");
    setHeard("");
    setAwaiting(false);
    setPopKey("");
  }

  async function handleText(text: string) {
    if (!form || !text.trim()) {
      return;
    }

    setHeard(text);

    try {
      const res = await api.extract(form, text);

      if (res.confirm && awaiting) {
        setAwaiting(false);

        tell("Theek hai. Form bhar diya. Check karke Submit dabaayein.");

        return;
      }

      const ids = Object.keys(res.values);

      if (!ids.length) {
        tell(
          "Awaaz saaf nahi aayi ya kuch samajh nahi aaya. Phone paas rakh kar phir se boliye.",
        );

        return;
      }

      const correcting = awaiting;

      const next: FormValues = correcting ? { ...values } : {};
      const nextStatus: FormStatus = correcting ? { ...status } : {};

      // Fill fields one by one so the new UI keeps the
      // old "filling itself" effect.
      for (const f of form.fields) {
        const r: FieldResult | undefined = res.values[f.id];

        if (!r) {
          if (!correcting) {
            nextStatus[f.id] = {
              status: "missing",
            };
          }

          continue;
        }

        next[f.id] = toInput(form, f.id, r);

        nextStatus[f.id] = {
          status: r.status,
          note: r.note,
        };

        setValues({ ...next });
        setStatus({ ...nextStatus });
        setPopKey(f.id);

        if (!REDUCED) {
          await wait(160);
        }
      }

      setValues(next);
      setStatus(nextStatus);
      setPopKey("");

      const currentRisks = form.engine === "anc" ? ancRisks(next) : [];

      tell(
        readBack(
          form,
          next,
          res.values,
          currentRisks,
          correcting ? ids : undefined,
        ),
      );

      setAwaiting(true);
    } catch (e) {
      tell("Server se jawab nahi aaya. Phir se koshish karein.");
      console.error(e);
    }
  }

  void handleText;

  async function handleSubmit() {
    if (!form) {
      return;
    }

    const nameField =
      form.fields.find((f) => f.id === "name") || form.fields[0];

    const details = form.fields
      .filter(
        (f) =>
          f.id !== nameField.id &&
          values[f.id] &&
          !(Array.isArray(values[f.id]) && !values[f.id].length),
      )
      .slice(0, 4)
      .map(
        (f) =>
          `${f.label.split(" · ").pop()}: ${
            Array.isArray(values[f.id])
              ? (values[f.id] as string[]).join(", ")
              : values[f.id]
          }`,
      )
      .join(" · ");

    const saved = await api.submit({
      formId: form.id,
      formTitle: form.title.split(" · ").pop() || form.title,
      name: String(values[nameField.id] || ""),
      details,
      risks,
    });

    setSubmissions((s) => [...s, saved]);

    clear();

    setToast("Submitted by you and saved to the register");

    setTimeout(() => {
      setToast("");
    }, 2600);
  }

  const canSubmit = Object.values(values).some((v) =>
    Array.isArray(v) ? v.length : v,
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <main className="mx-auto max-w-7xl px-6 py-8 lg:py-10">
        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            Could not load forms: {error}
          </div>
        )}

        {tab === "register" ? (
          <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Register</h2>

              <p className="mt-1 text-sm text-gray-500">
                Forms submitted from this device
              </p>
            </div>

            {submissions.length === 0 ? (
              <p className="text-sm text-gray-500">No submissions yet.</p>
            ) : (
              <div className="space-y-3">
                {submissions.map((submission, index) => (
                  <div
                    key={submission.id ?? index}
                    className="rounded-2xl border border-gray-200 bg-gray-50 p-4"
                  >
                    <p className="font-medium text-gray-900">
                      {submission.name}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      {submission.details}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : form ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section
              className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm lg:p-8"
              aria-live="polite"
            >
              {risks.length > 0 && (
                <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
                  {riskText(risks)}{" "}
                  <span className="text-amber-700">
                    (Referral prompt, not a diagnosis.)
                  </span>
                </div>
              )}

              <ANCForm
                form={form}
                values={values}
                status={status}
                popKey={popKey}
                onChange={(id: string, value: string | string[]) => {
                  setValues((s) => ({
                    ...s,
                    [id]: value,
                  }));

                  setStatus((s) => ({
                    ...s,
                    [id]: {
                      status: "ok",
                    },
                  }));
                }}
              />

              <div className="mt-8 flex flex-col gap-4 border-t border-gray-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-5 text-gray-500">
                  Fields fill from your voice. You can still edit any field by
                  hand.
                </p>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={clear}
                    className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    Clear
                  </button>

                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={handleSubmit}
                    className={`rounded-xl px-5 py-2.5 text-sm font-medium text-white transition ${
                      canSubmit
                        ? "bg-gray-900 hover:bg-gray-800"
                        : "cursor-not-allowed bg-gray-300"
                    }`}
                  >
                    Submit
                  </button>
                </div>
              </div>
            </section>

            <VoiceSidebar
              heard={heard}
              setHeard={setHeard}
              onText={handleText}
              samples={form.samples || []}
              correction={form.correctionSample}
              awaiting={awaiting}
              say={say}
              engines={engines}
              onYes={() => {
                setAwaiting(false);
                tell(
                  "Theek hai. Form bhar diya. Check karke Submit dabaayein.",
                );
              }}
              readAloud={readAloud}
              setReadAloud={setReadAloud}
            />
          </div>
        ) : (
          <div className="rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-gray-500">Loading form...</p>
          </div>
        )}
      </main>

      {toast && (
        <div
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-gray-900 px-5 py-3 text-sm font-medium text-white shadow-lg"
          role="status"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
