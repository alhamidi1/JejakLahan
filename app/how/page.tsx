import Link from 'next/link';
import styles from './how.module.css';

export default function HowPage() {
  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Methodology &amp; Dataset Provenance</p>
        <h1 className={styles.title}>How JejakLahan screens plots</h1>
        <p className={styles.lead}>
          JejakLahan evaluates smallholder coffee plots against five deterministic EUDR screening
          rules (R1&ndash;R5) over a server-fetched source bundle. Every status is displayed as a
          full sentence naming the reason, dataset, version, and check date.
        </p>
        <div className={styles.boundaryAlert}>
          <strong>EUDR boundary:</strong> The EU importer files the Due Diligence Statement (DDS) in
          the EU Information System. JejakLahan prepares plot-level evidence, delivery yield-cap
          checks, and EU-shaped GeoJSON exports, and never submits a DDS.
        </div>
      </header>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Rules R1&ndash;R5 and precedence</h2>
        <ol className={styles.ruleList}>
          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>R1</span>
              <span className={styles.ruleTag}>Cutoff loss</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Post-2020 tree cover loss</h3>
              <p className={styles.ruleBody}>
                Checks Hansen tree-cover loss (2021 to latest) inside land that was forest on 31 Dec
                2020 per R2. Any qualifying loss produces a Blocked verdict with hectares lost and
                years. Source error produces Review required naming the source.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>R2</span>
              <span className={styles.ruleTag}>2020 baseline</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Forest on 31 Dec 2020</h3>
              <p className={styles.ruleBody}>
                Uses 2000 tree-cover density (&ge; 10% canopy density) minus 2001&ndash;2020 loss.
                Forest means at least 0.5 ha or 10% of the plot, whichever is larger. If not forest
                in 2020, R1 cannot fire. Source failure produces Review required.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>R3</span>
              <span className={styles.ruleTag}>Legal status</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Protected area or state forest</h3>
              <p className={styles.ruleBody}>
                Checks overlap (&gt; 0 ha) with WDPA IUCN categories and Indonesia&rsquo;s state
                forest classification (<code className={styles.mono}>idn_forest_area__class</code>).
                Overlap or missing legal data triggers Review required (never Blocked), because the
                right to farm must be documented.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>R4</span>
              <span className={styles.ruleTag}>Land use &amp; alerts</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Farm confirmation &amp; disturbance alerts</h3>
              <p className={styles.ruleBody}>
                Requires a farm record (or valid field photo) and checks integrated disturbance
                alerts at <code className={styles.mono}>high</code> or{' '}
                <code className={styles.mono}>highest</code> level dated 2021 or later. Missing
                alerts data keeps the plot in Review required.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>R5</span>
              <span className={styles.ruleTag}>Field photo</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Land-use evidence only</h3>
              <p className={styles.ruleBody}>
                Classifies a recent (&le; 30 days) field photo into six fixed classes (coffee under
                shade, cocoa under shade, open farm, forest, bare land, not a farm). A farm class
                can clear R4 only when R1 and R2 found no post-2020 loss. A 2026 photo says nothing
                about the 2020 baseline and never clears R1, R2, or R3.
              </p>
            </div>
          </li>
        </ol>

        <ul className={styles.noteList}>
          <li>
            <strong>Precedence:</strong> Rules run R1, R2, R3, R4, R5 in order. A Blocked verdict
            from R1 or R2 is final and cannot be lowered by any later rule or photo.
          </li>
          <li>
            <strong>Failure policy:</strong> A failed, timed-out, rate-limited, or empty source is
            never treated as a pass; the plot stays in Review required with the unavailable source
            named.
          </li>
          <li>
            <strong>Wording guard:</strong> JejakLahan never displays unverified blanket claims,
            and strips all numeric model confidence fields before responses leave the server.
          </li>
        </ul>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Datasets and versions</h2>
        <div
          tabIndex={0}
          role="region"
          aria-label="Datasets and versions table"
          className={styles.tableWrap}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Layer</th>
                <th>Dataset ID</th>
                <th>Version</th>
                <th>Resolution / Role</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  Tree cover loss (Hansen / UMD GLAD)
                </th>
                <td data-label="Dataset ID" className={styles.mono}>
                  umd_tree_cover_loss
                </td>
                <td data-label="Version" className={styles.mono}>
                  v1.13
                </td>
                <td data-label="Role">
                  30 m, annual &mdash; R1 post-2020 loss and R2 2001&ndash;2020 loss
                </td>
              </tr>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  Tree cover density 2000 (Hansen / UMD)
                </th>
                <td data-label="Dataset ID" className={styles.mono}>
                  umd_tree_cover_density_2000
                </td>
                <td data-label="Version" className={styles.mono}>
                  v1.6
                </td>
                <td data-label="Role">
                  30 m, year 2000 baseline &mdash; R2 canopy density threshold (&ge; 10%)
                </td>
              </tr>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  Integrated disturbance alerts (GLAD-L, GLAD-S2, RADD)
                </th>
                <td data-label="Dataset ID" className={styles.mono}>
                  gfw_integrated_alerts
                </td>
                <td data-label="Version" className={styles.mono}>
                  latest
                </td>
                <td data-label="Role">
                  10 m, daily &mdash; R4 recent disturbance signal from 2021-01-01
                </td>
              </tr>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  Protected areas (WDPA) &amp; Indonesia state forest
                </th>
                <td data-label="Dataset ID" className={styles.mono}>
                  wdpa_protected_areas__iucn_cat / idn_forest_area__class
                </td>
                <td data-label="Version" className={styles.mono}>
                  v1.13
                </td>
                <td data-label="Role">
                  R3 legal-status overlap fields queried alongside tree cover loss
                </td>
              </tr>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  SBTN Natural Lands Map (cited reference)
                </th>
                <td data-label="Dataset ID" className={styles.mono}>
                  WRI/SBTN/naturalLands/v1_1/2020
                </td>
                <td data-label="Version" className={styles.mono}>
                  v1.1
                </td>
                <td data-label="Role">
                  30 m, 2020 baseline &mdash; cited reference layer in the evidence panel only;
                  never substituted with{' '}
                  <code className={styles.mono}>sbtn_natural_forests_map</code>
                </td>
              </tr>
              <tr>
                <th scope="row" className={styles.rowHead}>
                  Esri World Imagery basemap
                </th>
                <td data-label="Dataset ID" className={styles.mono}>
                  ArcGIS World_Imagery
                </td>
                <td data-label="Version" className={styles.mono}>
                  EPSG:3857
                </td>
                <td data-label="Role">
                  256 px visual basemap with required attribution visible on every map view
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>EU geometry export &amp; PDP privacy</h2>
        <ul className={styles.noteList}>
          <li>
            <strong>EU geometry shape:</strong> Plots under 4 ha export as a rounded{' '}
            <code className={styles.mono}>Point</code> plus exact equal-area{' '}
            <code className={styles.mono}>Area</code> (never exceeding 4 ha). Plots &ge; 4 ha
            export as closed, non-self-intersecting <code className={styles.mono}>Polygon</code> rings
            with zero holes and coordinates rounded to 6 decimals.
          </li>
          <li>
            <strong>Equal-area computation:</strong> Plot hectares are projected in equal-area
            meters (never raw degree areas) so map drawings and server checks agree.
          </li>
          <li>
            <strong>Indonesia PDP law privacy:</strong> Public lot passports (for example{' '}
            <Link href="/passport/LOT-DEMO-A">/passport/LOT-DEMO-A</Link>) publish lot-level
            screening sentences, check dates, named sources, and a SHA-256 fingerprint, while
            keeping farmer polygon coordinates behind the buyer inspection link on{' '}
            <Link href="/map">/map</Link>.
          </li>
        </ul>
      </section>
    </div>
  );
}
