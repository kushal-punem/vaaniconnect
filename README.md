# VaaniConnect

**Bolo, form bhar jaayega.** Speak one sentence in Hindi, English or Hinglish, and VaaniConnect fills the whole form, reads it back to you in Hindi and flags health risks.

It is built first for **ASHA health workers**, who record every home visit twice: once on paper, then again in a government app.

## Run it (one command)

```bash
docker compose up --build
```

Then open **http://localhost:3000 in Chrome or Edge**.

- No API keys are needed. The whole flow below works out of the box.
- The mic only works on `localhost` or HTTPS. Browsers block it on plain `http://<ip-address>`.
- Speech recognition needs Chrome or Edge. Other browsers show a notice in the voice panel.

## Try it

1. Tap the **mic** in the right panel and say a sentence. The **Try an example** panel on the left lists sentences you can read out, for example:
   > Sunita Devi, Rampur, saat mahine, BP ek sau tees by nabbe, Hb das, tees IFA goli, Td dusra, koi dikkat nahi, agla checkup paanch December
2. Tap the mic again to stop. Each field fills in turn, and VaaniConnect reads the entry back in Hindi.
3. Try a risky reading such as `BP 150/100 Hb 6.5`. A referral banner appears above the form.
4. To fix a value, press **Correct by voice** and say only the change, e.g. `nahi, BP 140 by 90`. Only that field changes. You can also edit any field by hand.
5. When it looks right, say **haan** or press **Correct**, then press **Submit**. VaaniConnect never submits by itself.

More sentences, including Devanagari, self-corrections and negations: [`docs/demo-sentences.md`](docs/demo-sentences.md)


## How it works

```
 Mic (Chrome speech recognition, hi-IN)
        │  text
        ▼
 POST /api/extract ──► built-in Hinglish engine ──► field values + status + risks
        │
        ▼
 Form fills field by field ──► Hindi read-back (browser voice) ──► Correct / haan ──► Submit
```

The built-in engine (`server/src/engine`) understands:

- Hindi script and Roman Hinglish
- Hindi number words (*ek sau tees* = 130) and digits spoken one by one (phone numbers)
- Blood pressure as `130 by 90`, `130/90` or `130 बाय 90`
- Dates such as *paanch December* or *5 दिसंबर*
- Village and option names, even when slightly misheard (*Belah* → Belha)
- Negations (*bukhar nahi*) and self-corrections (*130 by 90 nahi 140 by 90*)

Each field gets a status: **ok**, **unsure** (for example an impossible BP of 310/90) or **missing**. For the ANC form, high-risk readings (BP ≥ 140/90, Hb < 7, danger signs such as headache, swelling or fever) raise a referral prompt. That prompt is not a diagnosis.

### Forms are data

Each form is a JSON file in [`server/forms`](server/forms). To add a form, add a file:

```json
{
  "id": "my-form",
  "title": "My Form",
  "engine": "generic",
  "samples": ["naam Ramesh Kumar umar 45 ..."],
  "fields": [
    { "id": "name", "label": "Name / नाम", "type": "text", "syn": ["naam"] },
    { "id": "age",  "label": "Age / उम्र",  "type": "number", "min": 0, "max": 120 }
  ]
}
```

Generic forms support the field types `text`, `number` (with optional `min`/`max`), `dropdown` (with `options`), `date` and `phone`, and `syn` lists the spoken words that introduce a field. Setting `engine: "anc"` switches to the ANC-specific extractor, which adds `bp` and `checkboxes` fields and the risk rules. Note that the current UI only renders the form with `engine: "anc"`.



## Optional keys

Copy `.env.example` to `.env` and fill in only what you have. **Never commit `.env`.**

| Variable | Used for |
|---|---|
| `WISPR_API_KEY` | Wispr Flow speech-to-text (not wired up yet) |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | An OpenAI-compatible model for understanding (not wired up yet) |

The server logs which engines are active when it starts.

## Develop without Docker

Requires Node 22 (the same version as the Dockerfile and CI).

```bash
npm run install:all
npm run dev:server        # API on http://localhost:3000
npm run dev:client        # app on http://localhost:5173 (proxies /api to :3000)
```

| Command | What it does |
|---|---|
| `npm test` | Engine unit tests (Vitest, `server/tests`) |
| `npm run build` | Builds the client (`client/dist`) and server (`server/dist`) |
| `npm start` | Runs the built server, which also serves the built client |
| `npm --prefix client run lint` | ESLint for the client |
| `bash scripts/smoke-test.sh [url]` | Checks a running instance: UI, assets and every API endpoint |


## Project structure

```
client/                 React 19 + Vite + TypeScript + Tailwind
  src/App.tsx             screen layout, fill / correct / submit flow
  src/components/         Header, SuggestionContainer, form/, voice/VoiceSidebar
  src/voice/              webSpeech.ts (speech recognition), tts.ts (Hindi read-back)
  src/readback.ts         builds the spoken summary and risk text
server/                 Node + Express 5 + TypeScript
  src/routes/api.ts       all /api endpoints
  src/engine/             built-in Hinglish engine (engine.js) + typed wrapper
  forms/                  form schemas (JSON)
  tests/                  engine unit tests
data/                   saved submissions (created at runtime, a Docker volume)
docs/                   demo sentences
scripts/                smoke test used by CI
```


## License

MIT, see [LICENSE](LICENSE).
