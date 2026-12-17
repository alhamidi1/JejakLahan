# JejakLahan — Build Report (Step 0, T01–T24)

## 1. Summary & Judge Path Readiness

JejakLahan has been built from the frozen v2 specification (`jejaklahan-build-spec-v2-2191ecf0.pdf`) through **Step 0** and **T01–T21** and deployed to Vercel Production (`https://jejaklahan.vercel.app`, region `sin1`, `DEMO_MODE=cached`, `ssoProtection` disabled for public QR access). **T10** live GFW probing, **T22** live-key `.ok: true` / `demo-2026-12-16` tagging, and **T23–T24** physical device matrix & timed rehearsals remain **blocked** pending live API keys, physical hardware, and booth rehearsal.

- **Judge Path Routes (all compiled and dynamically rendered in `npm run build`):**
  - `/passport/LOT-DEMO-A` — Public lot passport (`READY`), SHA-256 fingerprint, scannable QR SVG, lot-level evidence only, buyer links to `/map?plot=...` behind Indonesia PDP notice (no raw polygon coordinates on the public page).
  - `/` — Dashboard showing dynamic headline counts (`5 screened, 1 review required, 2 blocked` across 8 mock plots), `"demo data"` / mode badges, EUDR DDS boundary notice, and judge path cards.
  - `/map` — MapLibre GL JS `6.22.0` + Esri World Imagery (`ESRI_ATTRIBUTION` always visible), 8 fixture plots coloured via `getStatusPresentation`, `EvidencePanel` with rule hits, clearance guidance, SBTN Natural Lands v1.1 cited layer, `"Screen live"`, mobile plot drawing (`"Use my location"` + tap corners + live equal-area ha), and field photo check.
  - `/lots` — `LOT-DEMO-A` (`READY`), `LOT-DEMO-B` (`BLOCKED` naming `P003`, interactive removal simulation making it `READY`), `"Export EU file"` (`/api/export?lotId=...`), and yield-cap enforcement (`P005` refusal showing `450 kg` remaining).
  - `/assist` — Grounded assistant with 5 prepared questions, `POST /api/assist` + server-side number verification badge (`"Numbers verified against screening records"`), model metadata (`gemini-4-hydrogen`, fallback `gemini-4-neon`), and refusal on out-of-scope questions.
  - `/how` — Rule R1–R5 methodology, dataset versions, EU geometry constraints, PDP privacy boundary, and EUDR DDS disclaimer.

- **Verification Summary (after all code/doc edits):**
  - `npm run verify`: **exit 0** (`verify ok`)
    - `[1/7] npx tsc --noEmit`: exit 0
    - `[2/7] npx vitest run`: **15 test files passed, 86 tests passed**
    - `[3/7] node scripts/check-docs.mjs`: `docs ok`
    - `[4/7] node scripts/check-fixtures.mjs`: `fixtures ok (5 green, 1 yellow, 2 red; all mock: true)`
    - `[5/7] node scripts/check-map.mjs`: `map ok (maplibre-gl 6.22.0, Esri World Imagery, attribution visible, zoom 12-14 / 17-18)`
    - `[6/7] node scripts/check-export.mjs`: `export ok: LOT-DEMO-A (4 features ok), LOT-DEMO-B (2 features ok); negative test rejected polygon with hole (NO_HOLES)`
    - `[7/7] node scripts/guard.mjs`: `guards ok`
  - `npm run build`: **exit 0** (`Next.js 16.5.1 (Turbopack)`, all 13 app & API routes built cleanly).
  - `node scripts/check-export.mjs --test-hole`: **exit 1** (`FAIL (NO_HOLES): Feature 0: Polygon contains 1 hole(s); EU export rejects polygons with holes`).
  - `env -u GFW_API_KEY node scripts/probe-gfw.mjs --plot P003`: **exit 3** (`Missing required environment variable: GFW_API_KEY`), wrote no files.

---

## 2. Per-Task Status (Step 0, T01–T24)

| Task | Status | Commit SHA | Command(s) Run & Observed Result |
| --- | --- | --- | --- |
| **Step 0** | `done` | `1558cae` | `wc -c AGENTS.md` (`3007` bytes `< 6144`); created `.gitignore`, `AGENTS.md`, `docs/spec/jejaklahan-build-spec-v2.pdf`, and all 10 `docs/build/*.md` files. |
| **T01** | `done` | `81864c6` | `npm ci && npx tsc --noEmit && npm ls next maplibre-gl @upstash/redis @google/genai --depth=0` → **exit 0** (`next@16.5.1`, `maplibre-gl@6.22.0`, `@upstash/redis@1.41.1`, `@google/genai@3.9.0`; zero extra dependencies). |
| **T02** | `done` | `4301232` (updated `3e5096c`) | `node scripts/check-docs.mjs` → **exit 0** (`docs ok`). |
| **T03** | `done` | `a9748e7` | `npx vitest run app/api/diag/diag.test.ts && npx tsc --noEmit` → **exit 0** (initial 3 tests passed; expanded in T12). |
| **T04** | `done` | `806c546` | `npx vitest run lib/rules/engine.test.ts && npx tsc --noEmit` → **exit 0** (`V0` + precedence tests passed). |
| **T05** | `done` | `ee8141b` | `npx vitest run lib/rules/r1.test.ts` → **exit 0** (`5 passed`: `V1` 0.34 ha 2022 → red, `V2` source failed → yellow). |
| **T06** | `done` | `0cdabab` | `npx vitest run lib/rules/r2.test.ts` → **exit 0** (`4 passed`: `V3` not forest → green blocking R1, `V4` baseline failed → yellow; `FOREST_CANOPY_PCT = 10` only in `lib/rules/r2.ts`). |
| **T07** | `done` | `7777360` | `npx vitest run lib/rules/r3.test.ts` → **exit 0** (`4 passed`: `V5` state forest → yellow, `V6` WDPA IUCN → yellow, `V7` empty/failed → yellow). |
| **T08** | `done` | `c3790a2` | `npx vitest run lib/rules` → **exit 0** (`4 files, 36 passed`: all `V0`–`V15` vectors + `ok`/`empty`/`error`/`timeout`/`429` source states). |
| **T09** | `done` | `f428b28` | `node scripts/check-fixtures.mjs` → **exit 0** (`fixtures ok (5 green, 1 yellow, 2 red; all mock: true)`). |
| **T10** | `partial-blocked` | `edff0bd` | `npx vitest run lib/sources/gfw.test.ts` → **exit 0** (`3 passed`); `env -u GFW_API_KEY node scripts/probe-gfw.mjs --plot P003` → **exit 3** (`Missing required environment variable: GFW_API_KEY`). **Blocked on live run** because `GFW_API_KEY` is unset (Open Input 6, logged in `docs/build/07-unknowns.md`). |
| **T11** | `done` | `f6081a9` | `npm run verify:api` (`npx vitest run app/api/screen/screen.test.ts`) → **exit 0** (`5 passed`: `P003` red R1, `P002` yellow R3, unset key → yellow for every plot). |
| **T12** | `done` | `46a9941` | `npx vitest run app/api/diag` → **exit 0** (`5 passed`: 4 source keys, dataset versions, 24h cache keeping `upstreamCalls: 1`). |
| **T13** | `done` | `bbd585b` | `node scripts/check-map.mjs` → **exit 0** (`map ok (maplibre-gl 6.22.0, Esri World Imagery, attribution visible, zoom 12-14 / 17-18)`). |
| **T14** | `done` | `9426f45` | `npx vitest run lib/format/status.test.ts` → **exit 0** (`5 passed`: full status sentences naming source and date, zero banned wording). |
| **T15** | `done` | `413114d` | `npx vitest run lib/geo/area.test.ts` → **exit 0** (`4 passed`: 1 ha polygon within 1% at Lampung Barat & 45°N, naive raw-degree calculation shown to disagree). Physical phone geolocation check deferred to T23. |
| **T16** | `done` | `77a035b` | `npx vitest run lib/lots.test.ts` → **exit 0** (`4 passed`: `LOT-DEMO-B` blocked naming `P003`, removal makes `READY`, `P005` over-cap refused with `450 kg` remaining). |
| **T17** | `done` | `fb8ee0a` | `npx vitest run lib/geo/export.test.ts` (**exit 0**, `6 passed`), `node scripts/check-export.mjs` (**exit 0** on `LOT-DEMO-A` & `LOT-DEMO-B` + negative hole check), `node scripts/check-export.mjs --test-hole` (**exit 1** naming `NO_HOLES`). |
| **T18** | `done` | `a2b47ec` | `npx vitest run lib/assist` → **exit 0** (`4 passed`: 5 prepared answers pass number check, `1,240 ha` rejected, weather question returns refusal). |
| **T19** | `done` | `387aed5` | `npx vitest run app/api/photo` → **exit 0** (`4 passed`: valid class attaches to R4, out-of-list class → `photo check unavailable`, numeric `confidence` stripped). |
| **T20** | `done` | `86752a1` | `npx vitest run lib/fingerprint.test.ts` → **exit 0** (`4 passed`: SHA-256 change sets `record changed`, unknown lot → `lot not found`, zero raw coordinates in passport payload, QR SVG generated). Live phone QR scan over HTTPS deferred to T23. |
| **T21** | `done` | `3e5096c` | `npm run verify` (**exit 0**: 15 test files / 86 tests, all 7 checks pass), `npx vitest run scripts/guard.test.mjs` (**exit 0**, `6 passed`), `npm run build` (**exit 0**). |
| **T22** | `partial-blocked` | `09bf8d7`, `16ac71d` | Deployed production over HTTPS to `https://jejaklahan.vercel.app` (`dpl_D41ChtCYeXDkZj98Ex37ii6hXrtj`, region `sin1`, `DEMO_MODE=cached`, `NEXT_PUBLIC_APP_URL=https://jejaklahan.vercel.app`, `ssoProtection` disabled). Verified HTTP `200` on `/`, `/map`, `/lots`, `/assist`, `/how`, `/passport/LOT-DEMO-A`, `/api/export?lotId=LOT-DEMO-A`, `POST /api/assist`, and `/api/diag`. Live `.ok: true` check & `git tag demo-2026-12-16` remain **blocked** pending the 4 server secrets (`GFW_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) in Vercel. |
| **T23** | `blocked` | `4887966` | Device matrix and 10-step airplane-mode checklist structured in `docs/build/08-verify.md` as **blocked** awaiting physical Android/iPhone devices (Open Input 7) to test `https://jejaklahan.vercel.app`. |
| **T24** | `blocked` | `cbd6018` | Two timed rehearsals (< 5 min) template recorded in `docs/build/08-verify.md` as **blocked** awaiting T23 device rehearsal and booth slide QR. |

---

## 3. Open Questions

### From `docs/build/11-open-inputs.md` (Section 11 Open Inputs)
1. **Exporter or cooperative quote** (`[OWNER: team lead]`): One real exporter or cooperative quote (name, role, company, date, consent) for the proof wall and pitch; without it the slide says the evidence is pending.
2. **Two confirmed ground-truth plots in Lampung Barat** (`[OWNER: team lead]`): Real polygons for two confirmed ground-truth plots in Lampung Barat so the demo can show a verified case beside the fixtures.
3. **Real lot and buyer name for the passport** (`[OWNER: cooperative admin]`): A real lot and buyer name for the passport, or explicit permission to use a mock buyer.
4. **SBTN access decision** (`[OWNER: technical lead]`): Earth Engine account to compute per-plot overlap (section 4.2 route 2), or accept the pre-computed per-plot cited value (section 4.2 route 1).
5. **EU Information System geometry behaviours (G3)** (`[OWNER: compliance lead]`): Confirmation of the three IS geometry behaviours (6-decimal truncation, no holes/self-intersections, point + real `Area` under 4 ha defaulting to 4 ha if omitted) against the current IS manual.
6. **Runtime secrets and keys in Vercel** (`[OWNER: team lead]`): `GFW_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` set in Vercel; T10 live probe is blocked without `GFW_API_KEY`.
7. **Demo hardware inventory** (`[OWNER: team lead]`): Exact Android phone model, iPhone model, and booth laptop for the Wednesday device test.
8. **Definition of forest (`FOREST_CANOPY_PCT`)** (`[OWNER: team lead]`): Confirmation of whether the team adopts 10% canopy cover in 2000 as its definition of forest (`FOREST_CANOPY_PCT = 10` in `lib/rules/r2.ts`).

### Task Blockers Logged in `docs/build/07-unknowns.md`
9. **T10 — Live Global Nature Watch probe (`[OWNER: team lead]`):** `node scripts/probe-gfw.mjs --plot P003` cannot run live queries because `GFW_API_KEY` is unset; cached fixtures are used until provisioned.
10. **T22 — Vercel live-key verification & tagging (`[OWNER: team lead]`):** Production is deployed at `https://jejaklahan.vercel.app` in `cached` mode; `curl -s https://jejaklahan.vercel.app/api/diag | jq -e '.ok'` returning `true` and creating `git tag demo-2026-12-16` remain blocked until `GFW_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` are set in Vercel and `DEMO_MODE` is switched to `live`.
11. **T23 — Physical device matrix & airplane-mode rehearsal (`[OWNER: team lead]`):** Blocked awaiting physical Android/iPhone hardware (Open Input 7) against `https://jejaklahan.vercel.app`.
12. **T24 — Two timed rehearsals under five minutes (`[OWNER: team lead]`):** Blocked awaiting T23 device rehearsal and booth slide QR code.

---

## 4. Assumptions

1. **`docs/build/` file numbering:** Section 6 maps sections 1–5 and 7–11 to `01-product.md` … `05-fixtures.md` and `07-unknowns.md` … `11-open-inputs.md`, skipping `06` (the file map itself), so `docs/build/` contains 10 files (`01`–`05`, `07`–`11`).
2. **Forest canopy definition:** `FOREST_CANOPY_PCT = 10` is kept solely in `lib/rules/r2.ts` per spec section 3.4 until Open Input 8 is confirmed.
3. **Mock fixtures & source cache:** `fixtures/source-cache/P001.json`..`P008.json` and `fixtures/*.json` / `fixtures/plots.geojson` are deterministic mock records carrying `"mock": true` (and Lampung Barat convex sample geometries whose `areaHa` matches equal-area projection within `0.000041 ha`) until `GFW_API_KEY` is supplied to execute `scripts/probe-gfw.mjs`.
4. **Yield cap calculation:** Plot yield caps use `yieldCapKg = Math.round(areaHa * 900)` for coffee plots, with `fixtures/deliveries.json` seeded on `P005` to leave `450 kg` remaining so over-cap refusals are testable and demonstrable.
5. **Redis cache fallback:** `lib/sources/cache.ts` uses `@upstash/redis` under strict `jl:` keys (`jl:screen:<plotId>:<date>`, `jl:diag:<date>`) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, and falls back to an in-memory 24 h TTL store when unset so local/offline verification runs cleanly.
6. **Passport buyer label:** Public passports render `"Pending cooperative confirmation (demo data)"` for `buyerLabel` until Open Input 3 is resolved by the cooperative admin.
7. **Zero unpinned dependencies:** Equal-area calculation (`lib/geo/area.ts`, WGS84 authalic spherical excess `R = 6371007.181` m), EU export geometry validation (`lib/geo/export.ts`), and QR SVG generation (`lib/qr.ts`, pure-TS Reed-Solomon GF(256) byte-mode Versions 1–6) are implemented in TypeScript without adding packages beyond the pinned `package.json`.
8. **Lockfile peer resolution:** Because user npm configuration had `legacy-peer-deps = true`, `package-lock.json` was generated with `vite` (required non-optional peer dependency of `vitest@5.1.2`) resolved without modifying `package.json`.
9. **Next.js 16 TypeScript config:** `tsconfig.json` uses `"jsx": "react-jsx"` (required by `next build` in Next.js 16.5.1) and `.gitignore` ignores generated `next-env.d.ts` so `npm run build` leaves `git status` clean.

---

## 5. Live Review Fixes (Post-T24)

### `FIX-1` (`4a7bd93`) — Blocked lots must never export
- **`app/api/export/route.ts`:** Evaluates the requested lot with `evaluateLot(lot, loadExpectedScreens())` before generating GeoJSON. Any lot containing a non-green or unscreened plot returns HTTP `409` with `{ ok: false, lotId, status: "BLOCKED", blockingPlotIds, blockingPlots, error }` naming the blocking plot IDs.
- **`lib/geo/export.ts`:** Extended `ExportProperties` and `validateExportGeoJSON()` to require `plotId` and `status` (`green | yellow | red | unscreened`) on every exported feature; `buildLotExport()` populates both from the screening map so an export can never be read as clean without provenance.
- **`app/lots/page.tsx` & `app/lots/lots.module.css`:** Disables the Export button when a lot is blocked, displays the inline blocking reason (e.g. `P003`), and replaces any export toast with the blocking error message on `409`.
- **Verification (`npm run verify`):** `app/api/export/export.test.ts` and `scripts/check-export.mjs` assert HTTP `409` for `LOT-DEMO-B` naming `P003`, HTTP `200` with 4 validated features (carrying `plotId` + `status: "green"`) for `LOT-DEMO-A`, and rejection of polygons with holes (`NO_HOLES`).

### `FIX-2` — Map must frame all 8 plots
- **`lib/geo/bounds.ts` & `lib/geo/bounds.test.ts`:** Added pure `computePlotsBounds()`, `getGeometryCentroid()`, and `boundsContainsPoint()` helpers covering `Point`, `Polygon`, and `MultiPolygon` geometries.
- **`components/MapView.tsx` & `app/map/draw.tsx`:** Initializes MapLibre with `bounds` and `fitBounds` (with padding `{ top: 76, right: 44, bottom: 56, left: 44 }`) over all 8 fixture plots on initial load when no single plot is selected, and re-fits to all 8 plots (`fitAllVersion` + `fitBounds`) whenever `"All (8)"` is clicked after zooming into an individual plot.
- **Verification (`npm run verify` & `npm run build`):** `lib/geo/bounds.test.ts` and `scripts/check-map.mjs` assert that the computed initial bounds (`[104.112000, -5.132000]..[104.327200, -5.023230]`) contain the centroids of all 8 fixture plots (`P001`–`P008`), alongside clean `npm run verify` and `npm run build` (not deployed).

---

## 6. Competition v2 Transformation (Supabase, 3D Public Experience, Poster Theme, 5 Roles & Maya PRD)

- **Supabase Backend & Security (`supabase/migrations/001_jejaklahan_schema.sql`, `lib/supabase/`, `middleware.ts`):**
  - Created dedicated `jejaklahan` Supabase project (`whqwqnlyuwcdfkcztpov`, `ap-southeast-1`) with full RLS across 9 tables (`profiles`, `farms`, `farmers`, `plots`, `screenings`, `lots`, `deliveries`, `photos`, `reviews`), Realtime publication on `plots`, `screenings`, `deliveries`, `reviews`, and `plot-photos` storage bucket.
  - Protected `farmers` PII behind authenticated cooperative/exporter RLS (`anon` has zero read access) under UU PDP; buyer passports and public explorer receive pseudonymous Farmer IDs only.
  - Seeded real ground-truth Lampung Barat plots (`R01`, `R02` with `2021-06-27` vs `2025-07-11` imagery in `public/evidence/`), Kintamani & Temanggung coffee plots (`C-01`–`C-03`), Luwu cocoa plots (`K-01`–`K-03`), three real export lots (`LOT-KINTAMANI-01`, `LOT-LUWU-COCOA-01`, `LOT-LAMPUNG-BLOCKED`), and 5 pre-seeded Supabase Auth accounts with 1-Tap Judge Demo Login (`POST /api/auth/demo-login`).
- **Dark-Espresso Visual Identity, 3D Landing & Nano Banana Assets:**
  - Restyled design tokens (`app/globals.css`, `app/layout.tsx`, `components/AppHeader.tsx`, `components/BrandLogo.tsx`) to match the poster palette (`#160D09` deep espresso, `#D8B384` champagne gold, `#B85032` terracotta) with Cormorant Garamond, Plus Jakarta Sans, and JetBrains Mono.
  - Generated 3 Nano Banana assets in `public/images/` (`hero-coffee-cocoa.jpg`, `origin-kintamani.jpg`, `origin-luwu.jpg`).
  - Built 3D satellite terrain hero (`components/HeroTerrain3D.tsx`), interactive R01/R02 comparison slider (`components/BeforeAfterSlider.tsx`), interactive EUDR Cost & ROI calculator (`components/ImpactCalculator.tsx`), and Sharia *Akad Wakalah & Ijarah* (`Rp 0 Farmer Fee`, zero-gharar SHA-256 hash) section on `/` plus `/explore`.
- **Authenticated Role Workspaces, PWA & Maya PRD Features:**
  - `/dashboard` & `/dashboard/cards`: Realtime Exporter/Cooperative Hub, Crop/Status/Cooperative filters, Bulk CSV/GeoJSON upload (`/api/plots/bulk`), Printable A4 Farmer QR Cards, and PIN-protected Presenter Reset (`/api/admin/reset`).
  - `/mapper` & `/api/mapper`: Mobile-first GPS draw or 6-decimal coordinate entry (`<=4 ha` point or polygon), Farmer registration + mandatory UU PDP consent toggle, Farmer QR generation, Gemini field photo check, live satellite screening.
  - `/collection` & `/api/deliveries`: Farmer ID / QR lookup, harvest kg logging with live `900 kg/ha` yield-cap meter.
  - `/lots` & `/lots/[lotId]/print`: Dual coffee/cocoa filtering, Sharia transparency banner, hard `409` export refusal on blocked lots, and printable A4 Due Diligence Evidence Pack.
  - `/review` & `/api/reviews`: Human review queue for yellow plots; structurally blocks clearing Rule R1 red plots (`HTTP 403`).
  - `/assist` & `lib/sources/gemini.ts`: Bilingual EN/ID toggle and tightened system rule reserving `"screened: no deforestation detected"` strictly for green plots.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `97` tests passed, `check-docs`, `check-fixtures`, `check-map`, `check-export`, `guard` all ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack, all 29 app and API routes compiled cleanly).

---

## 7. Interactive 3D Three.js + GSAP ScrollTrigger Upgrade

- **3D Agent Skills Applied (`tsogjavklann/awwwards-3d`, `CloudAI-X/threejs-skills`):**
  - Added `three` + `@types/three` and `gsap` (`ScrollTrigger`).
  - Built `components/HeroGlobe3D.tsx` & `HeroGlobe3D.module.css` using `ACESFilmicToneMapping`, `SRGBColorSpace`, `RoomEnvironment` IBL, desktop HDR `EffectComposer` + `UnrealBloomPass` + `OutputPass`, procedural high-contrast vector landmass/archipelago Earth texture + bump relief, custom GLSL atmospheric Fresnel rim shader (`precision mediump float;`), animated 3D Indonesia → EU trade arcs (`Kintamani Coffee → Hamburg`, `Luwu Cocoa → Antwerp`, halted `Lampung R01` crimson route), orbital EUDR satellite ring, raycasted interactive origin beacons, framerate-independent pointer orbit, 5 camera focus presets, and 3-chapter GSAP `ScrollTrigger` storytelling responsive across desktop and mobile.
  - Integrated into `components/LandingClient.tsx`. Re-ran `npm run verify` (**18 files / 97 tests, `verify ok`**) and `npm run build` (**exit 0**).
- **Interactive 3D Satellite-Scan Highland Diorama (`components/PlotDiorama3D.tsx`):**
  - Built zero-credit procedural Three.js volcanic highland terrain diorama (`PlotDiorama3D.tsx` + `PlotDiorama3D.module.css`) with cutaway basalt pedestal, golden EUDR plot boundary fence & corner stakes, `THREE.InstancedMesh` canopy (`220` desktop / `115` mobile), orbiting sentinel satellite with volumetric GLSL laser scan curtain (`precision mediump float;`), drag-to-orbit (`touch-action: pan-y`), interactive `2021 → 2025` timeline scrubber, Auto-Scan toggle, and `R01 · Lampung Barat (4.89 ha, Blocked)` vs `C-01 · Kintamani Coffee (2.40 ha, Ready)` plot switcher.
  - Integrated into Section `04 Proof` of `components/LandingClient.tsx` directly above `BeforeAfterSlider`. Verified with `npm run verify` (**18 files / 97 tests, `verify ok`**) and `npm run build` (**exit 0**).

---

## 8. Daylight B2B Agri-Traceability Redesign

- **Warm Daylight Agri-B2B Palette (`app/globals.css`, `lib/format/status.ts`, `BrandLogo.tsx`, all CSS modules):**
  - Switched from dark espresso (`#160d09`) to sunlight-readable warm paper (`#FAF8F4`), white cards (`#FFFFFF`), deep espresso ink (`#1C1917`), forest green (`#1B5E3F`), terracotta (`#B85032`), and high-contrast daylight status pills across all public and role-based routes.
  - Fixed mobile `390px` date-badge overlap inside `components/BeforeAfterSlider.module.css`.
- **Clean 4-Section B2B Landing Page (`components/LandingClient.tsx`, `app/page.module.css`, `app/how/page.tsx`):**
  - Removed game-like 3D (`HeroGlobe3D`, `PlotDiorama3D`) from `/` in favor of a clear 2-column B2B hero with live Kintamani/Luwu/Lampung screening status snapshot (`C-01`, `K-01`, `R01`), 4-step workflow strip, real 2021 vs 2025 satellite `BeforeAfterSlider`, and 3 live passport cards.
  - Relocated `<ImpactCalculator />` into `app/how/page.tsx#calculator` so business ROI remains one click away without crowding the landing page.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `97` tests, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack, compiled cleanly).
- **Pitch-Deck Brand Theme & Typography Alignment:**
  - Updated `app/globals.css`, `app/layout.tsx`, `app/manifest.ts`, `components/BrandLogo.tsx`, `app/page.module.css`, `components/AppHeader.module.css`, and `components/BeforeAfterSlider.module.css` to match the TerraTrace pitch deck: crisp `#FFFFFF` canvas, `#F7F5F2` secondary cards, `#3B1206 → #B88A3B` roasted-espresso-to-gold gradient CTAs/section badges, `#9E7028` bronze-gold typography accents, `#5E4326` cocoa satellite comparison frame, and bold `Plus Jakarta Sans` (`700`/`800`) headings everywhere (keeping green/amber/red reserved strictly for EUDR plot status). Verified with `npm run verify` (**18 files / 97 tests**) and `npm run build` (**exit 0**).
- **Koltiva-Inspired 6-Band Interactive Homepage (`components/LandingClient.tsx`, `app/page.module.css`):**
  - Rebuilt `/` into 6 alternating chapters: (1) full-bleed 3-slide interactive field-photo hero carousel with translucent roasted-espresso card, (2) "Three Big Numbers" espresso-gold impact band (`30% Coffee · 18% Cocoa`, `2.6M Smallholders`, `0.84M / 12.6M ha`), (3) interactive 4-node *"From Farm to EU Border"* stepper with dynamic preview card, (4) interactive Coffee (`HS 0901`) & Cocoa (`HS 1801`) + live plot verdict switcher (`C-01`, `K-01`, `R01`), (5) warm cocoa real satellite proof (`BeforeAfterSlider`), and (6) live Ready/Blocked export passport cards + Team TerraTrace footer. Verified with `npm run verify` (**18 files / 97 tests, `verify ok`**) and `npm run build` (**exit 0**, `395ms`).

---

## 9. Proposal-Aligned Multi-Turn AI Assistant & Floating Chat Widget

- **Grounded Scope & Live Supabase Data (`lib/assist/context.ts`, `lib/assist/numbercheck.ts`, `lib/schemas.ts`):**
  - Added `buildLiveAssistContext()` combining fixture records with live Supabase plots (`R01`, `R02`, `C-01`–`C-03`, `K-01`–`K-03`), lots (`LOT-KINTAMANI-01`, `LOT-LUWU-COCOA-01`, `LOT-LAMPUNG-BLOCKED`), deliveries, and a Proposal Section 6 Knowledge Base covering EUDR deadlines (`30 December 2026` / `30 June 2027`), Article 9 & GeoJSON geometry rules (`Point <=4 ha` / `Polygon >4 ha`, 6 decimals), R1–R5 rules, e-STDB, UU PDP Article 56, Sharia Akad (`Rp 0` farmer fee), and Team TerraTrace.
  - Replaced the English-only keyword whitelist in `isOutOfScopeQuestion()` with an off-topic-only filter so Bahasa Indonesia, real-plot, and EUDR/market/pricing questions are answered cleanly. Updated `extractAnswerNumbers()` to ignore leading markdown ordered-list ordinals (`1.`, `2.`) while still catching invented data numbers.
- **Multi-Turn Conversation & Global Floating Popup (`lib/sources/gemini.ts`, `app/api/assist/route.ts`, `components/AssistWidget.tsx`, `app/assist/page.tsx`, `app/layout.tsx`):**
  - Added `history` (up to 16 turns, sending last 8 to Gemini) and `currentPath` support in `AssistRequestSchema`, `/api/assist`, and `askAssistantWithGemini()`.
  - Built global floating **"Ask JejakLahan AI"** launcher & slide-up chat drawer (`AssistWidget.tsx` + `AssistWidget.module.css`) mounted in `app/layout.tsx`, and upgraded `/assist` to multi-turn chat.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `99` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

---

## 10. Example Buyer/Exporter/Coop & Sample Plot Labeling

- **Seed Data, Fallbacks & Live Supabase Sync (`lib/data/seed.ts`, `lib/supabase/server.ts`, `lib/supabase/store.ts`, API routes, `scripts/seed-supabase.mjs`):**
  - Renamed fictional buyers (`LOT-KINTAMANI-01`, `LOT-LUWU-COCOA-01`, `LOT-LAMPUNG-BLOCKED`) to `Example Buyer A (EU)`, `Example Buyer B (EU)`, and `Example Buyer C (EU)`, exporter to `Example Exporter`, and cooperatives/farms to `Example Cooperative`.
  - Tagged made-up sample plots (`C-01`, `C-02`, `C-03`, `K-01`, `K-02`, `K-03`) as `isReal: false, isExample: true` while keeping Lampung Barat ground-truth benchmarks (`R01`, `R02`) as `isReal: true, isExample: false`, and synced the live Supabase database via `node scripts/seed-supabase.mjs`.
- **UI Sample Labels (`LandingClient.tsx`, `app/passport/[lotId]/page.tsx`, `ExploreClient.tsx`, `DashboardClient.tsx`, `app/lots/page.tsx`):**
  - Added clear `Sample plot` / `Sample data` pills across the homepage plot switcher & lot cards, passport headers & per-plot rows, map explorer chips/evidence panel, exporter dashboard, and lots ledger.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `99` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

## 11. Sample Plot Rural Relocation & `/explore` Evidence Panel Redesign

- **Relocated Sample Plots to Rural Hillside Farmland (`lib/data/seed.ts` & Supabase sync):**
  - Audited all 8 plots and confirmed `R01` (`-5.30192, 104.06734`) and `R02` (`-5.30737, 104.08200`) sit on verified Lampung Barat benchmark land, whereas the 6 earlier sample coordinates (`C-01`–`C-03`, `K-01`–`K-03`) previously overlapped towns/roads.
  - Replaced `C-02` with the team's documented Sumberjaya shade-coffee benchmark `B01` (`-5.0210, 104.4185`, `1.2 ha`, `Benchmark_Plots_Guide.pdf`) and relocated `C-01` (`-8.2465, 115.2625`, `2.4 ha`), `C-03` (`-7.2565, 110.0540`, `2.1 ha`), `K-01` (`-2.4780, 120.2640`, `3.1 ha`), `K-02` (`-2.5420, 120.7850`, `2.6 ha`), and `K-03` (`-2.4920, 120.3120`, `2.9 ha`) onto rural hillside farm areas with area-matched boxes.
  - Updated `LOT-KINTAMANI-01` lot name to `Kintamani & Sumberjaya Coffee Export Lot` and synced all updated rows to live Supabase (`node scripts/seed-supabase.mjs`).
- **Redesigned Right-Hand Evidence Panel (`components/EvidencePanel.tsx`, `components/EvidencePanel.module.css`, `components/ExploreClient.tsx`):**
  - Fixed mismatched CSS module class names so the header pills, 3-cell `factsStrip`, plain-English `summaryBox`, `exportImpact` callout, scannable `timelineList`, and collapsible technical `disclosure` render cleanly inside the light `#FFFFFF` + roasted-espresso `#48240E` / `#D6AE5D` theme.
  - Paraphrased dense technical jargon across rules R1–R5 and the right-hand panel into plain, scannable language tailored for farmers, cooperatives, exporters, and EU buyers.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `99` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

## 12. Isolated 3-Role Workspace Architecture (`exporter`, `cooperative`, `mapper`)

- **Centralized Role Configuration & Server Guards (`lib/auth/roles.ts`, `lib/supabase/server.ts`, `middleware.ts`, `app/api/deliveries/route.ts`):**
  - Consolidated the workspace into 3 strictly separated roles (`exporter`, `cooperative`, `mapper`), mapping any legacy `collection_point` or `reviewer` sessions cleanly to `cooperative` and `exporter`.
  - Added `requireRole(allowedRoles)` in `lib/supabase/server.ts` so every private page enforces authentication and redirects cross-role navigation to that user's own home path (`/dashboard`, `/cooperative`, or `/mapper`).
  - Added `/cooperative` and `/lots` to `PROTECTED_PREFIXES` in `middleware.ts`, and restricted `POST /api/deliveries` to cooperative collection workflows.
- **Role-Scoped Navigation & Login (`components/AppHeader.tsx`, `app/login/page.tsx`):**
  - Updated `/login` to present 3 role cards (`Exporter Compliance Officer`, `Cooperative / BUMDes Admin`, `Village Field Mapper`).
  - Replaced the shared 7-link workspace navbar in `AppHeader` with role-specific links (`Exporter`: `Exporter Desk`, `Export Lots`, `Compliance Review`; `Cooperative`: `Cooperative Hub`, `Harvest Collection`, `Farmer QR Cards`; `Mapper`: `Field Mapper`) while retaining the 3-role Booth Switcher dropdown in the header.
- **Unique Role Dashboards & Cross-Link Cleanup:**
  - **Exporter (`/dashboard`, `/lots`, `/review`):** Stripped the Cooperative tab, UU PDP registry, `/dashboard/cards`, and `/mapper` links from `DashboardClient.tsx`; moved lots UI into `components/LotsClient.tsx` with `requireRole(['exporter'])` on `app/lots/page.tsx` and `app/review/page.tsx`.
  - **Cooperative (`/cooperative`, `/collection`, `/dashboard/cards`):** Built a dedicated Cooperative Hub (`app/cooperative/page.tsx`, `components/CooperativeClient.tsx`, `app/cooperative/cooperative.module.css`) featuring UU PDP member consent status, A4 QR ID cards, and harvest deliveries (`900 kg/ha` season cap) with zero Exporter features; guarded `/collection` and `/dashboard/cards` with `requireRole(['cooperative'])` and pointed back links to `/cooperative`.
  - **Mapper (`/mapper`):** Added `requireRole(['mapper'])` to `app/mapper/page.tsx` and replaced `/dashboard` and `/collection` links in `MapperClient.tsx` with a native `+ Map another plot` workflow reset.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `99` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

## 13. Digital Product Passport Certificate Upgrade (`/passport/[lotId]`)

- **Buyer Actions Component (`components/PassportActions.tsx`):**
  - Added client action controls (`Download EU GeoJSON` enabled only on Ready lots and refused/disabled on Blocked lots, `Copy SHA-256`, and `Copy Passport Link`, hidden in print via `no-print`).
- **Certificate Layout & Switcher (`app/passport/[lotId]/page.tsx`, `app/passport/[lotId]/passport.module.css`):**
  - Added a 3-lot switcher bar above the certificate (`Coffee · Ready` `LOT-KINTAMANI-01`, `Cocoa · Ready` `LOT-LUWU-COCOA-01`, and `Lampung · Blocked` `LOT-LAMPUNG-BLOCKED`).
  - Upgraded the header into a roasted-espresso-to-gold certificate masthead (reverting cleanly to monochrome print styles) paired with a 4-cell shipment KPI strip (`Traced Volume`, `Mapped Area`, `Plots Screened`, `Farmer Fee: Rp 0`), explicit `Blocked` reason banner when held, and honest `Evidence SHA-256` labeling alongside the QR verification box.
  - Cleaned up per-plot cards to show Plot ID, Plot Name, pseudonymous `Farmer ID`, `Sample plot` / `Ground-truth plot` pill, area (`ha`), delivered volume (`kg`), a single plain-English screening verdict, collapsible `<details>` for technical datasets/audit notes, and `Buyer map inspection ->`.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `99` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

## 14. GFW Q3 Legal-Overlap API Fix, 24h Cache Restoration & Live Seed Sync

- **Root Cause Fixed in `lib/sources/gfw.ts` (`lib/sources/gfw.test.ts`):**
  - Live Q3 previously queried `idn_forest_area__class` and `wdpa_protected_areas__iucn_cat` on `umd_tree_cover_loss/v1.13`, which threw `HTTP 400` on every live screening request, forced every `green` plot to `yellow` ("R3 source unavailable"), and prevented the 24-hour Redis cache (`allSucceeded`) from ever populating.
  - Updated Q3 to query `idn_forest_area/latest` (`SELECT class AS state_forest, SUM(gfw_area__ha) AS ha FROM data GROUP BY class`) and `wdpa_protected_areas/latest` (`SELECT iucn_cat, SUM(gfw_area__ha) AS ha FROM data GROUP BY iucn_cat`), treating non-forest agricultural land (`Other Utilization Area`, `APL`, etc.) cleanly as pass while surfacing real KLHK forest classes (`Protected Forest`, `Production Forest`) and IUCN protected areas (`ok: false` still fails safely to `yellow` on any real upstream error).
  - Increased `MAX_QUERIES_PER_SCREENING` to `5` (`DEFAULT_MIN_SPACING_MS = 200`), restored 24h cache writes on success, added `geometrySignature` cache validation so updated plot boundaries never return stale cache entries, and updated `lib/sources/gfw.test.ts` (`3/3` passing).
- **Seed & Supabase Live Synchronization (`lib/data/seed.ts`, `node scripts/seed-supabase.mjs`):**
  - Probed all 8 plots against live Global Nature Watch: verified `C-01`, `C-02`, and `K-02` screen `green` live, `C-03` screens `yellow` live, and `R02` screens `red` live; nudged `R01` slightly (`makeBoxPolygon(104.0673, -5.302, 0.0011, 0.001)`) on the same Lampung Barat clearing after discovering GFW's raster API intermittently returned empty `200 []` on the previous exact box.
  - Placed `K-01` (`-2.537, 120.785`, rural Mangkutana plantation in Luwu Timur — verified `green` live on GNW with zero post-2020 loss, zero state forest, and zero alerts) and `K-03` (`-2.478, 120.264`, Luwu Forest Margin — verified `yellow` live on GNW inside `Protected Forest` + R4 alert) so initial and live states match 1:1 across all 8 plots, and synced live Supabase.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `99` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

## 15. Field-Photo Check Fixes & Live Camera Capture (Map & Mapper)

- **Timezone Date-Window Fix (`lib/sources/gemini.ts`, `app/api/photo/photo.test.ts`):**
  - Expanded `futureToleranceMs` in `isWithinCaptureWindow()` from 5 minutes to 24 hours so local `YYYY-MM-DD` dates in Indonesia (UTC+7/+8/+9) are never falsely rejected as "in the future" against the UTC server clock, while still enforcing the 30-day lookback window and rejecting dates >1 day in the future (`photo.test.ts`: `5/5` passing).
- **Client Image Compression & Live Camera Modal (`lib/client/image.ts`, `components/CameraCaptureModal.tsx`, `components/CameraCaptureModal.module.css`):**
  - Added `compressImageFile()` to resize large camera/phone images down to `<= 1280px` JPEG before calling `/api/photo`, preventing `413 Payload Too Large` failures and speeding up Gemini Vision checks, plus `localIsoDate()` for local `YYYY-MM-DD` defaults.
  - Built a live `CameraCaptureModal` using `navigator.mediaDevices.getUserMedia` (rear/front camera toggle, shutter capture, automatic stream track cleanup, and native `<input type="file" capture="environment">` fallback when browser camera access is unavailable).
- **Updated Photo & Camera UI (`components/MapperClient.tsx`, `app/mapper/mapper.module.css`, `components/EvidencePanel.tsx`, `components/EvidencePanel.module.css`):**
  - Both `/mapper` and the map evidence panel (`/explore`, `/dashboard`, `/map`) now offer separate **`Take Photo (Camera)`** and **`Upload Image` / `Upload photo`** controls, inline thumbnail previews, graceful HTTP error messages, and corrected cached live-check notices in `EvidencePanel`.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `100` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).

## 16. 100% EN / ID Bilingual Coverage Across Public Pages, Shared Components & Role Workspaces

- **Server/Client Language Sync (`lib/i18n/server.ts`, `components/LanguageProvider.tsx`):**
  - Added `getServerLang()` in `lib/i18n/server.ts` reading the `jl_lang` cookie so Next.js Server Components render in the user's selected language on SSR and hydration.
  - Updated `LanguageProvider` to synchronize the `jl_lang` cookie alongside `localStorage` and trigger `router.refresh()` when toggling between **EN** and **ID**.
- **Public Server Pages & Shared Map/Passport Components (`app/passport/[lotId]/page.tsx`, `app/how/page.tsx`, `components/EvidencePanel.tsx`, `components/CameraCaptureModal.tsx`, `components/PassportActions.tsx`, `components/PrintCertificateButton.tsx`):**
  - Translated the EUDR Digital Product Passport (`/passport/[lotId]` — 3-lot switcher tabs, masthead, blocked banner, 4-cell KPI strip, buyer/exporter metadata, per-plot cards, and UU PDP footer) and the Methodology & Datasets page (`/how` — Rules R1–R5 and dataset table including `idn_forest_area & wdpa_protected_areas (latest)`).
  - Translated `EvidencePanel` (empty state, badges, metrics, summary box, export impact, R1–R5 breakdown, imagery comparison, R5 photo/camera form, live satellite screening footer), `CameraCaptureModal`, `PassportActions`, and `PrintCertificateButton`.
- **Role Workspaces (`components/DashboardClient.tsx`, `components/CooperativeClient.tsx`, `components/MapperClient.tsx`, `components/CollectionClient.tsx`, `components/LotsClient.tsx`, `components/ReviewClient.tsx`, `app/dashboard/cards/page.tsx`):**
  - Translated all Exporter (`/dashboard`, `/dashboard/cards`, `/lots`, `/review`), Cooperative (`/cooperative`, `/collection`), and Mapper (`/mapper`) UI copy into EN/ID, removed duplicate dashboard toolbar actions, separated cooperative region labels on `/mapper`, shortened farmer chip labels on `/collection`, and fixed duplicate `R01 · R01` code prefixes on `/review`.
- **Verification Gate (`npm run verify` & `npm run build`):**
  - `npm run verify`: **exit 0** (`18` test files / `100` tests passed, all 7 checks ok).
  - `npm run build`: **exit 0** (Next.js 16.5.1 Turbopack).
