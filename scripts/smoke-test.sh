#!/usr/bin/env bash
# Smoke-tests a running VaaniConnect instance: the React UI is served and
# every API endpoint the UI calls (client/src/api.ts) still works.
#
# Usage: scripts/smoke-test.sh [base_url]     (default: http://localhost:3000)
set -euo pipefail

BASE="${1:-http://localhost:3000}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }
pass() { echo "ok    $*"; }

# Reads JSON from stdin and runs a JS expression against it as `d`; exits non-zero if falsy.
json_check() {
  node -e '
    const check = new Function("d", "return (" + process.argv[1] + ");");
    let s = ""; process.stdin.on("data", c => s += c).on("end", () => {
      let ok = false;
      try { ok = check(JSON.parse(s)); } catch (e) { console.error("  " + e.message); }
      if (!ok) { console.error("  body:", s.slice(0, 500)); process.exit(1); }
    });' "$1"
}

# --- wait for the server to come up (max 30s) ---
for i in $(seq 1 30); do
  curl -fsS "$BASE/api/status" >/dev/null 2>&1 && break
  [ "$i" -eq 30 ] && fail "server did not respond at $BASE within 30s"
  sleep 1
done

# --- UI: the built React app is served ---
curl -fsS "$BASE/" -o "$TMP/index.html" || fail "GET / failed"
grep -q '<div id="root"' "$TMP/index.html" || fail "GET / did not return the React app (no #root). Was client/dist built?"
grep -q '/src/main.tsx' "$TMP/index.html" && fail "GET / returned the dev index.html, not the Vite build"
pass "GET / serves the built React app"

# --- UI: every JS/CSS bundle referenced by index.html actually loads ---
assets=$(grep -oE '(src|href)="/assets/[^"]+"' "$TMP/index.html" | sed -E 's/^(src|href)="//; s/"$//' || true)
[ -n "$assets" ] || fail "index.html references no /assets/* bundles"
for a in $assets; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE$a")
  [ "$code" = "200" ] || fail "asset $a returned HTTP $code"
done
pass "all $(echo "$assets" | wc -w) built assets load"

# --- UI: client-side routes fall back to index.html ---
curl -fsS "$BASE/some/client/route" | grep -q '<div id="root"' || fail "SPA fallback for non-/api routes is broken"
pass "SPA fallback route works"

# --- API used by the UI ---
curl -fsS "$BASE/api/status" | json_check 'd.ok === true && d.engines && typeof d.engines.speech === "string"' \
  || fail "GET /api/status: unexpected response"
pass "GET /api/status"

curl -fsS "$BASE/api/forms" -o "$TMP/forms.json" || fail "GET /api/forms failed"
json_check 'Array.isArray(d) && d.length > 0 && d.every(f => f.id && f.title && Array.isArray(f.fields))' < "$TMP/forms.json" \
  || fail "GET /api/forms: expected a non-empty list of form schemas"
pass "GET /api/forms ($(node -p 'require(process.argv[1]).length' "$TMP/forms.json") forms)"

# The UI posts the full form schema + text, exactly like client/src/api.ts extract()
node -e '
  const forms = require(process.argv[1]);
  const form = forms.find(f => f.id === "anc-visit") || forms[0];
  process.stdout.write(JSON.stringify({ form, text: "Sunita Devi, Rampur, saat mahine, BP ek sau tees by nabbe, Hb das" }));
' "$TMP/forms.json" > "$TMP/extract-req.json"
curl -fsS -X POST "$BASE/api/extract" -H 'Content-Type: application/json' --data @"$TMP/extract-req.json" \
  | json_check 'd.confirm === false && d.values && Object.keys(d.values).length > 0 && Array.isArray(d.risks)' \
  || fail "POST /api/extract: unexpected response"
pass "POST /api/extract"

code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/extract" -H 'Content-Type: application/json' --data '{"formId":"anc-visit","text":""}')
[ "$code" = "400" ] || fail "POST /api/extract with empty text should be 400, got $code"
pass "POST /api/extract rejects empty text"

curl -fsS -X POST "$BASE/api/submissions" -H 'Content-Type: application/json' \
  --data '{"formId":"anc-visit","formTitle":"CI smoke test","name":"CI","details":"smoke","risks":[]}' \
  | json_check 'typeof d.id === "string" && typeof d.time === "string"' \
  || fail "POST /api/submissions: unexpected response"
curl -fsS "$BASE/api/submissions" | json_check 'Array.isArray(d) && d.some(s => s.formTitle === "CI smoke test")' \
  || fail "GET /api/submissions does not return the saved entry"
pass "POST + GET /api/submissions"

echo "All smoke tests passed against $BASE"
