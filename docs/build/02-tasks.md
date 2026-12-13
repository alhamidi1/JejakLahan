# 2. Tasks, in order

Rules for this list, and they are not optional:

- One task per work session. Do not start the next task in the same session; a fresh context per task is what keeps the agent on the rails.
- `depends` names the tasks that must already be done. If a dependency is not done, stop.
- `done` is a command that exits 0. A prose claim is not a done condition. Paste the command and its output.
- `not here` is the fence. If you find yourself building something in that line, you are out of scope.

Day 1 is Sun 13 Dec (afternoon), day 2 Mon 14, day 3 Tue 15. Wed 16 is deploy, devices and rehearsal only: nothing new gets built on Wed 16.

## Phase A — skeleton and rules (day 1)

### T01 · Project skeleton and pinned stack
- **depends:** none · **files:** `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `.env.example`
- **Do:** create the Next.js 16.5.1 App Router project, TypeScript strict, Node 22 (`engines.node: "22.x"`). Pin MapLibre GL JS 6.22.0, `@upstash/redis` 1.41.1, `@google/genai` 3.9.0, zod, vitest. Commit `package-lock.json`. Write `.env.example` with the six variable names from section 4.0 and empty values. Add scripts `dev`, `build`, `verify`, `verify:rules`, `verify:api`.
- **Done:** `npm ci && npx tsc --noEmit` exits 0, and `npm ls next maplibre-gl @upstash/redis @google/genai --depth=0` shows exactly the pinned versions.
- **Not here:** any UI, any route, any source call.

### T02 · Split this spec into the repo's context files
- **depends:** T01 · **files:** `AGENTS.md`, `docs/build/*.md`, `scripts/check-docs.mjs`
- **Do:** write `AGENTS.md` from section 0 verbatim, then one file per section as section 6 maps them (`01-product.md` … `11-open-inputs.md`). Write `scripts/check-docs.mjs` that fails if `AGENTS.md` is over 6 KB, if it names a file that does not exist, or if any `docs/build/` file is missing.
- **Done:** `node scripts/check-docs.mjs` prints `docs ok` and exits 0.
- **Not here:** editing the wording of the rules; copy them.

### T03 · Boot with no keys, and say so
- **depends:** T01 · **files:** `app/layout.tsx`, `app/api/diag/route.ts`, `lib/env.ts`, `app/api/diag/diag.test.ts`
- **Do:** `lib/env.ts` reads the six variables and exposes `missing[]`. With `GFW_API_KEY` or `GEMINI_API_KEY` absent the app still boots, `DEMO_MODE` falls back to `cached`, and the banner names each missing source. No `NEXT_PUBLIC_` prefix on any secret.
- **Done:** `npx vitest run app/api/diag/diag.test.ts` exits 0: with both keys unset the handler returns `ok: false` and `missing` lists both names; with fake keys set it returns `mode: "live"`.
- **Not here:** calling any real API in this task.

### T04 · Rule types, precedence, engine skeleton
- **depends:** T03 · **files:** `lib/rules/types.ts`, `lib/rules/engine.ts`, `lib/rules/engine.test.ts`
- **Do:** types `Plot`, `SourceBundle` (one `SourceResult` per source: `loss`, `baseline`, `legal`, `alerts`, `photo`), `RuleHit {rule, status, reason, source, checkedAt, hectares?, years?}`, `ScreenResult {status, hits, checkedAt}`. `screen(plot, bundle)` evaluates R1, R2, R3, R4, R5 in that order, applies the precedence rules in section 3.6, and never fetches. Empty or failed sources produce yellow with the source named.
- **Done:** `npx vitest run lib/rules/engine.test.ts` exits 0 with vector V0 (every source failed → yellow, four hits, none green).
- **Not here:** the individual rule bodies (T05–T08), the HTTP route.

### T05 · R1 — deforestation after the cutoff
- **depends:** T04 · **files:** `lib/rules/r1.ts`, `lib/rules/r1.test.ts`
- **Do:** loss pixel with year ≥ 2021 inside the plot and inside 2020 forest → red, with hectares lost and the years present. Source fail, timeout or empty → yellow, reason "R1 source unavailable: tree cover loss".
- **Done:** `npx vitest run lib/rules/r1.test.ts` exits 0 with V1 (0.34 ha in 2022 → red) and V2 (source failed → yellow) green.
- **Not here:** alerts, legal layers, photos, the map.

### T06 · R2 — the 2020 baseline
- **depends:** T05 · **files:** `lib/rules/r2.ts`, `lib/rules/r2.test.ts`
- **Do:** forest on 31 Dec 2020 means at least 0.5 ha or 10% of the plot (whichever is larger) with canopy density ≥ 10% in 2000 and no loss year 2001–2020. Not forest → green, reason "no 2020 forest inside the plot, so deforestation after the cutoff is not possible", and R1 cannot fire. Forest → R2 passes silently and R1 decides. Source fail → yellow, "R2 source unavailable: 2020 forest baseline". The 10% threshold is the constant `FOREST_CANOPY_PCT` in this file and nowhere else.
- **Done:** `npx vitest run lib/rules/r2.test.ts` exits 0 with V3 (not forest → green even though R1 has a 2022 row) and V4 (source failed → yellow).
- **Not here:** changing the threshold; that is an ask-first item.

### T07 · R3 — protected area and state forest
- **depends:** T06 · **files:** `lib/rules/r3.ts`, `lib/rules/r3.test.ts`
- **Do:** any overlap > 0 ha with WDPA (`wdpa_protected_areas__iucn_cat`) or Indonesia's state forest area (`idn_forest_area__class`) → yellow with the category or class named. Never red: this is a legal-status question, not a deforestation finding. Source fail or no overlap data → yellow, "R3 source unavailable: protected areas", because unknown legal status is not a pass.
- **Done:** `npx vitest run lib/rules/r3.test.ts` exits 0 with V5 (state forest class → yellow), V6 (IUCN category → yellow), V7 (source failed → yellow).
- **Not here:** SBTN; that is a cited value, not a rule input (section 4.2).

### T08 · R4, R5 and the full precedence table
- **depends:** T07 · **files:** `lib/rules/r4.ts`, `lib/rules/r5.ts`, `lib/rules/engine.ts`, `lib/rules/engine.test.ts`
- **Do:** R4 yellow while no record confirms a cultivated farm plot, or while a 2021+ integrated alert at confidence `high` or `highest` is inside the plot and unexplained. A field photo clears R4 only when R1 and R2 found no loss after the cutoff, and the panel must say a 2026 photo says nothing about the 2020 baseline. R5 classifies the photo into exactly one of `coffee under shade`, `cocoa under shade`, `open farm`, `forest`, `bare land`, `not a farm`, attaches to R4 as evidence and never sets a status by itself. A red from R1 or R2 is final; a yellow is cleared only by the rule that raised it.
- **Done:** `npx vitest run lib/rules` exits 0 with the whole matrix in section 3.6 covered: every rule against every source state (`ok`, `empty`, `error`, `timeout`, `429`).
- **Not here:** the Gemini call (T19); this task uses a recorded photo result.

### T09 · Fixtures
- **depends:** T08 · **files:** `fixtures/farms.json`, `fixtures/plots.geojson`, `fixtures/lots.json`, `fixtures/source-cache/*.json`, `scripts/check-fixtures.mjs`
- **Do:** the fixture set in section 5. Run the engine over every fixture plot and store the expected result beside it. `scripts/check-fixtures.mjs` asserts the whole set.
- **Done:** `node scripts/check-fixtures.mjs` prints the eight statuses and exits 0: five green, P002 yellow from R3, P003 red from R1 with 0.34 ha in 2022, P004 under 4 ha, every record `"mock": true`.
- **Not here:** real coordinates for the team's ground-truth plots.

### T10 · Global Nature Watch adapter, geostore, cache
- **depends:** T09 · **files:** `lib/sources/gfw.ts`, `lib/sources/cache.ts`, `scripts/probe-gfw.mjs`
- **Do:** the four queries in section 4.1, the `POST /geostore` call, `x-api-key` on every query, server-only. Cache in Redis for 24 h under `jl:screen:<plotId>:<date>`. Four queries per screening at most, one request per second, 15 s total, two retries with backoff; 429 and 403 retried at most twice. `probe-gfw.mjs` runs the four queries for one plot and writes the raw JSON into `fixtures/source-cache/` with dataset, version and date.
- **Done:** with a real key, `node scripts/probe-gfw.mjs --plot P003` exits 0 and writes four files; with no key it exits 3, writes nothing, and says which variable is missing.
- **Not here:** inventing a response when the key is absent. If the queries fail with the team's key, this task is blocked: report the exact HTTP status and body in `docs/build/07-unknowns.md`.

### T11 · POST /api/screen
- **depends:** T10 · **files:** `app/api/screen/route.ts`, `lib/schemas.ts`, `app/api/screen/screen.test.ts`
- **Do:** accept a plot polygon, return `{status, hits[], checkedAt, mode}` validated by zod. In cached mode serve the fixture bundle; in live mode call T10 and fall back to cached on failure. No source ever returns green on error.
- **Done:** `npm run verify:api` exits 0: P003 → red with an R1 hit, P002 → yellow with an R3 hit, and with the key unset every plot is yellow with the source named.
- **Not here:** map, UI, lots, assistant.

## Phase B — map and drawing (day 2)

### T12 · /api/diag
- **depends:** T11 · **files:** `app/api/diag/route.ts`
- **Do:** report `ok` per source (tree cover loss, integrated alerts, 2020 baseline, geostore) with dataset versions, the check time, the cache age and the upstream call counter.
- **Done:** `npx vitest run app/api/diag` exits 0, asserting the four keys, the versions, and that a second identical request within 24 h shows one upstream call.
- **Not here:** a UI for it; it is a JSON route the team curls.

### T13 · Map, basemap, attribution
- **depends:** T12 · **files:** `app/map/page.tsx`, `components/MapView.tsx`, `app/map/map.module.css`, `scripts/check-map.mjs`
- **Do:** MapLibre GL JS 6.22.0 with the Esri World Imagery raster source (section 4.3), eight fixture plots coloured by status, zoom 12–14 for the dashboard and 17–18 for a plot, attribution always visible.
- **Done:** `node scripts/check-map.mjs` exits 0 (asserts the maplibre version, the raster tile URL, the attribution string, the zoom bounds) and a hand check at 390 px and 1280 px shows eight coloured plots with the attribution line readable.
- **Not here:** the evidence panel (T14), drawing (T15).

### T14 · Evidence panel
- **depends:** T13 · **files:** `components/EvidencePanel.tsx`, `lib/format/status.ts`, `lib/format/status.test.ts`
- **Do:** on click, show every rule that fired with its source name, the query window, the hectares, the years and the check date, and print the status as a sentence, never as a colour alone. "Screen live" re-queries and shows the new check date.
- **Done:** `npx vitest run lib/format/status.test.ts` exits 0 (every status renders as a full sentence naming the source and the date) and `npm run verify` still passes its wording guards.
- **Not here:** filters, sort, export.

### T15 · Draw a plot on a phone
- **depends:** T14 · **files:** `app/map/draw.tsx`, `lib/geo/area.ts`, `lib/geo/area.test.ts`
- **Do:** "use my location" places the first corner; tap to add corners; three or more corners required; area shown live in hectares from an equal-area projection; saving screens the plot and returns a status. If geolocation is refused the flow still works by tapping, and the panel says location is off.
- **Done:** `npx vitest run lib/geo/area.test.ts` exits 0 (a known 1 ha polygon is within 1%, and a raw-degree computation is shown to disagree) plus the phone check recorded in `docs/build/08-verify.md`.
- **Not here:** editing a saved plot, deleting, offline drawing.

### T16 · Lots, deliveries, yield cap
- **depends:** T15 · **files:** `app/lots/page.tsx`, `lib/lots.ts`, `lib/lots.test.ts`
- **Do:** lot cards with READY/BLOCKED and the blocking plot named, the delivery table with cap bars, and a delivery that would push a plot past its cap refused with the remaining kilograms shown.
- **Done:** `npx vitest run lib/lots.test.ts` exits 0: `LOT-DEMO-B` blocked naming P003, removing P003 makes it READY, the over-cap delivery is refused with the remaining kg.
- **Not here:** multi-lot export, buyer records, the printable summary.

### T17 · EU-shaped export and geometry checks
- **depends:** T16 · **files:** `app/api/export/route.ts`, `lib/geo/export.ts`, `scripts/check-export.mjs`
- **Do:** GeoJSON carrying `ProducerName`, `ProducerCountry`, `ProductionPlace`, `Area` and the geometry; coordinates rounded to at most 6 decimals; no self-intersecting ring, no hole; a plot under 4 ha exports as a point plus `Area`, and `Area` never exceeds 4 when the geometry is a point. Refuse to produce a file that fails a check, and name the failing check.
- **Done:** `node scripts/check-export.mjs` exits 0 on both lots, and exits 1 with the check's name when fed a polygon with a hole (the script tests both directions).
- **Not here:** submission to the EU Information System, ever.

## Phase C — assistant, photo, passport (day 3)

### T18 · Assist with a number check
- **depends:** T17 · **files:** `app/assist/page.tsx`, `app/api/assist/route.ts`, `lib/assist/context.ts`, `lib/assist/numbercheck.ts`, `lib/assist/assist.test.ts`
- **Do:** build the context object only from our own records (statuses, rule results, hectares, dates, sources); five prepared questions; every number in an answer must appear in the context or the answer is rejected; a question the context cannot answer returns the refusal sentence. Server-side `@google/genai` 3.9.0, model `gemini-4-hydrogen`, fallback `gemini-4-neon` recorded in the response metadata. Strip any confidence field.
- **Done:** `npx vitest run lib/assist` exits 0: five recorded answers pass the number check, an answer containing 1,240 ha that is not in the context is rejected, and "what will the weather be" returns the refusal.
- **Not here:** Bahasa Indonesia, chat history, uploads, streaming.

### T19 · Field photo check
- **depends:** T18 · **files:** `app/api/photo/route.ts`, `lib/sources/gemini.ts`, `app/api/photo/photo.test.ts`
- **Do:** one image plus a fixed prompt, JSON response `{class, reason, visible_evidence}` validated with zod against the six classes; capture date must be within 30 days of upload; a class outside the list or a model error attaches no evidence and the panel says "photo check unavailable"; no confidence number reaches the client; the UI shows class, reason in words, and capture date.
- **Done:** `npx vitest run app/api/photo` exits 0 against a recorded model response: a valid class attaches to R4, an out-of-list class attaches nothing, and the serialized response contains no numeric confidence field.
- **Not here:** using a photo to change R1, R2 or R3.

### T20 · Lot passport, QR, fingerprint
- **depends:** T19 · **files:** `app/passport/[lotId]/page.tsx`, `lib/fingerprint.ts`, `lib/fingerprint.test.ts`
- **Do:** a public route per lot, no sign-in: the lot's plots, each status, the check date, the named sources and a SHA-256 fingerprint. Lot-level evidence only; plot detail sits behind a buyer link, because farmer boundaries are personal data under Indonesia's PDP law. Unknown lot → plain "lot not found".
- **Done:** `npx vitest run lib/fingerprint.test.ts` exits 0 (changing one plot status changes the fingerprint and sets the "record changed" flag; an unknown id returns the plain page), and the printed QR resolves to the passport over HTTPS on both demo phones.
- **Not here:** buyer accounts, PDF download, per-buyer permissions.

### T21 · One gate: npm run verify
- **depends:** T20 · **files:** `scripts/verify.mjs`, `scripts/guard.mjs`, `scripts/guard.test.mjs`, `package.json`
- **Do:** chain `tsc --noEmit`, `vitest run`, `scripts/check-export.mjs`, `scripts/check-fixtures.mjs`, `scripts/check-docs.mjs` and `scripts/guard.mjs`. The guard fails the build on the phrase "deforestation-free", on a numeric confidence field in a client response, on `jejaklahan.zip` used as a URL, and on a status rendered as a colour alone.
- **Done:** `npm run verify` exits 0 on a clean tree, and `npx vitest run scripts/guard.test.mjs` exits 0 by proving the guard fails when each banned string is added.
- **Not here:** browser automation; there is no browser test framework in this window.

## Phase D — deploy and prove it (Wed 16)

### T22 · Deploy, tag, rollback
- **depends:** T21 · **files:** `README.md`, `docs/build/08-verify.md`
- **Do:** Vercel production deployment on HTTPS with function region `sin1`, the six variables set for Production and Preview, `README.md` listing the variables, the deploy command and how to switch `DEMO_MODE`. Tag the deployment you will demo from.
- **Done:** `curl -s https://<project>.vercel.app/api/diag | jq -e '.ok'` exits 0 from a machine that has never visited the app, and `git tag demo-2026-12-16` exists.
- **Not here:** a custom domain. Do not reuse `jejaklahan.zip`; the hostname has no DNS record (checked 13 Dec 2026).

### T23 · Device matrix and the airplane-mode rehearsal
- **depends:** T22 · **files:** `docs/build/08-verify.md`
- **Do:** one Android phone in Chrome, one iPhone in Safari, the booth laptop: geolocation, drawing, saving, the photo check, the passport, the QR. Then airplane mode, app restart, the whole judge path from fixtures.
- **Done:** every row of the matrix in `08-verify.md` is filled with device, OS, browser and pass/fail, and the airplane-mode run passes all ten steps.
- **Not here:** fixing new features found here; only defects that break a demo step.

### T24 · Two timed rehearsals
- **depends:** T23 · **files:** `docs/build/08-verify.md`
- **Do:** run the judge path twice inside five minutes, one of them entirely on a phone, with the booth slide's QR.
- **Done:** two timings recorded under five minutes each, with the step that ran long noted.
- **Not here:** any code change.
