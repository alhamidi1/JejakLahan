# JejakLahan — agent instructions

A Next.js app that screens smallholder coffee plots for deforestation risk under the EU
Deforestation Regulation (EUDR, applies 30 Dec 2026) and turns screened plots into export
lots with a per-plot evidence trail, an EU-shaped geometry export and a public lot passport.
Read `docs/build/01-product.md` before your first change. Normative rules are in
`docs/build/03-rules.md`; do not restate them in code comments, restate nothing, point here.

## Commands
- Install: `npm ci`
- Dev: `npm run dev`
- Typecheck: `npx tsc --noEmit`
- Tests: `npx vitest run` (single file: `npx vitest run lib/rules/engine.test.ts`)
- Rules only: `npx vitest run lib/rules`
- Full gate before you say a task is done: `npm run verify`
  (runs tsc, vitest, the export geometry check and the wording guards)

## Boundaries
Always do:
- Run `npm run verify` and paste its output before claiming a task is done.
- Keep every source call server-side; keys never reach the browser.
- Leave `"mock": true` on every fixture record and show the "demo data" label with it.
- Cite a source by dataset name, version and check date wherever a status is shown.

Ask first (stop and write the question in `docs/build/07-unknowns.md`):
- Adding any dependency not pinned in `package.json` (section 2 of the spec).
- Changing a constant in `lib/rules/` or the precedence order in `engine.ts`.
- Adding a public route, or anything that writes to Redis outside `jl:` keys.
- Changing the export field names or geometry rules.

Never do:
- Commit a real key, token or `.env.local`. Only `.env.example` with empty values.
- Display the phrase "deforestation-free", or any confidence number, anywhere in the UI,
  the export or the slides.
- Treat a missing or failed source as a pass. A failed source is yellow, never green.
- Call the Global Nature Watch API or Gemini from client code.
- Substitute `sbtn_natural_forests_map` for SBTN Natural Lands, or relabel it in the UI.

## Conventions
- TypeScript strict. Next.js App Router. Plain CSS modules plus tokens in `app/globals.css`.
- No CSS framework, no component library, no second UI library.
- Every API response is validated with the zod schema in `lib/schemas.ts`, in and out.
- Areas are computed in an equal-area projection (`lib/geo/area.ts`), never from raw degrees.
- Rules are pure functions over an injected `SourceBundle`. No rule function may fetch.

## Gotchas that bite silently (full text: docs/build/10-gotchas.md)
- G1 A 2026 photo cannot establish the 2020 baseline. It can clear R4 only.
- G6 Strip any Gemini confidence number before the response leaves the route.
- G9 Hansen loss is annual and lags; a fresh alert can precede a loss year.
- G11 Areas from raw degrees disagree with the API; always project first.
- G12 The Esri attribution must stay visible on the map.

## One task at a time
Take the next task from `docs/build/02-tasks.md`, do only that task, run its `done` command,
report the command and its output, then stop.
