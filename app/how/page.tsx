import Link from 'next/link';
import ImpactCalculator from '@/components/ImpactCalculator';
import { getServerLang } from '@/lib/i18n/server';
import styles from './how.module.css';

export const dynamic = 'force-dynamic';

export default async function HowPage() {
  const lang = await getServerLang();
  const isId = lang === 'id';

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>
          {isId ? 'METODOLOGI · ATURAN R1–R5 · SYARIAH & UU PDP' : 'METHODOLOGY · RULES R1–R5 · SHARIA & UU PDP'}
        </p>
        <h1 className={styles.title}>
          {isId
            ? 'Cara JejakLahan memeriksa lahan kopi & kakao'
            : 'How JejakLahan screens coffee & cocoa plots'}
        </h1>
        <p className={styles.lead}>
          {isId
            ? 'JejakLahan memeriksa setiap lahan dengan lima aturan deterministik berdasarkan Regulasi Bebas Deforestasi Uni Eropa (EUDR), berlaku 30 Desember 2026 untuk pelaku usaha besar/menengah dan 30 Juni 2027 untuk petani kecil. Setiap aturan mencantumkan nama sumber terbuka, versi, dan tanggal cek.'
            : 'JejakLahan checks each plot against five deterministic rules under the EU Deforestation Regulation (EUDR), effective 30 December 2026 for medium/large operators and 30 June 2027 for smallholders. Every rule cites its open dataset, version, and check date. Same inputs always produce the exact same verdict.'}
        </p>
        <div className={styles.boundaryAlert}>
          <strong>{isId ? 'Batasan hukum & pengajuan UE:' : 'Legal boundary & EU filing:'}</strong>{' '}
          {isId
            ? 'Importir UE mengajukan Due Diligence Statement (DDS) di sistem EU TRACES. JejakLahan menyiapkan poligon lahan terverifikasi, pengawasan batas panen 900 kg/ha, berkas GeoJSON, dan paspor QR — JejakLahan tidak pernah mengajukan DDS atau menerbitkan sertifikasi sepihak.'
            : 'The EU importer submits the Due Diligence Statement (DDS) inside the EU TRACES system. JejakLahan prepares verified plot geometry, 900 kg/ha yield-cap checks, GeoJSON exports, and QR passports — JejakLahan never files a DDS or issues blanket certifications.'}
        </div>
      </header>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {isId ? 'Lima aturan pemeriksaan deterministik' : 'The five deterministic rules'}
        </h2>
        <ol className={styles.ruleList}>
          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>{isId ? 'Aturan 1' : 'Rule 1'}</span>
              <span className={styles.ruleTag}>
                {isId ? 'Kehilangan hutan pasca-2020' : 'Post-2020 forest loss'}
              </span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                {isId
                  ? 'Apakah ada pembukaan hutan setelah 31 Desember 2020?'
                  : 'Was any forest cleared after 31 December 2020?'}
              </h3>
              <p className={styles.ruleBody}>
                {isId
                  ? 'Memeriksa kehilangan tutupan pohon Hansen/UMD GLAD (mulai 2021) pada lahan yang berstatus hutan per 31 Des 2020. Kehilangan yang terdeteksi otomatis menghasilkan status Diblokir dengan luas hektare dan tahun kejadian. Peninjau tidak dapat membatalkan Aturan 1.'
                  : 'Checks Hansen/UMD GLAD tree-cover loss (2021 onward) inside land classified as forest on 31 Dec 2020. Any qualifying loss produces a hard Blocked verdict naming hectares and loss years. Reviewers cannot override Rule 1.'}
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>{isId ? 'Aturan 2' : 'Rule 2'}</span>
              <span className={styles.ruleTag}>
                {isId ? 'Dasar kanopi 2020' : '2020 baseline canopy'}
              </span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                {isId
                  ? 'Apakah lahan berstatus hutan pada 31 Desember 2020?'
                  : 'Was this land forest on 31 December 2020?'}
              </h3>
              <p className={styles.ruleBody}>
                {isId
                  ? 'Menggunakan kerapatan tutupan pohon tahun 2000 (>= 10% kanopi) dikurangi kehilangan 2001–2020, mengikuti ambang FAO (>= 0,5 ha atau >= 10% kanopi). Jika sumber gagal dijangkau, lahan ditahan dalam status Perlu Tinjauan — tidak pernah Siap.'
                  : 'Uses year-2000 tree-cover density (≥ 10% canopy) minus 2001–2020 loss. Forest follows FAO thresholds (at least 0.5 ha or 10% plot canopy). Source outage leaves the plot in Review required — never Ready.'}
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>{isId ? 'Aturan 3' : 'Rule 3'}</span>
              <span className={styles.ruleTag}>
                {isId ? 'Legalitas hak garap' : 'Legal right to farm'}
              </span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                {isId
                  ? 'Apakah lahan tumpang-tindih dengan kawasan lindung atau hutan negara?'
                  : 'Does the plot overlap protected areas or Indonesian state forest?'}
              </h3>
              <p className={styles.ruleBody}>
                {isId
                  ? 'Memeriksa kawasan lindung WDPA dan klasifikasi kawasan hutan Indonesia (KLHK). Tumpang-tindih menahan lahan di status Perlu Tinjauan hingga dokumen SKT atau izin Perhutanan Sosial diunggah.'
                  : 'Checks WDPA protected areas and Indonesia state forest classification. Overlap or an unverified source leaves the plot in Review required until SKT or social forestry documentation is uploaded.'}
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>{isId ? 'Aturan 4' : 'Rule 4'}</span>
              <span className={styles.ruleTag}>
                {isId ? 'Catatan lahan & peringatan' : 'Farm record & alerts'}
              </span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                {isId
                  ? 'Apakah lahan terdaftar resmi dan bebas peringatan gangguan terbaru?'
                  : 'Is a farm record registered, and did satellites trigger a recent alert?'}
              </h3>
              <p className={styles.ruleBody}>
                {isId
                  ? 'Memerlukan catatan persetujuan petani serta pemeriksaan peringatan gangguan terintegrasi GFW (GLAD-L, GLAD-S2, RADD). Peringatan yang belum dijelaskan menahan lahan untuk ditinjau.'
                  : 'Requires registered farmer consent plus GFW integrated disturbance alerts check (GLAD-L, GLAD-S2, RADD). Unexplained alerts flag Review required.'}
              </p>
            </div>
          </li>

          <li className={styles.ruleRow}>
            <div className={styles.ruleMeta}>
              <span className={styles.ruleId}>{isId ? 'Aturan 5' : 'Rule 5'}</span>
              <span className={styles.ruleTag}>
                {isId ? 'Foto lapangan (AI Vision)' : 'Field photo (AI vision)'}
              </span>
            </div>
            <div className={styles.ruleContent}>
              <h3 className={styles.ruleTitle}>
                {isId
                  ? 'Gemini Vision mengklasifikasikan tutupan lahan saat ini saja'
                  : 'Gemini Vision classifies current land use only'}
              </h3>
              <p className={styles.ruleBody}>
                {isId
                  ? 'Mengklasifikasikan foto lapangan terbaru (<= 30 hari) ke enam kelas tetap (kopi naungan, kakao naungan, kebun terbuka, hutan, lahan terbuka, bukan kebun) tanpa angka skor probabilitas. Foto hanya membantu Aturan 4 — tidak pernah membuktikan kondisi 2020 atau menghapus R1/R2.'
                  : 'Classifies recent (≤ 30 days) field photos into six fixed classes (coffee under shade, cocoa under shade, open farm, forest, bare land, not a farm) with all numeric confidence values stripped. A current photo can assist R4 only — it can never prove 2020 land cover or clear R1/R2.'}
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {isId ? 'Prinsip Syariah Fair-Trade & Privasi UU PDP' : 'Sharia Fair-Trade Akad & UU PDP Privacy'}
        </h2>
        <div className={styles.ethicsGrid}>
          <div className={styles.ethicsCard}>
            <h3>{isId ? 'Rp 0 Biaya bagi Petani Kecil' : 'Rp 0 Cost to Smallholder Farmers'}</h3>
            <p>
              {isId
                ? 'Petani tidak dikenai biaya apa pun untuk pemetaan lahan, Kartu QR Petani, atau penjualan hasil panen terlacak. Eksportir menanggung tarif penggunaan secara transparan dengan Akad Wakalah & Ijarah.'
                : 'Smallholders pay zero fees to map plots, obtain a Farmer QR Card, or sell traced beans. Exporters cover usage fees under transparent Akad Wakalah & Ijarah terms.'}
            </p>
          </div>
          <div className={styles.ethicsCard}>
            <h3>{isId ? 'Bukti Terverifikasi Tanpa Gharar' : 'Zero-Gharar Verifiable Evidence'}</h3>
            <p>
              {isId
                ? 'Menghapus persentase ambigu dan mencantumkan nama dataset, versi, tanggal cek, serta hash SHA-256 memberi kepastian akad bagi petani, koperasi, dan pembeli.'
                : 'Removing opaque percentages and citing named datasets, versions, dates, and SHA-256 passport hashes ensures contractual clarity between farmers, cooperatives, and buyers.'}
            </p>
          </div>
          <div className={styles.ethicsCard}>
            <h3>{isId ? 'Persetujuan UU PDP & Pseudonimisasi' : 'UU PDP Consent & Pseudonymisation'}</h3>
            <p>
              {isId
                ? 'Nama dan nomor telepon petani dikunci di balik keamanan RLS koperasi di Supabase; paspor publik hanya menampilkan ID Petani anonim.'
                : 'Farmer names and phone numbers are encrypted and locked behind cooperative RLS in Supabase; public passports display pseudonymous Farmer IDs only.'}
            </p>
          </div>
        </div>
      </section>

      <section id="calculator" className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {isId ? 'Ekonomi Ekspor & Kalkulator ROI Koperasi' : 'Export Economics & Cooperative ROI Calculator'}
        </h2>
        <ImpactCalculator />
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {isId ? 'Dataset Terbuka & Aturan Geometri' : 'Open Datasets & Geometry Rules'}
        </h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{isId ? 'Dataset' : 'Dataset'}</th>
                <th>{isId ? 'Pengenal' : 'Identifier'}</th>
                <th>{isId ? 'Versi' : 'Version'}</th>
                <th>{isId ? 'Fungsi' : 'Purpose'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{isId ? 'Kehilangan tutupan pohon (Hansen / UMD GLAD)' : 'Tree cover loss (Hansen / UMD GLAD)'}</td>
                <td className={styles.mono}>umd_tree_cover_loss</td>
                <td className={styles.mono}>v1.13</td>
                <td>
                  {isId
                    ? 'Kehilangan pasca-2020 (Aturan 1) & historis (Aturan 2)'
                    : 'Rule 1 post-2020 loss & Rule 2 historical loss'}
                </td>
              </tr>
              <tr>
                <td>{isId ? 'Kerapatan tutupan pohon 2000 (Hansen / UMD)' : 'Tree cover density 2000 (Hansen / UMD)'}</td>
                <td className={styles.mono}>umd_tree_cover_density_2000</td>
                <td className={styles.mono}>v1.6</td>
                <td>
                  {isId
                    ? 'Ambang dasar kanopi 2020 Aturan 2 (>= 10%)'
                    : 'Rule 2 2020 canopy baseline threshold (≥ 10%)'}
                </td>
              </tr>
              <tr>
                <td>{isId ? 'Peringatan gangguan terintegrasi' : 'Integrated disturbance alerts'}</td>
                <td className={styles.mono}>gfw_integrated_alerts</td>
                <td className={styles.mono}>latest</td>
                <td>
                  {isId
                    ? 'Peringatan GLAD-L / GLAD-S2 / RADD terbaru (Aturan 4)'
                    : 'Rule 4 recent GLAD-L / GLAD-S2 / RADD alerts'}
                </td>
              </tr>
              <tr>
                <td>{isId ? 'WDPA & Kawasan Hutan Indonesia (KLHK)' : 'WDPA & Indonesia State Forest'}</td>
                <td className={styles.mono}>idn_forest_area &amp; wdpa_protected_areas</td>
                <td className={styles.mono}>latest</td>
                <td>
                  {isId
                    ? 'Pemicu tinjauan legalitas hak garap (Aturan 3)'
                    : 'Rule 3 legal right-to-farm review trigger'}
                </td>
              </tr>
              <tr>
                <td>{isId ? 'Peta Lahan Alami SBTN' : 'SBTN Natural Lands Map'}</td>
                <td className={styles.mono}>WRI/SBTN/naturalLands/v1_1/2020</td>
                <td className={styles.mono}>v1.1</td>
                <td>
                  {isId
                    ? 'Konteks referensi latar (tidak pernah menggantikan aturan)'
                    : 'Reference context (never substituted)'}
                </td>
              </tr>
              <tr>
                <td>Esri World Imagery + AWS Terrarium DEM</td>
                <td className={styles.mono}>ArcGIS World_Imagery</td>
                <td className={styles.mono}>EPSG:3857</td>
                <td>
                  {isId
                    ? 'Peta dasar satelit 2D & medan 3D'
                    : '2D & 3D terrain satellite map basemap'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className={styles.bottomActions}>
          <Link href="/explore" className={styles.ctaGold}>
            {isId ? 'Buka Peta 3D →' : 'Open 3D Explorer →'}
          </Link>
          <Link href="/passport/LOT-KINTAMANI-01" className={styles.ctaOutline}>
            {isId ? 'Periksa Paspor Langsung →' : 'Inspect Live Passport →'}
          </Link>
        </div>
      </section>
    </div>
  );
}
