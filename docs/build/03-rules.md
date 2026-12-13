# 3. Rules R1–R5 (normative)

This section is the single home of the rules. Code implements it; nothing restates it. If a rule and a code comment disagree, the rule wins and the comment is a bug.

## 3.1 Status vocabulary

Exactly three statuses: `green`, `yellow`, `red`. Every status shown to a person is a sentence that names the reason, the source and the check date, for example "screened: no deforestation detected in tree cover loss (Hansen/UMD GLAD), checked 15 Dec 2026". A colour alone is a guard failure.

## 3.2 The source bundle

Rules are pure functions over `SourceBundle`. Each source returns `{ok, data, source, checkedAt, error?}`. `ok: false` covers an error, a timeout, an empty response and a 429. A rule that needs a failed source produces `yellow` with that source named. No rule may fetch.

## 3.3 R1 — deforestation after the cutoff

Source: Hansen tree-cover loss, 30 m (`umd_tree_cover_loss`). Condition: any loss pixel with a loss year of 2021 or later, inside the plot and inside land that was forest on 31 Dec 2020 per R2's baseline. Window: loss years 2021 to the latest year in the dataset. Result: `red` with the hectares lost and the years present. Source failed, timed out or empty: `yellow`, "R1 source unavailable: tree cover loss". Never `green`.

## 3.4 R2 — the 2020 baseline

Source: tree-cover density in 2000 (`umd_tree_cover_density_2000`) combined with Hansen loss 2001–2020, one dataset query. Forest on 31 Dec 2020 means at least 0.5 ha or 10% of the plot, whichever is larger, with canopy density ≥ 10% in 2000 and no loss year 2001–2020. Not forest → `green`, "no 2020 forest inside the plot, so deforestation after the cutoff is not possible", and R1 cannot fire. Forest → R2 passes with no status of its own and R1 decides. Source failed → `yellow`, "R2 source unavailable: 2020 forest baseline".

`FOREST_CANOPY_PCT = 10` in `lib/rules/r2.ts` is the team's working definition of forest and an assumption (open input 4). Changing it is an ask-first action.

## 3.5 R3, R4, R5

**R3 — protected area or state forest.** Sources: WDPA (`wdpa_protected_areas__iucn_cat`) and Indonesia's state forest area (`idn_forest_area__class`), both fields of the same tree-cover-loss query. Any overlap > 0 ha → `yellow`: "overlaps a protected area (IUCN category X)" or "inside state forest area (class Y); the right to farm must be documented". A legal-status question, so never `red`. Source failed or no overlap data → `yellow`, "R3 source unavailable: protected areas", because unknown legal status is not a pass.

**R4 — land use not confirmed as a farm.** Sources: our own records (mapper drawing, optional field photo, delivery records) plus the integrated alerts layer (`gfw_integrated_alerts`) as a warning signal. `yellow` while no record confirms a cultivated farm plot, or while an alert at confidence `high` or `highest` dated 2021 or later sits inside the plot unexplained. Window: 1 Jan 2021 to the alert layer's latest content date. Reasons: "land use not confirmed", "recent disturbance alert, unconfirmed". A field photo may clear R4 only when R1 and R2 found no loss after the cutoff; the photo then records present land use and the panel must say a 2026 photo says nothing about the 2020 baseline. A photo never clears R1, R2 or R3 and never turns a plot `green` on its own. Alerts source failed → the plot stays `yellow`, "R4 alerts unavailable"; missing alert data is never treated as no alerts.

**R5 — field photo classification.** Source: Gemini vision on the mapper's photo. Classes, exactly one of: `coffee under shade`, `cocoa under shade`, `open farm`, `forest`, `bare land`, `not a farm`. Capture time within 30 days of upload. R5 never sets a status. Its output attaches to R4 as evidence: the three farm classes support clearing R4 when R1 and R2 allow it; `forest`, `bare land` and `not a farm` raise R4 and keep the plot `yellow` with "field photo does not show a farm". Gemini failed or an out-of-list class → no evidence attached, R4 unchanged, panel says "photo check unavailable". The UI shows the class, the reason in words and the capture date, and no confidence number anywhere.

## 3.6 Precedence, and the matrix that proves it

Evaluate R1, R2, R3, R4, R5 in that order. A `red` from R1 or R2 is final: no later rule lowers it. A `yellow` is cleared only by the rule that raised it, and only as that rule states. The plot is `green` only when no rule fired. Any source error, timeout, empty response or rate-limit reply produces `yellow` with the failing source named, and never `green`.

These vectors are the acceptance set for T08. Each one is a row in `lib/rules/engine.test.ts`; the expected status and the set of rule ids are asserted exactly.

| id | injected state | status | rule ids that fired | why |
| --- | --- | --- | --- | --- |
| V0 | every source failed | yellow | R1, R2, R3, R4 | a failure is never a pass |
| V1 | forest in 2020, 0.34 ha lost in 2022 | red | R1 | hectares and years reported |
| V2 | forest in 2020, loss source error | yellow | R1 | source named, never green |
| V3 | not forest in 2020, a 2022 loss row present | green | R2 | R1 cannot fire without a 2020 forest |
| V4 | baseline source error | yellow | R2 | unknown baseline is not a pass |
| V5 | state forest class present | yellow | R3 | legal status question |
| V6 | WDPA IUCN category present | yellow | R3 | legal status question |
| V7 | legal source returns no rows | yellow | R3 | empty is not "no overlap" |
| V8 | farm record absent, no alerts | yellow | R4 | land use unconfirmed |
| V9 | 2024 alert, confidence high, unexplained | yellow | R4 | recent disturbance |
| V10 | R1 red, photo "coffee under shade" | red | R1 | a photo cannot lower a red |
| V11 | R1 and R2 clean, no farm record, photo "coffee under shade" | green | R4 (cleared) | photo clears R4 only |
| V12 | photo "forest" | yellow | R4 | photo does not show a farm |
| V13 | Gemini error or class out of list | unchanged | R4 | "photo check unavailable" |
| V14 | alerts source 429 | yellow | R4 | alerts unavailable, not zero alerts |
| V15 | R3 yellow, R4 cleared by a photo | yellow | R3 | a yellow is cleared only by its own rule |
