# VaaniConnect: improvement tasks

Brief for a coding agent. Work on branch `kushal-dev-test`. Treat the code as the starter commit
(`2d33f1e`): nothing below has been implemented yet.

**Do one problem at a time, in order (1, then 2, then 3).** For each problem:
1. Read the relevant code and write a short plan. Wait for approval before coding.
2. Implement it, with tests.
3. Run `npm test` (all old and new tests must pass). Then give manual test steps.
4. Make one commit per problem.

---

## Project context

VaaniConnect is a voice-first form filler for India. The user speaks one sentence in Hindi, English
or Hinglish, and the form fills itself, reads the values back and flags health risks. It was built
first for ASHA health workers (antenatal home-visit form), for the Scaler × Wispr Flow
"India Runs on Voice" hackathon.

### Stack and layout
```
client/   React 19 + Vite + TypeScript: form screen, mic, read-back, register
  src/App.tsx                 main state: values, status, awaiting (confirm mode), handleText(), clear()
  src/components/VoicePanel.tsx   mic button (tap or hold Space), typing box, sample chips, "VaaniConnect says" card
  src/components/FormView.tsx     renders any form from its JSON schema; status colours ok / unsure / missing
  src/voice/webSpeech.ts      Chrome speech recognition (hi-IN), continuous=false, onInterim / onFinal
  src/voice/tts.ts            speak() / stopSpeaking() with the browser Hindi voice
  src/readback.ts             builds the spoken read-back sentence, ANC risk rules
server/   Node + Express + TypeScript
  src/routes/api.ts           POST /api/extract {form|formId, text} -> {confirm, values, risks}
  src/engine/engine.js        built-in Hinglish engine (no API key): tokenize, norm, numbers, dates,
                              fuzzy option match, extractANC(), extractGeneric(), isYes()
  src/engine/index.ts         typed wrapper: extract(), risks(), isYes()
  forms/*.json                form schemas (anc-visit uses engine "anc", scheme-application uses "generic")
  tests/engine.test.ts        Vitest tests (9 passing)
```
Commands: `npm run install:all`, `npm run dev:server` (port 3000), `npm run dev:client` (port 5173),
`npm test`, `docker compose up --build`.

### How it works today
- `VoicePanel` listens once (`continuous=false`) and sends the final text to `App.handleText()`.
- `handleText()` calls `/api/extract`, then fills fields one by one in form order and speaks a read-back
  ending in "Sahi hai?". It then sets `awaiting=true`.
- While `awaiting`, the next sentence is a **correction**: it is merged into the current values
  (e.g. "nahi, BP 140 by 90" changes only BP). "haan" / "sahi hai" confirms (`isYes`).
- The engine already handles self-correction inside one field ("BP 130 by 90 nahi 140 by 90"),
  negation ("bukhar nahi"), Hindi number words and fuzzy village/option names.
- Field status: `ok` (green), `unsure` (yellow, with a note), `missing` (grey).
- The **Clear** button empties the form; there is no voice command for it, and no undo.
- The read-back mentions missing fields only for the ANC form (name, months, BP, Hb), and only as one
  sentence. Nothing asks the user about them one by one.

### Rules that must not break
- Everything works with **no API key** (built-in engine). Optional keys only add upgrades with fallback.
- VaaniConnect **never submits a form on its own**. Only the user presses Submit.
- The user can always edit any field by hand.
- Spoken and on-screen messages stay in the existing Roman-Hindi style
  ("Theek hai. Form bhar diya.").
- Keep new logic in **plain TypeScript modules with no React or DOM inside**
  (e.g. `client/src/logic/*.ts` or the server engine). Problem 3 (browser extension) will reuse them.
- Add Vitest to `client/` (jsdom environment) to test those modules. Keep server tests in `server/tests`.

---

## Problem 1: Interruptions and voice commands ("clear all, start again")

### The problem
If the user changes their mind halfway through speaking, there is no way to say so. For example:
> "Sunita Devi, Rampur, saat mahine… **nahi nahi, sab clear karo**. Rekha Kumari, Ramnagar, chaar mahine"

Today the whole sentence goes to the engine, and the old and new values get mixed. There is also no
voice "undo", no "clear just this field", and if the user starts talking while VaaniConnect is still
reading back, the voice keeps talking.

### Expected behaviour
1. **Clear all:** "clear all", "sab clear karo", "sab hata do", "sab mita do", "reset",
   "start over", "shuru se", "phir se shuru karo" empty every field.
2. **Restart in the same sentence:** only the text **after** the last clear-all command is used.
   "Sunita Devi Rampur … sab clear karo, Rekha Kumari Ramnagar 4 mahine" gives name Rekha Kumari,
   village Ramnagar, months 4. Nothing from Sunita remains.
3. **Clear one field:** "BP hata do", "clear village", "gaon mita do", "naam clear karo" empty only that
   field. Find the field by its label or synonyms, the same way extraction does.
4. **Undo:** "undo", "wapas karo", "pichla wala wapas", "galti ho gayi wapas karo" restore the form to
   how it was before the last voice action. Allow several undos in a row.
5. **Barge-in:** if the user taps the mic or starts speaking while TTS is talking, the speech stops
   at once. (Partly there: `VoicePanel.start()` calls `stopSpeaking()`.)
6. **Live command detection (nice to have):** while listening, if the interim transcript contains a
   clear-all command, clear the form immediately and show "Sab clear. Ab boliye…", without waiting
   for the sentence to end.
7. After a command, speak a short confirmation: "Sab clear kar diya. Ab phir se boliye." /
   "BP hata diya." / "Pichla badlav wapas kar diya."

### Watch out for
- **"nahi" is not a command.** It already means correction ("130 nahi 140") or negation
  ("bukhar nahi"). Only explicit command words (clear / hata / mita / reset / undo / wapas /
  shuru se) may trigger commands. "nahi nahi" alone must not clear anything.
- "phir se" alone is ambiguous ("phir se boliye"). Require "phir se shuru" or "shuru se".
- "wapas" must not fire inside normal content. Require it together with karo / lo / undo, or alone
  as the whole sentence.
- Commands work in Roman Hinglish **and** Devanagari ("सब क्लियर करो", "सब हटा दो"). Reuse the engine's
  `tokenize` / `norm`, which already transliterates. Note: "क्लियर" becomes `kliyar`, not `clear`, so
  add the transliterated spellings to the command word lists.

### Suggested design
- **Server:** a new module `server/src/engine/commands.ts` (using `VE.tokenize`/`VE.norm`) with
  `parseCommands(form, text) -> { ops: Op[], rest: string }`, where
  `Op = {op:'clear_all'} | {op:'clear', field} | {op:'undo'}`. `rest` is the text left to extract
  from (after the last clear_all, with command words removed).
- `/api/extract` runs `parseCommands` first, extracts only from `rest`, and returns `ops` with
  `values`. Keep the response backwards-compatible.
- **Client:** `client/src/logic/history.ts`, a pure undo stack of snapshots `{values, status}`
  (push before every voice change; `undo()` pops). `App.handleText` applies `ops` in order
  (clear_all, then clear one, then undo), then fills values from `rest`.
- After clear_all, the next sentence is a **fresh fill**, not a correction (`awaiting=false`).

### Acceptance tests (at least)
- Server: "Sunita Devi Rampur saat mahine sab clear karo Rekha Kumari Ramnagar 4 mahine" gives
  `ops=[clear_all]`, and the values hold only Rekha / Ramnagar / 4.
- "BP hata do" gives `ops=[{clear, field:'bp'}]` and no values. "gaon mita do" on the scheme form
  clears village.
- "undo" and "wapas karo" give `ops=[undo]`.
- "130 nahi 140", "bukhar nahi", "nahi nahi" and "phir se boliye" give **no** ops (regression guard).
- Devanagari "सब क्लियर करो" gives clear_all.
- Client: history push / undo / multiple undo / undo on an empty stack does nothing.
- All 9 existing engine tests still pass.

---

## Problem 2: Voice review for fields that are missing, unsure or wrong

### The problem
After one sentence, some fields are often left empty (missing), filled with a guess (unsure), or not
fillable: a dropdown value that is not an option, a date that wasn't understood, checkboxes not
mentioned. The user should not have to work out what is wrong. One sentence fills the whole form,
then VaaniConnect, like a voice agent, says **everything** that is missing or wrong in **one** reply.
The user corrects it in one sentence (one field or many), the form updates, and VaaniConnect says
what is still wrong, until nothing is left.

### Expected behaviour
1. After a fill, find the **problem fields** in form order (checkboxes nobody mentioned, such as
   danger signs, last). A field has a problem if it is:
   - **missing** and required (`"required": true` in the form JSON; for ANC: name, months, bp, hb),
   - **unsure** (engine status `unsure`, e.g. misheard village "Belah", only one name, BP 310/90),
   - **invalid** (dropdown value not in options, date not understood, phone with wrong digit count).
2. Read back what was filled correctly (short), then name **all** problems in one reply:
   "Gaon Belha suna, sahi hai? BP 130 suna, neeche wala number nahi mila. Garbh ke mahine aur Hb
   nahi mile. Khatre ke lakshan bhi bataiye." Guesses first. At most 4 fields are spoken; with more,
   add "Baaki screen par dekhiye."
3. **Highlight all** problem fields on screen and scroll to the first.
4. When the reply finishes speaking, **start listening automatically** (TTS `onend`). The tap-to-speak
   mic still works.
5. The correction is a normal sentence and can fix **many fields at once**: "BP 130 by 90, saat
   mahine, Hb 9, koi lakshan nahi". Values merge into the form. Fields that are already fine change
   only when the sentence names them ("naam Rekha Devi"), so leftover words don't replace the name.
6. "haan" accepts the guesses that were read out ("Gaon Belha suna, sahi hai?"). "haan, BP 130 by 90"
   accepts them **and** applies the correction.
7. **One problem left:** ask that field's own question ("Gaon kaunsa hai? Rampur, Ramnagar, Belha,
   Sirsa ya Dhanpur?") and read a short answer as its value: "Rampur", "nabbe" (after "BP 130 suna"),
   "paanch December". "nahi" to a guess reads the options.
8. Nothing left: "Sab bhar gaya. Sahi hai?". "haan" means confirmed, and the user still presses
   Submit (never auto-submit). A correction here is applied and "Sahi hai?" is asked again.
9. Commands during the review:
   - "ruko", "band karo", "bas", "baad mein" stop the review. The form stays as it is; a later
     correction carries on.
   - Problem 1 commands (clear all, undo) still work. Bare "clear karo" asks "Poora form clear karun?"
     first.
10. If **two sentences in a row** fix nothing, say "Baaki haath se bhar dijiye", mark the fields left
    for hand filling and stop listening.
11. **Barge-in:** if the user speaks while VaaniConnect is talking, stop the TTS and listen.

### Design (as built)
- **Server:** `POST /api/extract {form, text, followup, locked, focusField, focusValue}`.
  `followup`: "ruko", a plain "haan" / "nahi", and "haan, <correction>" are understood. `locked`:
  fields that are fine, changed only when named. `focusField`: the one problem left, so a short
  answer is its value (`server/src/engine/focus.ts`).
- **Client:** `client/src/logic/followup.ts`, a pure state machine
  `idle → reviewing → (askClear | paused) → done`, with `problemOf`, `buildQueue`,
  `problemSummary` (the one spoken list), `questionFor` (one field's question) and
  `next(state, event)`. React stays in `App.tsx` / `VoicePanel.tsx`.
- **TTS:** `speak(text, {onEnd})` so the app knows when to start listening.

### Acceptance tests (at least)
- Problem fields after "Sunita Devi Belah BP 130" on ANC: unsure village (Belah→Belha), missing
  months, BP with no lower number, missing Hb, danger signs last. All named in one reply.
- One correction sentence fixes several fields; only what is still wrong is named next.
- "haan" accepts the guesses read out; "haan, <correction>" does both.
- One problem left: short answers fill it ("Rampur", "ek sau tees by nabbe", "paanch December",
  "sar dard aur sujan", "koi nahi").
- Locked fields are not replaced by leftover words ("sar dard" does not become the name).
- Two sentences that fix nothing → hand filling; "ruko" stops; an empty list → "Sahi hai?".
- Never calls submit.

---

## Problem 3 (later): Browser extension that fills any form on the internet

**Do not start this until Problems 1 and 2 are done and the user asks for it.**

### The problem
The engine only works on forms defined in `server/forms/*.json`. The goal is a Chrome extension that
can fill a **random form on any website** by voice, reusing the same engine and the logic from
Problems 1 and 2.

### Approach
- Build with **WXT** (Manifest V3) in a new `extension/` folder. It must not affect Docker or the app.
- **Scanner (content script):** read the page into the same `FormSchema` the server already accepts
  (`/api/extract` takes `{form, text}`). For each field, find its label using, in order:
  aria-labelledby, aria-label, `<label for>`, wrapping `<label>`, placeholder, title, nearby text,
  then a humanised name/id. Also collect type, options, required, and Hinglish synonyms
  ("Full Name" → naam, "Age" → umar, "City" → shahar). A synonym shared by two fields goes to the
  field with the shorter label, or is dropped on a tie.
  Walk open shadow roots. Skip search boxes, passwords, hidden, disabled and invisible inputs.
  Radio groups become dropdowns.
- **Filler:** set values with the browser's **native value setter**, then fire `input` and `change`
  events. Without that, React/Vue/Angular forms ignore the change. Then **read every field back**
  and report filled / unsure / failed. The failed list feeds Problem 2's voice review.
- **Side panel:** mic and typing box. It calls the server and sends scan/fill messages to the tab.
- **Engine upgrades real web forms need** (in `engine.js`):
  - an `email` field type: "rahul dot sharma at the rate gmail dot com" → rahul.sharma@gmail.com;
    keep typed emails as one token in `tokenize` (its `.` handling splits them);
  - the year in dates: "5 March 1998" → 1998-03-05 (today the year is dropped and the date rolls
    forward);
  - a bug in `extractGeneric`: "gmail" fuzzy-matches the label "email" (edit distance 1), which
    restarts the email field. Ignore a repeated label hit for the same field unless it is an
    exact match.

### Known gotchas (already found while prototyping)
- An empty `<option value="">-- Select --</option>` "matches" any text in prefix matching. Skip
  empty or placeholder options.
- Side panels cannot show Chrome's mic permission prompt. Open a one-time extension tab that calls
  `getUserMedia` to grant it.
- Without the `tabs` permission, `tab.url` and `tab.title` are hidden. Don't rely on them.
- Tabs that were open before the extension was installed need one reload before the content script
  is there.
- Labels come from untrusted websites. Render them with `textContent`, never `innerHTML`.
- Later: iframes (`allFrames`), checkboxes, custom dropdowns (react-select / MUI: click to open, wait,
  click the option), date pickers that aren't `<input type=date>`.

### Acceptance tests
- Unit tests (Vitest + jsdom) on a realistic test page (`extension/test-pages/job-application.html`)
  with labelled inputs, a `<select>`, a radio group, a date, a textarea with a `<div>` label, a
  shadow-DOM input, and ignored fields (search, password, hidden, disabled, `display:none`).
- A React controlled-input test proving React **state** updates, not just the visible value.
- An end-to-end test: scan → real engine → fill, for an English sentence and a Hinglish sentence.
