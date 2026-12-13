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

## Device matrix (T23)

| Role | Device | OS | Browser | Viewport | Geolocation & Draw | Photo Check | Passport & QR | Pass / Fail | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Android phone | | | Chrome | | | | | | |
| iPhone | | | Safari | | | | | | |
| Booth laptop | | | | 1280 px | | | | | |

## Airplane-mode 10-step checklist (T23)

| Step | Action | Expected | Android | iPhone | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Open lot passport `LOT-DEMO-A` via QR / URL | Plots, statuses, check date, named sources, fingerprint; "demo data" + "cached" badge | | | |
| 2 | Open dashboard `/map` with all 8 plots coloured | 5 green, 1 yellow, 2 red; Esri attribution visible; headline counts computed | | | |
| 3 | Tap red plot (`P003`) | R1 hit with 0.34 ha and 2022 shown as full sentence | | | |
| 4 | Tap "Screen live" (offline fallback) | Serves cached fixture cleanly with no error dialog; shows cached date | | | |
| 5 | Tap yellow plot (`P002`) | R3 and R4 reasons shown with what clears R4 | | | |
| 6 | Draw a 3-corner plot | Live equal-area ha shown; save returns status (or graceful cached/off-location note) | | | |
| 7 | Optional field photo check | Shows class/reason or "photo check unavailable" cleanly without crash | | | |
| 8 | Open `/lots` | `LOT-DEMO-A` READY, `LOT-DEMO-B` BLOCKED naming `P003`, `P005` cap refusal works | | | |
| 9 | Export EU file on `LOT-DEMO-A` | GeoJSON passes geometry checks; `P004` exported as Point + Area | | | |
| 10 | Open `/assist` and ask prepared question | Answer with check badge, no unverified numbers | | | |

## Timed rehearsals (T24)

| Run | Device | Total duration | Step that ran long | Notes | Pass (< 5:00) |
| --- | --- | --- | --- | --- | --- |
| Rehearsal 1 | | | | | |
| Rehearsal 2 (phone only) | | | | | |
