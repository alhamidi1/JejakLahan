import Link from 'next/link';
import styles from './how.module.css';

export default function HowPage() {
  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>How the check works</p>
        <h1 className={styles.title}>How JejakLahan checks a plot</h1>
        <p className={styles.lead}>
          JejakLahan checks each coffee plot against five rules under the EU Deforestation Regulation
          (EUDR), which applies from 30 December 2026. Each rule asks one question using public
          satellite data, and the result is Ready, Needs a document or a field check, or Blocked.
          Every result is shown as one full sentence that names the reason, the data used, its
          version and the date of the check. The same check runs every time, so two people get the
          same answer from the same data.
        </p>
        <div className={styles.boundaryAlert}>
          <strong>Who files the EU form:</strong> The EU importer, not the farmer or the exporter,
          files the Due Diligence Statement (DDS) in the EU system. JejakLahan prepares the plot
          evidence, the volume-limit checks and the export file. JejakLahan never files a DDS.
        </div>
      </header>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>The five rules, and which one wins</h2>
        <ol className={styles.ruleList}>
          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 1</span>
              <span className={styles.ruleTag}>Forest loss after 2020</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Was any forest cleared after 31 December 2020?</h3>
              <p className={styles.ruleBody}>
                Checks Hansen tree-cover loss (2021 to latest) inside land that was forest on 31 Dec
                2020 per R2. Any qualifying loss produces a Blocked verdict with hectares lost and
                years. Source error produces Review required naming the source.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 2</span>
              <span className={styles.ruleTag}>Forest in 2020</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Was this land forest on 31 December 2020?</h3>
              <p className={styles.ruleBody}>
                Uses 2000 tree-cover density (&ge; 10% canopy density) minus 2001&ndash;2020 loss.
                Forest means at least 0.5 ha or 10% of the plot, whichever is larger. If not forest
                in 2020, R1 cannot fire. Source failure produces Review required.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 3</span>
              <span className={styles.ruleTag}>Right to farm</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                Is the plot in a protected area or on state forest land?
              </h3>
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
              <span className={styles.ruleId}>Rule 4</span>
              <span className={styles.ruleTag}>Farm record and alerts</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                Is there a farm record, and did satellites see a disturbance?
              </h3>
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
              <span className={styles.ruleId}>Rule 5</span>
              <span className={styles.ruleTag}>Field photo</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>A photo shows land use only</h3>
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
            <strong>Which rule wins:</strong> The rules run in order, 1 to 5. A Blocked result from
            rule 1 or rule 2 is final. No later rule and no photo can lower it.
          </li>
          <li>
            <strong>When data is missing:</strong> If a data source fails, times out or comes back
            empty, that is never counted as a pass. The plot needs a manual check and the page names
            the source that failed.
          </li>
          <li>
            <strong>How the wording is controlled:</strong> JejakLahan never shows a blanket claim
            it cannot back up. It removes any model confidence score before an answer is shown,
            because a percentage would look like a guarantee.
          </li>
        </ul>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Data sources and versions</h2>
        <div
          tabIndex={0}
          role="region"
          aria-label="Datasets and versions table"
          className={styles.tableWrap}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Data</th>
                <th>Dataset ID</th>
                <th>Version</th>
                <th>Detail and what it is used for</th>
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
                <td data-label="Detail and what it is used for">
                  30 m, yearly. Used for rule 1 (loss after 2020) and rule 2 (loss 2001&ndash;2020).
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
                <td data-label="Detail and what it is used for">
                  30 m, year 2000 baseline &mdash; rule 2 canopy density threshold (&ge; 10%)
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
                <td data-label="Detail and what it is used for">
                  10 m, daily. Used for rule 4 (recent disturbance alerts).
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
                <td data-label="Detail and what it is used for">
                  Used for rule 3 (protected areas and state forest).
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
                <td data-label="Detail and what it is used for">
                  30 m, 2020. Shown as background in the plot panel only. It never replaces the
                  official layer (<code className={styles.mono}>sbtn_natural_forests_map</code> is
                  never substituted).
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
                <td data-label="Detail and what it is used for">
                  Background satellite imagery, with the required credit shown on every map.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>The export file and privacy</h2>
        <ul className={styles.noteList}>
          <li>
            <strong>Shape of the export file:</strong> Plots under 4 ha export as a rounded{' '}
            <code className={styles.mono}>Point</code> plus exact equal-area{' '}
            <code className={styles.mono}>Area</code> (never exceeding 4 ha). Plots &ge; 4 ha
            export as closed, non-self-intersecting <code className={styles.mono}>Polygon</code> rings
            with zero holes and coordinates rounded to 6 decimals.
          </li>
          <li>
            <strong>How plot size is measured:</strong> Plot hectares are projected in equal-area
            meters (never raw degree areas) so map drawings and server checks agree.
          </li>
          <li>
            <strong>Privacy under Indonesia&rsquo;s data protection law:</strong> Public shipment
            passports (for example <Link href="/passport/LOT-DEMO-A">/passport/LOT-DEMO-A</Link>)
            publish shipment-level screening sentences, check dates, named sources, and a SHA-256
            fingerprint. The link on each row opens the plot on the public map (
            <Link href="/map">/map</Link>). Anyone with the link can see the plot outline, so treat
            the link as a convenience, not as access control.
          </li>
        </ul>
      </section>
    </div>
  );
}
