import Link from 'next/link';
import ImpactCalculator from '@/components/ImpactCalculator';
import styles from './how.module.css';

export default function HowPage() {
  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>METHODOLOGY · RULES R1–R5 · SHARIA &amp; UU PDP</p>
        <h1 className={styles.title}>How JejakLahan screens coffee &amp; cocoa plots</h1>
        <p className={styles.lead}>
          JejakLahan checks each plot against five deterministic rules under the EU Deforestation
          Regulation (EUDR), effective 30 December 2026 for medium/large operators and 30 June 2027
          for smallholders. Every rule cites its open dataset, version, and check date. Same inputs
          always produce the exact same verdict.
        </p>
        <div className={styles.boundaryAlert}>
          <strong>Legal boundary &amp; EU filing:</strong> The EU importer submits the Due Diligence
          Statement (DDS) inside the EU TRACES system. JejakLahan prepares verified plot geometry,
          900 kg/ha yield-cap checks, GeoJSON exports, and QR passports — JejakLahan never files a
          DDS or issues blanket certifications.
        </div>
      </header>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>The five deterministic rules</h2>
        <ol className={styles.ruleList}>
          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 1</span>
              <span className={styles.ruleTag}>Post-2020 forest loss</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Was any forest cleared after 31 December 2020?</h3>
              <p className={styles.ruleBody}>
                Checks Hansen/UMD GLAD tree-cover loss (2021 onward) inside land classified as forest
                on 31 Dec 2020. Any qualifying loss produces a hard Blocked verdict naming hectares
                and loss years. Reviewers cannot override Rule 1.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 2</span>
              <span className={styles.ruleTag}>2020 baseline canopy</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Was this land forest on 31 December 2020?</h3>
              <p className={styles.ruleBody}>
                Uses year-2000 tree-cover density (&ge; 10% canopy) minus 2001&ndash;2020 loss.
                Forest follows FAO thresholds (at least 0.5 ha or 10% plot canopy). Source outage
                leaves the plot in Review required — never Ready.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 3</span>
              <span className={styles.ruleTag}>Legal right to farm</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                Does the plot overlap protected areas or Indonesian state forest?
              </h3>
              <p className={styles.ruleBody}>
                Checks WDPA protected areas and Indonesia state forest classification. Overlap or an
                unverified demo source leaves the plot in Review required until SKT or social
                forestry documentation is uploaded.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 4</span>
              <span className={styles.ruleTag}>Farm record &amp; alerts</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                Is a farm record registered, and did satellites trigger a recent alert?
              </h3>
              <p className={styles.ruleBody}>
                Requires registered farmer consent plus GFW integrated disturbance alerts check
                (GLAD-L, GLAD-S2, RADD). Unexplained alerts flag Review required.
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>Rule 5</span>
              <span className={styles.ruleTag}>Field photo (AI vision)</span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>Gemini Vision classifies current land use only</h3>
              <p className={styles.ruleBody}>
                Classifies recent (&le; 30 days) field photos into six fixed classes (coffee under
                shade, cocoa under shade, open farm, forest, bare land, not a farm) with all numeric
                confidence values stripped. A current photo can assist R4 only — it can never prove
                2020 land cover or clear R1/R2.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Sharia Fair-Trade Akad &amp; UU PDP Privacy</h2>
        <div className={styles.ethicsGrid}>
          <div className={styles.ethicsCard}>
            <h3>Rp 0 Cost to Smallholder Farmers</h3>
            <p>
              Smallholders pay zero fees to map plots, obtain a Farmer QR Card, or sell traced beans.
              Exporters cover usage fees under transparent Akad Wakalah &amp; Ijarah terms.
            </p>
          </div>
          <div className={styles.ethicsCard}>
            <h3>Zero-Gharar Verifiable Evidence</h3>
            <p>
              Removing opaque percentages and citing named datasets, versions, dates, and SHA-256
              passport hashes ensures contractual clarity between farmers, cooperatives, and buyers.
            </p>
          </div>
          <div className={styles.ethicsCard}>
            <h3>UU PDP Consent &amp; Pseudonymisation</h3>
            <p>
              Farmer names and phone numbers are encrypted and locked behind cooperative RLS in
              Supabase; public passports display pseudonymous Farmer IDs only.
            </p>
          </div>
        </div>
      </section>

      <section id="calculator" className={styles.section}>
        <h2 className={styles.sectionTitle}>Export Economics &amp; Cooperative ROI Calculator</h2>
        <ImpactCalculator />
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Open Datasets &amp; Geometry Rules</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Dataset</th>
                <th>Identifier</th>
                <th>Version</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Tree cover loss (Hansen / UMD GLAD)</td>
                <td className={styles.mono}>umd_tree_cover_loss</td>
                <td className={styles.mono}>v1.13</td>
                <td>Rule 1 post-2020 loss &amp; Rule 2 historical loss</td>
              </tr>
              <tr>
                <td>Tree cover density 2000 (Hansen / UMD)</td>
                <td className={styles.mono}>umd_tree_cover_density_2000</td>
                <td className={styles.mono}>v1.6</td>
                <td>Rule 2 2020 canopy baseline threshold (&ge; 10%)</td>
              </tr>
              <tr>
                <td>Integrated disturbance alerts</td>
                <td className={styles.mono}>gfw_integrated_alerts</td>
                <td className={styles.mono}>latest</td>
                <td>Rule 4 recent GLAD-L / GLAD-S2 / RADD alerts</td>
              </tr>
              <tr>
                <td>WDPA &amp; State Forest</td>
                <td className={styles.mono}>wdpa_protected_areas__iucn_cat</td>
                <td className={styles.mono}>v1.13</td>
                <td>Rule 3 legal right-to-farm review trigger</td>
              </tr>
              <tr>
                <td>SBTN Natural Lands Map</td>
                <td className={styles.mono}>WRI/SBTN/naturalLands/v1_1/2020</td>
                <td className={styles.mono}>v1.1</td>
                <td>Reference context (never substituted)</td>
              </tr>
              <tr>
                <td>Esri World Imagery + AWS Terrarium DEM</td>
                <td className={styles.mono}>ArcGIS World_Imagery</td>
                <td className={styles.mono}>EPSG:3857</td>
                <td>2D &amp; 3D terrain satellite map basemap</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className={styles.bottomActions}>
          <Link href="/explore" className={styles.ctaGold}>
            Open 3D Explorer &rarr;
          </Link>
          <Link href="/passport/LOT-KINTAMANI-01" className={styles.ctaOutline}>
            Inspect Live Passport &rarr;
          </Link>
        </div>
      </section>
    </div>
  );
}
