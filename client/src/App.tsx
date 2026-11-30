import { useEffect, useState } from "react";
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
import SuggestionContainer from "./components/SuggestionContainer";
import BrowserWarning from "./components/BrowserWarning";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const REDUCED =
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function App() {
  const [forms, setForms] = useState<FormSchema[]>([]);
  const [engines, setEngines] = useState<Engines | null>(null);

  const [values, setValues] = useState<FormValues>({});
  const [status, setStatus] = useState<FormStatus>({});
  const [popKey, setPopKey] = useState("");

  const [heard, setHeard] = useState("");
  const [say, setSay] = useState("");
  const [awaiting, setAwaiting] = useState(false);

  const [readAloud, setReadAloud] = useState(true);

  const [error, setError] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [completedPatientName, setCompletedPatientName] = useState("");
  const [submitFocused, setSubmitFocused] = useState(false);

  const [resetVoice, setResetVoice] = useState(0);

  useEffect(() => {
    api
      .getForms()
      .then((f) => {
        setForms(f);
      })
      .catch((e) => setError(String(e.message)));

    api
      .getStatus()
      .then((s) => setEngines(s.engines))
      .catch(() => {});
  }, []);

  const form = forms.find((f) => f.engine === "anc");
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
    setResetVoice((value) => value + 1);
  }

  async function handleText(text: string) {
    if (!form || !text.trim()) return;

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

    await api.submit({
      formId: form.id,
      formTitle: form.title.split(" · ").pop() || form.title,
      name: String(values[nameField.id] || ""),
      details,
      risks,
    });

    setCompletedPatientName(String(values[nameField.id] || ""));
    setShowSuccess(true);
  }

  function handleNewForm() {
    clear();
    setShowSuccess(false);
  }

  const canSubmit = Object.values(values).some((v) =>
    Array.isArray(v) ? v.length : v,
  );

  return (
    <div className="min-h-screen bg-[#fcfffa]">
      <Header />

      {showSuccess ? (
        <main className="flex min-h-[calc(100vh-120px)] items-center justify-center px-4 py-12">
          <section className="w-full max-w-xl rounded-3xl border border-[#C5E6D3] bg-white p-8 text-center shadow-sm sm:p-10">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#E7F2EA]">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#137C66]">
                <svg
                  className="h-7 w-7 text-white"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12l4 4L19 6" />
                </svg>
              </div>
            </div>

            <h2 className="mt-6 text-2xl font-semibold text-[#214D3B]">
              ANC Entry Completed
            </h2>

            <p className="mt-2 text-sm text-[#5F7466]">
              You have completed voice to form demo
            </p>

            <div className="mt-8 rounded-2xl border border-[#C5E6D3] bg-[#E7F2EA] p-5 text-left">
              <h3 className="text-sm font-semibold text-[#214D3B]">
                Visit Summary
              </h3>

              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm text-[#5F7466]">Patient name</span>

                  <span className="text-sm font-medium text-[#345C46]">
                    {completedPatientName || "—"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm text-[#5F7466]">Date</span>

                  <span className="text-sm font-medium text-[#345C46]">
                    {new Date().toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNewForm}
              className="mt-8 w-full rounded-xl bg-[#345C46] px-5 py-3.5 text-sm font-medium text-white transition hover:bg-[#214D3B]"
            >
              Start a new ANC entry
            </button>
          </section>
        </main>
      ) : (
        <main className="mx-auto max-w-10xl px-20 py-6 lg:py-7">
          {error && (
            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              Could not load forms: {error}
            </div>
          )}

          {form ? (
            <div className="mx-auto grid w-full max-w-[1600px] gap-10 lg:grid-cols-[330px_minmax(0,1fr)_330px]">
              <SuggestionContainer samples={form.samples || []} />

              <section
                className="rounded-3xl border border-[#C5E6D3] bg-white p-6 shadow-sm lg:p-8"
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

                <div className="mt-4 flex flex-col gap-4 border-t border-[#C5E6D3] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-5 text-[#5F7466]">
                    Fields fill from your voice. You can still edit any field by
                    hand.
                  </p>

                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={clear}
                      className="rounded-xl border border-[#C5E6D3] bg-white px-5 py-2.5 text-sm font-medium text-[#345C46] transition hover:bg-[#E7F2EA]"
                    >
                      Clear
                    </button>

                    <button
                      type="button"
                      disabled={!canSubmit}
                      id="submit-button"
                      onClick={handleSubmit}
                      className={`rounded-xl px-5 py-2.5 text-sm font-medium text-white transition ${
                        canSubmit
                          ? `bg-[#345C46] hover:bg-[#214D3B] ${
                              submitFocused ? "submit-focus-glow" : ""
                            }`
                          : "cursor-not-allowed bg-[#C5E6D3] text-[#5F7466]"
                      }`}
                      onBlur={() => setSubmitFocused(false)}
                    >
                      Submit
                    </button>
                  </div>
                </div>
              </section>

              <VoiceSidebar
                key={resetVoice}
                heard={heard}
                setHeard={setHeard}
                onText={handleText}
                onCorrect={() => {
                  const submitButton = document.getElementById("submit-button");

                  if (submitButton) {
                    submitButton.focus();
                    setSubmitFocused(true);
                  }
                }}
                onCorrectByVoice={() => {
                  setHeard("");
                }}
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
            <div className="rounded-3xl border border-[#C5E6D3] bg-white p-8 text-center shadow-sm">
              <p className="text-sm text-[#5F7466]">Loading form...</p>
            </div>
          )}
        </main>
      )}

      <BrowserWarning />
    </div>
  );
}

export default App;
