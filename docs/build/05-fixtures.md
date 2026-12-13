# 5. Fixtures

The demo must run with the network down. Everything the judge sees at the booth comes from fixtures unless the network is up and `DEMO_MODE=live`.

- Three farms, names marked as mock: `Sumber Jaya (mock)`, `Way Tenong (mock)`, `Sukau (mock)`, in Lampung Barat, Sumatra. Coordinates chosen by the team inside a real coffee area; mock records, not the team's ground-truth plots.
- Eight plots: five green, one yellow, two red. `P002` must come out yellow (R3 fires on a state-forest overlap, and one 2024 alert also fires R4). `P003` must come out red (R1: 0.34 ha lost in 2022). `P004` is under 4 ha so the point-plus-area export path is exercised.
- Two lots: `LOT-DEMO-A` (READY, four green plots) and `LOT-DEMO-B` (BLOCKED, contains `P003`). One delivery record pushes `P005` past its cap so the cap bar and the refusal are both demonstrable.
- One recorded source response per plot per dataset in `fixtures/source-cache/`, taken from a real API call at T10, stored with its query, version and date.

Fixture rules: every record carries `"mock": true`; the UI shows a small "demo data" label on any screen showing fixtures; a fixture result is never presented as a live check, and its check date is the date the response was recorded. With the network down the app serves fixtures automatically and shows the "cached" badge, with no error dialog.

The headline counts are computed from the array, never hardcoded: the PRD's "2 plots blocked, 6 ready" cannot hold once a yellow plot exists.
