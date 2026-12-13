# 1. What the demo must do

JejakLahan is a web tool that screens smallholder coffee plots for deforestation risk under EUDR and turns screened plots into export lots with a per-plot evidence trail, an EU-shaped geometry export and a public lot passport a buyer opens from a QR code. The paying user is an exporter or cooperative that has to answer a buyer's due-diligence questions. The EU importer files the Due Diligence Statement; JejakLahan produces the plot-level evidence the importer needs and never submits to the EU system.

The demo has one job. In five minutes a judge must see a real satellite check on a real map, watch one plot come out blocked with a written reason and a named source, understand why a second plot is not clean, and open a lot passport from a QR code — on a phone, alone, with nobody from the team driving.

Success measures carried from the PRD:

| Measure | Value |
| --- | --- |
| QR to a screened plot | under 60 s |
| Live screening answered | under 15 s |
| Source fails | plot stays yellow, never green |
| Assistant numbers | every number present in our own data |
| Devices | Android Chrome, iPhone Safari, booth laptop |

Users: exporter compliance officer (pays; dashboard and lots), cooperative admin (deliveries, yield cap), village mapper (draws a plot on a phone, takes a field photo), EU buyer or auditor (checks a lot from a QR code), the judge (does all of it in five minutes).

The happy path the judge walks, in order:
QR → lot passport for `LOT-DEMO-A` (plots, statuses, check date, named sources, fingerprint) → dashboard with all eight plots coloured → headline counts read from the data → tap the red plot, see R1, the hectares and the years → "Screen live", same verdict, fresh date, inside 15 s → tap the yellow plot, see which rule fired and what would clear it → draw a three-corner plot with GPS, area live, screened on save → optional field photo, class and reason, and what the photo can and cannot change → Lots: `LOT-DEMO-A` READY, `LOT-DEMO-B` BLOCKED with the blocking plot named, one lot over its yield cap → Export EU file on the ready lot → Assist, one prepared question, answer with its check badge.
