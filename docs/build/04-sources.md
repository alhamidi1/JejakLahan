# 4. Data sources and contracts

## 4.0 Environment

Server-only values never carry a `NEXT_PUBLIC_` prefix. Secrets are set by the team lead in Vercel (Production and Preview) and in a git-ignored `.env.local`; the agent writes `.env.example` with empty values and a comment per line, never a real key.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `GFW_API_KEY` | server | Global Nature Watch Data API key |
| `GEMINI_API_KEY` | server | Gemini API key |
| `UPSTASH_REDIS_REST_URL` | server | Upstash REST endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | server | Upstash REST token |
| `NEXT_PUBLIC_APP_URL` | public | absolute origin for QR links and passport URLs |
| `DEMO_MODE` | server | `live` or `cached`; default `live`, falls back to `cached` when a key is missing |

## 4.1 Global Nature Watch Data API (formerly Global Forest Watch)

Base URL `https://data-api.globalforestwatch.org`. Send the key in an `x-api-key` header on every query; the dataset listing and metadata endpoints need no key, the query endpoints do (an unauthenticated query returns HTTP 403, checked 13 Dec 2026). Keys come from the API's own sign-up and key endpoints (`/auth/sign-up`, then `/auth/apikey`). Never call the API from the browser.

Query shape, verified against the live OpenAPI document on 13 Dec 2026:

- `GET /dataset/{dataset}/{version}/query/json?sql=<SQL>&geostore_id=<uuid>` runs a read-only SQL query and returns JSON.
- A raster dataset needs a polygon filter. Create a geostore first: `POST /geostore` with the plot geometry as GeoJSON, which returns a `geostore_id`. The path answers 405 to GET, so it is POST-only.
- `GET /dataset/{dataset}/{version}/fields` lists the queryable fields.
- `{version}` accepts a concrete version or the literal `latest`.
- Reserved fields: `area__ha`, `latitude`, `longitude`.

| Dataset | Version | Resolution, cadence | Fields this app reads |
| --- | --- | --- | --- |
| `umd_tree_cover_loss` (Hansen, UMD GLAD) | v1.13 (latest) | 30 m, annual | `umd_tree_cover_loss__year`, `area__ha`, `umd_tree_cover_density_2000__threshold`, `wdpa_protected_areas__iucn_cat`, `idn_forest_area__class` |
| `gfw_integrated_alerts` (GLAD-L, GLAD-S2, RADD) | latest | 10 m, daily; content date 12 Dec 2026 | `gfw_integrated_alerts__date`, `gfw_integrated_alerts__confidence`, `gfw_integrated_alerts__intensity`, `area__ha` |
| `umd_tree_cover_density_2000` | v1.6 (latest) | 30 m, 2000 baseline | `umd_tree_cover_density_2000__threshold`, `umd_tree_cover_density_2000__percent` |

The four queries to run. They have not been executed with a key yet (no key existed when this spec was written), so T10's first act is to run them and paste the raw JSON into `fixtures/source-cache/` and `/api/diag`.

```sql
-- Q1 loss by year inside the plot
SELECT umd_tree_cover_loss__year AS yr, SUM(area__ha) AS ha
FROM data WHERE umd_tree_cover_loss__year >= 2001
GROUP BY 1 ORDER BY 1

-- Q2 2020 baseline support
SELECT SUM(area__ha) AS ha
FROM data WHERE umd_tree_cover_density_2000__threshold >= 10

-- Q3 legal status overlap
SELECT idn_forest_area__class AS state_forest,
       wdpa_protected_areas__iucn_cat AS iucn_cat,
       SUM(area__ha) AS ha
FROM data GROUP BY 1, 2

-- Q4 alerts after the cutoff (on gfw_integrated_alerts)
SELECT gfw_integrated_alerts__date AS d,
       gfw_integrated_alerts__confidence AS c,
       SUM(area__ha) AS ha
FROM data WHERE gfw_integrated_alerts__date >= '2021-01-01'
GROUP BY 1, 2 ORDER BY 1
```

Self-imposed limits, because the API publishes no numeric quota (checked 13 Dec 2026): at most four queries per screening, one request per second, 15 s total, two retries with exponential backoff, results cached in Redis for 24 h under `jl:screen:<plotId>:<date>`. A 429 or 403 is retried at most twice and then the plot goes yellow with the source named. Every stored result keeps the dataset name, version and query date, and the UI cites them as "Global Nature Watch, tree cover loss (Hansen/UMD GLAD), checked <date>".

## 4.2 SBTN Natural Lands v1.1, 2020, 30 m

The layer the team means is SBTN Natural Lands Map v1.1 (2020 baseline, 30 m, WRI/Land & Carbon Lab with WWF-US, Systemiq and SBTN), bands `classification` and `natural`. It is not the "Natural Forests" 10 m layer; the Data API carries that different product as `sbtn_natural_forests_map__class` and it must not be substituted or relabelled.

Access, verified 13 Dec 2026: the Data API lists an `sbtn_natural_lands` dataset but exposes no queryable versions, so it cannot be queried like 4.1. It is published as an Earth Engine asset, `WRI/SBTN/naturalLands/v1_1/2020`, bands `classification` (values 2–21) and `natural` (0/1). Two acceptable routes, in order: (1) keep SBTN out of the live screening path and show it in the evidence panel as a cited layer with a pre-computed value per demo plot, produced once by the team; (2) with an Earth Engine account, compute the per-plot overlap once, store it in `fixtures/source-cache/` with its own check date, and make no live Earth Engine call at demo time. R3 runs on WDPA and the state forest layer, so an SBTN failure cannot break the demo.

## 4.3 Esri World Imagery basemap

Raster tiles, no key: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`, cached 256 px JPEG in Web Mercator (EPSG:3857), checked 13 Dec 2026. Attribution stays visible: "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community". Zoom 17–18 for a plot view, 12–14 for the dashboard. Do not prefetch or store tiles beyond the browser cache.

## 4.4 Gemini

`@google/genai` 3.9.0, server routes only, `GEMINI_API_KEY`. The Gemini 2.5 family is limited to projects that already used it, so a fresh key must not be pointed at `gemini-2.5-flash` (checked 13 Dec 2026). Default model chain (implemented in `lib/sources/gemini.ts`, verified on Free Tier 14 Dec 2026): `gemini-3.5-flash-lite` (primary, 15 RPM / 500 RPD Free Tier) → `gemini-3.1-flash-lite` (fallback, 15 RPM / 500 RPD Free Tier) → `gemini-4-hydrogen` (safety fallback, 5 RPM / 20 RPD Free Tier). `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL` override the first two entries (`gemini-4-neon` has 0 Free Tier quota on fresh keys). A rejected key (401/403) stops the chain at once; a 404, 503, or quota error moves to the next model; the model that last answered is tried first. `/api/diag` reports the live result in its `ai` block, and `/api/assist` serves the 5 prepared questions deterministically at zero quota while routing custom in-scope questions live to Gemini.

The photo check sends one image plus a fixed prompt and requires JSON `{class, reason, visible_evidence}` validated with zod against the six classes. The assistant answers only from a context object built from our own records and must refuse what the context cannot answer. Neither call may return a confidence score to the client; strip any numeric confidence before the response leaves the route. The team's key tier is unknown, so no numeric rate limit is quoted: treat a 429 as a normal state, show the last cached answer with its date and a line saying the model is unavailable.

## 4.5 Failure policy, all sources

Every source call returns `{ok, data, source, checkedAt}`. On `ok: false` the rule that needed it produces `yellow` with the source named, the panel prints "source unavailable" next to that rule, and the plot cannot be `green`. Cached data is used only when younger than 24 h, and the panel shows the cache date instead of the live date.
