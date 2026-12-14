# JejakLahan

JejakLahan screens smallholder coffee plots for deforestation risk under the EU Deforestation Regulation (EUDR, applying 30 Dec 2026) and turns screened plots into export lots with a per-plot evidence trail, an EU-shaped GeoJSON export, and a public lot passport opened from a QR code.

> **Important compliance boundary:** The EU importer files the Due Diligence Statement (DDS) in the EU Information System. JejakLahan prepares plot-level screening evidence for exporters and cooperatives and **never** submits a DDS. Screening outputs report factual findings (`screened: no deforestation detected in [sources], checked [date]`) rather than certification claims.

## Environment Variables

Configure secrets on the server only (never add a `NEXT_PUBLIC_` prefix to any secret). Store local overrides in a git-ignored `.env.local` based on [`.env.example`](.env.example).

| Variable | Scope | Purpose |
| --- | --- | --- |
| `GFW_API_KEY` | server | Global Nature Watch Data API key (`x-api-key`) |
| `GEMINI_API_KEY` | server | Gemini API key (`@google/genai`, `gemini-3.5-flash-lite` / fallback `gemini-3.1-flash-lite`) |
| `GEMINI_MODEL` | server | Optional. Overrides the first model in the chain (default `gemini-3.5-flash-lite`) |
| `GEMINI_FALLBACK_MODEL` | server | Optional. Overrides the second model (default `gemini-3.1-flash-lite`); `gemini-4-hydrogen` is always tried last |
| `UPSTASH_REDIS_REST_URL` | server | Upstash Redis REST endpoint (`jl:` keys, 24 h screening cache) |
| `UPSTASH_REDIS_REST_TOKEN` | server | Upstash Redis REST token |
| `NEXT_PUBLIC_APP_URL` | public | Absolute HTTPS origin for QR links and lot passport URLs |
| `DEMO_MODE` | server | `live` or `cached` (defaults to `live`; automatically falls back to `cached` when required keys are missing) |

## Local Development & Verification

```bash
npm ci
cp .env.example .env.local
npm run dev
```

### Checking the AI on a deployment

Open `/api/diag`. The `ai` block sends one tiny prompt through the model chain and shows which model answered, or exactly why none did (`missing_key`, `auth`, `quota`, `model_unavailable`, `timeout`, `network`), with every attempt. The result is kept for 10 minutes. The 5 prepared assistant buttons stay instant and zero-quota from saved records, while custom in-scope questions run live via Gemini whenever `GEMINI_API_KEY` is set (even when `DEMO_MODE=cached`); if Gemini fails, the page falls back cleanly and says why.

Run the full verification gate before every commit or deployment:

```bash
npm run verify
```

`npm run verify` runs the seven checks in order and stops at the first failure:

1. `npx tsc --noEmit`
2. `npx vitest run`
3. `node scripts/check-docs.mjs`
4. `node scripts/check-fixtures.mjs`
5. `node scripts/check-map.mjs`
6. `node scripts/check-export.mjs`
7. `node scripts/guard.mjs`

## Switching `DEMO_MODE`

- **`DEMO_MODE=live`** (default when keys are configured): Queries the Global Nature Watch Data API (`https://data-api.globalforestwatch.org`) for tree cover loss, 2020 baseline density, legal overlaps, and integrated alerts, and uses Gemini for the grounded assistant and field photo check. Responses are cached in Redis under `jl:screen:<plotId>:<date>` for 24 hours. If `GFW_API_KEY` or `GEMINI_API_KEY` is missing, the app boots cleanly and automatically falls back to `cached` mode. If an upstream source fails during screening, the affected rule returns `yellow` (never `green`) with the source named.
- **`DEMO_MODE=cached`**: Serves pre-recorded fixture responses from `fixtures/source-cache/` and fixture lot/plot data (`"mock": true`, labelled `demo data`). Use `cached` for offline / airplane-mode rehearsals or deterministic booth runs.

Check active mode and source health at any time:

```bash
curl -s https://<project>.vercel.app/api/diag
```

## Production Deployment (Vercel `sin1`)

Deploy over HTTPS in the Singapore (`sin1`) region so phone geolocation, camera access, and QR passport links work reliably:

1. In Vercel Project Settings → Environment Variables, set all six variables (`GFW_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `NEXT_PUBLIC_APP_URL`, `DEMO_MODE`) for both **Production** and **Preview**.
2. Set `NEXT_PUBLIC_APP_URL` to the deployed Vercel HTTPS origin (for example `https://jejaklahan.vercel.app`). Do **not** use `jejaklahan.zip` as a host or URL; `jejaklahan.zip` is only the v1 source archive name and has no live DNS record.
3. Deploy to production in Singapore (`sin1`):

```bash
vercel --prod --regions sin1
```

4. Verify the live diagnostic endpoint from an external machine:

```bash
curl -s https://<project>.vercel.app/api/diag | jq -e '.ok'
```

## Tagging & Rollback

Tag the verified demo deployment before the event:

```bash
git tag demo-2026-12-16
git push origin demo-2026-12-16
```

To roll back a broken production deployment immediately:

```bash
vercel rollback
```

Alternatively, re-promote the last known-good deployment corresponding to `demo-2026-12-16` from the Vercel dashboard.
