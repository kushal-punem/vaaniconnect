# VaaniConnect

**Bolo, form bhar jaayega.** Speak one sentence in Hindi, English or Hinglish, and VaaniConnect fills the entire form, reads it back and flags risks.

Built first for **ASHA health workers**, who record every home visit twice: once on paper, then again in a government app. Built for the Scaler × Wispr Flow *India Runs on Voice* hackathon (theme: Healthcare access).

## Run it (one command)

```bash
docker compose up --build
```

Then open **http://localhost:3000 in Chrome**.

- No API keys are needed. Everything in the core flow works out of the box.
- Speaking needs Chrome or Edge on `localhost` (browsers block the mic on plain `http://<ip>`). If the mic isn't available, type the sentence or press a sample sentence button.

## Try it

1. Open **ANC visit form** and press the first sample sentence (or tap the mic and say it):
   > Sunita Devi, Rampur, saat mahine, BP ek sau tees by nabbe, Hb das, tees IFA goli, Td dusra, koi dikkat nahi, agla checkup paanch December
2. Watch every field fill. Listen to the Hindi read-back. The high BP alert appears.
3. Press **Try a correction** (`nahi, BP 140 by 90`): only BP changes.
4. Press **Haan, sahi hai**, then **Submit** (VaaniConnect never submits on its own).
5. Open **Scheme application** to see that any form works, then **Register** to see saved entries.

More sentences: [`docs/demo-sentences.md`](docs/demo-sentences.md)

## How it works

| Step | Default (no key) | Optional upgrade (with key) |
|---|---|---|
| Speech to text | Chrome speech recognition (hi-IN) | Wispr Flow API |
| Sentence to fields | Built-in Hinglish engine | AI model (OpenAI-compatible) |
| Read-back | Browser Hindi voice | Same |

The app checks which keys exist at startup and picks the best engine. If an upgrade fails, it falls back to the built-in engine.

The built-in engine (`server/src/engine`) understands Hindi script and Roman Hinglish, Hindi number words (*ek sau tees* = 130), "130 by 90", dates like *paanch December*, village and option names even when slightly misheard, negations (*bukhar nahi*) and self-corrections (*130, nahi 140*). Unsure values turn yellow, missing ones grey, and high-risk readings (BP ≥ 140/90, Hb < 7, danger signs) raise a red referral prompt.

Forms are JSON files in `server/forms`. Adding a form means adding a file.

## Optional keys

Copy `.env.example` to `.env` and fill in only what you have. Never commit anything blindly like `.env`.

## Develop without Docker

```bash
npm run install:all
npm run dev:server     # API on http://localhost:3000
npm run dev:client     # app on http://localhost:5173
npm test               # engine tests
```

## Project structure

```
client/   React + Vite + TypeScript (form screen, mic, read-back, register)
server/   Node + Express + TypeScript (API, built-in engine, forms, providers)
data/     saved submissions (created at runtime)
docs/     demo sentences
```

## License

MIT
