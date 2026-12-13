# 10. Gotchas

The full text, with where the norm lives. Read this before touching export, the map, the passport, or any user-facing wording.

| id | Gotcha | Norm lives in | What it breaks |
| --- | --- | --- | --- |
| G1 | A 2026 ground photo cannot establish the 2020 baseline, and must never turn a plot green on its own. It can clear R4 only. | §3.5 (R4, R5) | a false green, the worst failure in the demo |
| G2 | The EU Information System truncates coordinates to 6 decimals and rejects polygons with holes or crossing lines. Round on export, validate every ring, refuse to produce a file that fails. | T17 | a file the buyer cannot load |
| G3 | The IS accepts a single point plus an area for plots under 4 ha, and its Area field defaults to 4 ha. Export a point and the real Area, never an empty field. These three IS behaviours come from the team's brief and are open input 5 until confirmed against the current IS manual. | T17, §11 | an export built on a guessed format |
| G4 | The Due Diligence Statement is filed by the EU importer, not by us. No screen or slide may imply JejakLahan submits a DDS. | §1 | a claim a judge who knows EUDR will catch |
| G5 | Never display "deforestation-free". Use "screened: no deforestation detected in [sources], checked [date]". Applies to the app, the export and the slides. | guard, §8 | a legal claim we cannot support |
| G6 | A Gemini confidence number contradicts the rule that no number appears unless it is in our data. Strip it before the response leaves the route. | §4.4 | an invented number on screen |
| G7 | `jejaklahan.zip` has no DNS record (13 Dec 2026) and the old link was plain HTTP, which kills geolocation and camera on phones. Ship on the Vercel HTTPS URL; the name is the v1 source archive, not an address. | T22, guard | a dead QR at the booth |
| G8 | SBTN Natural Lands is not queryable in the Data API; the dataset exists with no versions. Do not substitute the 10 m `sbtn_natural_forests_map` and do not relabel it. | §4.2 | a wrong layer cited to a judge |
| G9 | Alerts are 10 m and exist from 2014 onward, so filter by date rather than assuming the layer starts at the cutoff. Hansen loss is annual and lags, so a fresh alert can appear before the loss year exists. | §3.5, §4.1 | a plot read as clean that is not |
| G10 | The passport shows farmer boundaries, which are personal data under Indonesia's PDP law. Keep the public page to lot-level evidence and put plot detail behind a buyer link. | T20 | a privacy problem in a public page |
| G11 | Areas must be computed in a projected or equal-area step, not from raw degrees, or the drawn polygon and the API query disagree. | T15, T17 | two hectares figures for one plot |
| G12 | The Esri attribution is required and must stay visible; a screenshot without it is a licensing problem. | §4.3 | a licensing problem on the slide |
| G13 | Gemini 2.5 models are restricted to projects that already used them; a fresh key must use `gemini-4-hydrogen`, fallback `gemini-4-neon`. | §4.4 | a 404 on every model call |
