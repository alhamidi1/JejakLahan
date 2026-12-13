# 8. Verification

One command, and it is the only definition of done that counts:

```bash
npm run verify
```

It runs, in order, and stops at the first failure: `npx tsc --noEmit`; `npx vitest run`; `node scripts/check-docs.mjs`; `node scripts/check-fixtures.mjs`; `node scripts/check-map.mjs`; `node scripts/check-export.mjs`; `node scripts/guard.mjs`.

The guard is the part that keeps the demo honest, and it fails the build on each of these:

| Guard | Fails on |
| --- | --- |
| wording | the phrase "deforestation-free" in `app/`, `lib/`, `fixtures/` or the export |
| confidence | a numeric confidence field in any client response body or serialized fixture |
| address | `jejaklahan.zip` used as a URL rather than as the name of the v1 source archive |
| status | a status rendered from a colour with no sentence (checked by scanning for the status enum used outside `lib/format/status.ts`) |

Manual checks that no script can make, recorded as a filled table in `docs/build/08-verify.md`:

| Check | Where |
| --- | --- |
| Eight plots with the expected statuses, the yellow one yellow for the stated reason | booth laptop, 390 px and 1280 px |
| Geolocation, drawing, saving, photo check, passport | one Android phone in Chrome, one iPhone in Safari, over HTTPS |
| QR on the printed slide resolves to the passport | both phones |
| Airplane mode, app restart, whole judge path from fixtures | both phones |
| Two full rehearsals under five minutes, one on a phone | booth |

Definition of done for Wed 16 Dec 2026, all of it:
production URL on HTTPS opening from a QR on a phone that has never visited it; `/api/diag` `ok` for the four sources with versions and timestamps; the eight fixtures correct; rule tests green for R1–R5 including every failure vector; the device matrix filled; the airplane-mode rehearsal passed; the export passing the geometry checks on both lots; the passport opening from the printed QR; no "deforestation-free"; no confidence number; the assistant answering the five prepared questions in English with its badge; `README.md` listing the env vars, the deploy command and how to switch `DEMO_MODE`; two rehearsals under five minutes; a tagged deployment kept as the rollback.

## Manual checks log

| Check | Date | Tester | Notes | Result |
| --- | --- | --- | --- | --- |
| Eight plots with expected statuses (390 px & 1280 px) | | | | |
| Geolocation, drawing, saving, photo check, passport (HTTPS) | | | | |
| QR on printed slide resolves to passport (both phones) | | | | |
| Airplane mode, app restart, full judge path | | | | |
| Two full rehearsals under 5 min (one on phone) | | | | |

## Live Deployment Verification (T22 — Cached Mode)

- **Production URL:** `https://jejaklahan.vercel.app` (alias to `jejaklahan-96q95kkfd-24523229-8219s-projects.vercel.app`)
- **Deployment ID:** `dpl_D41ChtCYeXDkZj98Ex37ii6hXrtj` (`READY`, region `sin1`, `ssoProtection` disabled)
- **Date:** 2026-12-13 (`curl` checks from host)
- **Observed HTTP checks:**
  - `GET /`, `/map`, `/lots`, `/assist`, `/how`, `/passport/LOT-DEMO-A` → HTTP `200`
  - `GET /passport/LOT-DEMO-A` → includes `LOT-DEMO-A`, `READY`, `SHA-256`, and `https://jejaklahan.vercel.app/passport/LOT-DEMO-A`
  - `GET /api/export?lotId=LOT-DEMO-A` → HTTP `200` (`application/geo+json`, `x-vercel-id: sin1::...`)
  - `POST /api/assist` (`Why is plot P003 blocked as red?`) → HTTP `200` (`verified: true`, `mode: "cached"`)
  - `GET /api/diag` → HTTP `200` (`ok: false`, `mode: "cached"`, `missing: ["GFW_API_KEY", "GEMINI_API_KEY"]`; live `.ok: true` & `demo-2026-12-16` tag await provisioning the 4 server secrets in Vercel)

## Device matrix (T23)

Status: `BLOCKED (awaiting physical demo phones from Open Input 7 against https://jejaklahan.vercel.app)`

| Role | Device | OS | Browser | Viewport | Geolocation & Draw | Photo Check | Passport & QR | Pass / Fail | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Android phone | `[pending Open Input 7]` | Android | Chrome | 390 px | BLOCKED | BLOCKED | BLOCKED | BLOCKED | Awaiting T22 HTTPS deployment & physical phone |
| iPhone | `[pending Open Input 7]` | iOS | Safari | 390 px | BLOCKED | BLOCKED | BLOCKED | BLOCKED | Awaiting T22 HTTPS deployment & physical phone |
| Booth laptop | `[pending Open Input 7]` | macOS / Windows | Chrome | 390 px / 1280 px | BLOCKED | BLOCKED | BLOCKED | BLOCKED | Awaiting T22 HTTPS deployment & physical hardware |

## Airplane-mode 10-step checklist (T23)

Status: `BLOCKED (awaiting T22 HTTPS deployment & physical demo phones from Open Input 7)`

| Step | Action | Expected | Android | iPhone | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Open lot passport `LOT-DEMO-A` via QR / URL | Plots, statuses, check date, named sources, fingerprint; "demo data" + "cached" badge | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 2 | Open dashboard `/map` with all 8 plots coloured | 5 green, 1 yellow, 2 red; Esri attribution visible; headline counts computed | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 3 | Tap red plot (`P003`) | R1 hit with 0.34 ha and 2022 shown as full sentence | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 4 | Tap "Screen live" (offline fallback) | Serves cached fixture cleanly with no error dialog; shows cached date | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 5 | Tap yellow plot (`P002`) | R3 and R4 reasons shown with what clears R4 | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 6 | Draw a 3-corner plot | Live equal-area ha shown; save returns status (or graceful cached/off-location note) | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 7 | Optional field photo check | Shows class/reason or "photo check unavailable" cleanly without crash | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 8 | Open `/lots` | `LOT-DEMO-A` READY, `LOT-DEMO-B` BLOCKED naming `P003`, `P005` cap refusal works | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 9 | Export EU file on `LOT-DEMO-A` | GeoJSON passes geometry checks; `P004` exported as Point + Area | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |
| 10 | Open `/assist` and ask prepared question | Answer with check badge, no unverified numbers | BLOCKED | BLOCKED | Awaiting T22 HTTPS & phones |

## Timed rehearsals (T24)

Status: `BLOCKED (awaiting T23 device rehearsal)`

| Run | Device | Total duration | Step that ran long | Notes | Pass (< 5:00) |
| --- | --- | --- | --- | --- | --- |
| Rehearsal 1 | `[pending T23]` | BLOCKED | — | Awaiting T23 device rehearsal & printed booth QR | BLOCKED |
| Rehearsal 2 (phone only) | `[pending T23]` | BLOCKED | — | Awaiting T23 device rehearsal & printed booth QR | BLOCKED |
