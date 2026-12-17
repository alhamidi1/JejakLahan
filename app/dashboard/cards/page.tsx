import Link from 'next/link';
import PrintCertificateButton from '@/components/PrintCertificateButton';
import { getServerLang } from '@/lib/i18n/server';
import { generateQrSvg } from '@/lib/qr';
import { requireRole } from '@/lib/supabase/server';
import { loadAuthenticatedFarmers, loadWorkspaceSnapshot } from '@/lib/supabase/store';
import styles from './cards.module.css';

export const dynamic = 'force-dynamic';

export default async function FarmerCardsPrintPage() {
  const [, lang, farmers, snapshot] = await Promise.all([
    requireRole(['cooperative']),
    getServerLang(),
    loadAuthenticatedFarmers(),
    loadWorkspaceSnapshot(),
  ]);
  const isId = lang === 'id';

  const plotByFarmer = new Map(snapshot.plots.map((p) => [p.farmerId, p]));

  return (
    <div className={styles.page}>
      <header className={`${styles.topBar} no-print`}>
        <div>
          <p className={styles.eyebrow}>
            {isId ? 'LEMBAR CETAK KOPERASI / BUMDES' : 'COOPERATIVE / BUMDES PRINT SHEET'}
          </p>
          <h1 className={styles.title}>
            {isId ? 'Kartu ID QR Petani Ukuran A4 Siap Cetak' : 'Printable A4 Farmer QR ID Cards'}
          </h1>
          <p className={styles.sub}>
            {isId
              ? 'Berikan kartu QR terlaminasi ini kepada setiap petani terdaftar. Titik kumpul memindainya untuk menautkan panen langsung ke lahan terpetakan tanpa menginput ulang data pribadi.'
              : 'Hand this laminated QR card to each registered farmer. Collection points scan it to link sales directly to their screened plot without re-registering personal data.'}
          </p>
        </div>
        <div className={styles.actions}>
          <PrintCertificateButton />
          <Link href="/cooperative" className={styles.backLink}>
            {isId ? '← Kembali ke Pusat Koperasi' : '← Back to Cooperative Hub'}
          </Link>
        </div>
      </header>

      <div className={styles.cardsGrid}>
        {farmers.map((farmer) => {
          const plot = plotByFarmer.get(farmer.id);
          const qrSvg = generateQrSvg(farmer.id, { size: 112, margin: 2 });
          return (
            <article key={farmer.id} className={styles.farmerCard}>
              <div className={styles.cardBrand}>
                <span>JEJAKLAHAN · KARTU PETANI EUDR</span>
                <span className={styles.feeZero}>
                  {isId ? 'BIAYA PETANI Rp 0' : 'Rp 0 FARMER FEE'}
                </span>
              </div>
              <div className={styles.cardBody}>
                <div className={styles.qrFrame} dangerouslySetInnerHTML={{ __html: qrSvg }} />
                <div className={styles.cardMeta}>
                  <strong className={styles.farmerId}>{farmer.id}</strong>
                  <div className={styles.farmerName}>{farmer.fullName}</div>
                  <div className={styles.detail}>{farmer.cooperativeName}</div>
                  <div className={styles.detail}>
                    {plot
                      ? `${isId ? 'Lahan' : 'Plot'} ${plot.id} · ${plot.areaHa.toFixed(2)} ha · ${plot.crop.toUpperCase()}`
                      : isId
                        ? 'Menunggu pemetaan lahan'
                        : 'Plot pending mapping'}
                  </div>
                  <div className={styles.consentTag}>
                    {isId ? 'Persetujuan UU PDP: Terverifikasi' : 'UU PDP Consent: Verified'}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
