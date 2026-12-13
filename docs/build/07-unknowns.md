# 7. Unknowns and the ask-first list

Two kinds of unknown, handled differently.

Resolve it yourself, in the spec, if the answer is already implied by our own records or by a source we can read. Do not ask about those; write the decision and the reason into `docs/build/07-unknowns.md` under "Decided".

Ask, and stop that thread, when the answer belongs to the team or to the outside world. These are the ask-first items; they overlap the boundaries in `AGENTS.md` on purpose:

1. A dependency that is not already pinned.
2. A change to a rule constant (`FOREST_CANOPY_PCT`), a rule's condition, or the precedence order.
3. A change to the export field names, the 6-decimal rule, or the point-plus-area rule.
4. A public route, or a Redis write outside `jl:`.
5. Any real value where section 11 shows `[OWNER: …]` — an exporter quote, a buyer name, the ground-truth polygons.
6. Anything that would display a number not in our own data.

How to ask: append the question to `docs/build/07-unknowns.md` with the task id, what is blocked, the two or three plausible choices, and the one you would pick. Then continue with the parts of the task that are not blocked, and say in your report which part is waiting.

Do not invent a value to get past a blocker. A plausible invention is worse than a visible gap: the gap costs a question, the invention costs the demo.

## Decided

- **File numbering in `docs/build/`:** Section 6 of the spec maps sections 1–5 and 7–11 to `01-product.md` … `05-fixtures.md` and `07-unknowns.md` … `11-open-inputs.md`, skipping `06` (which is the file map itself). Therefore `docs/build/` intentionally contains these 10 files (`01`–`05`, `07`–`11`).

## Open questions

1. **Exporter or cooperative quote** (`[OWNER: team lead]`): One real exporter or cooperative quote (name, role, company, date, consent) for the proof wall and pitch; without it the slide says the evidence is pending.
2. **Two confirmed ground-truth plots in Lampung Barat** (`[OWNER: team lead]`): Real polygons for two confirmed ground-truth plots in Lampung Barat so the demo can show a verified case beside the fixtures.
3. **Real lot and buyer name for the passport** (`[OWNER: cooperative admin]`): A real lot and buyer name for the passport, or explicit permission to use a mock buyer.
4. **SBTN access decision** (`[OWNER: technical lead]`): Earth Engine account to compute per-plot overlap (section 4.2 route 2), or accept the pre-computed per-plot cited value (section 4.2 route 1).
5. **EU Information System geometry behaviours (G3)** (`[OWNER: compliance lead]`): Confirmation of the three IS geometry behaviours (6-decimal truncation, no holes/self-intersections, point + real Area under 4 ha defaulting to 4 ha if omitted) against the current IS manual.
6. **Runtime secrets and keys in Vercel** (`[OWNER: team lead]`): `GFW_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` set in Vercel; T10 live probe is blocked without `GFW_API_KEY`.
7. **Demo hardware inventory** (`[OWNER: team lead]`): Exact Android phone model, iPhone model, and booth laptop for the Wednesday device test.
8. **Definition of forest (`FOREST_CANOPY_PCT`)** (`[OWNER: team lead]`): Confirmation of whether the team adopts 10% canopy cover in 2000 as its definition of forest (`FOREST_CANOPY_PCT = 10` in `lib/rules/r2.ts`).
9. **T10 — Live Global Nature Watch probe (`[OWNER: team lead]`):** Live Global Nature Watch probe (`node scripts/probe-gfw.mjs --plot P003`) is blocked because `GFW_API_KEY` is unset in the environment (Open Input 6). Options: (a) team lead provisions `GFW_API_KEY` and runs `node scripts/probe-gfw.mjs --plot P003`, or (b) run demo in `cached` mode using `fixtures/source-cache/` until provisioned. Recommended: (a) once key is available; use (b) for offline/no-key verification.
10. **T22 — Vercel production deployment & live-key verification (`[OWNER: team lead]`):** Production HTTPS deployment is now LIVE at `https://jejaklahan.vercel.app` (`dpl_D41ChtCYeXDkZj98Ex37ii6hXrtj`, region `sin1`, `DEMO_MODE=cached`, `NEXT_PUBLIC_APP_URL=https://jejaklahan.vercel.app`, `ssoProtection` disabled). Remaining T22 items: add the 4 server secrets (`GFW_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) in Vercel, switch `DEMO_MODE=live`, verify `curl -s https://jejaklahan.vercel.app/api/diag | jq -e '.ok'` exits `0`, and create `git tag demo-2026-12-16`.
11. **T23 — Physical device matrix and airplane-mode rehearsal (`[OWNER: team lead]`):** BLOCKED awaiting physical demo hardware from Open Input 7 (Android Chrome phone, iPhone Safari, booth laptop) against `https://jejaklahan.vercel.app`. Options: (a) execute on physical hardware against the live HTTPS URL; or (b) run local desktop smoke test only (insufficient for geolocation/camera/QR). Recommended: (a) on Wed 16 Dec rehearsal window.
12. **T24 — Two timed rehearsals under five minutes (`[OWNER: team lead]`):** BLOCKED awaiting T23 device rehearsal and booth slide QR code. Options: (a) run both timed rehearsals (< 5:00 each, one phone-only) after T23; or (b) defer timing until booth setup. Recommended: (a) on Wed 16 Dec rehearsal window.
