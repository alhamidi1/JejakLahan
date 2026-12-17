'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealPlot, SeedReview } from '@/lib/data/seed';
import {
  formatCheckDate,
  formatClearancePlainGuidance,
  getStatusLabelByLang,
  getStatusPresentation,
  isStatusBlocked,
  isStatusReview,
} from '@/lib/format/status';
import type { ScreenResult } from '@/lib/rules/types';
import styles from '../app/review/review.module.css';

export default function ReviewClient({
  plots,
  screensByPlotId,
  reviews,
}: {
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult>;
  reviews: SeedReview[];
}) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isId = lang === 'id';
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reviewPlots = useMemo(
    () =>
      plots.filter((p) => {
        const sc = screensByPlotId[p.id];
        return sc ? isStatusReview(sc.status) : false;
      }),
    [plots, screensByPlotId]
  );

  const lockedRedPlots = useMemo(
    () =>
      plots.filter((p) => {
        const sc = screensByPlotId[p.id];
        return sc ? isStatusBlocked(sc.status) : false;
      }),
    [plots, screensByPlotId]
  );

  async function submitDecision(
    plotId: string,
    decision: 'cleared_to_green' | 'confirmed_red' | 'request_more_evidence'
  ) {
    const note = (notes[plotId] ?? '').trim();
    if (note.length < 5) {
      setMessage(
        isId
          ? `Masukkan catatan peninjau (minimal 5 karakter) untuk ${plotId} terlebih dahulu.`
          : `Enter a reviewer note (at least 5 chars) for ${plotId} first.`
      );
      return;
    }
    setBusyId(plotId);
    setMessage(null);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId,
          decision,
          note,
          evidenceRef: (refs[plotId] ?? '').trim() || undefined,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMessage(json.error ?? (isId ? 'Keputusan tinjauan gagal.' : 'Review decision failed.'));
        return;
      }
      setMessage(
        isId
          ? `Keputusan ${decision} untuk ${plotId} tersimpan ke riwayat audit Supabase.`
          : `Logged ${decision} for ${plotId} to Supabase audit history.`
      );
      router.refresh();
    } catch {
      setMessage(isId ? 'Gangguan jaringan saat menyimpan tinjauan.' : 'Network error logging review.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>
          {isId ? 'TATA KELOLA KEPATUHAN · ANTREAN TINJAUAN' : 'COMPLIANCE GOVERNANCE · REVIEW QUEUE'}
        </p>
        <h1 className={styles.title}>
          {isId
            ? 'Antrean Tinjauan Manusia & Kunci Aturan R1'
            : 'Human Review Queue & Immutable R1 Lock'}
        </h1>
        <p className={styles.sub}>
          {isId
            ? 'Lahan kuning tampil di sini beserta bukti yang dibutuhkan. Setiap keputusan ditandatangani dengan nama peninjau dan waktu. Lahan yang diblokir Aturan 1 (kehilangan hutan pasca-2020) tidak pernah dapat dibatalkan.'
            : 'Uncertain yellow plots appear here with the exact missing evidence. Every decision is signed with reviewer name and timestamp. Plots flagged red by Rule 1 (post-2020 loss) can never be overridden.'}
        </p>
      </header>

      {message && (
        <div role="status" className={styles.banner}>
          {message}
        </div>
      )}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {isId
            ? `Lahan menunggu tinjauan (${reviewPlots.length})`
            : `Plots awaiting review (${reviewPlots.length})`}
        </h2>
        {reviewPlots.length === 0 ? (
          <p className={styles.empty}>
            {isId ? 'Semua lahan tinjauan telah diselesaikan.' : 'All review-flagged plots have been resolved.'}
          </p>
        ) : (
          <div className={styles.queueGrid}>
            {reviewPlots.map((plot) => {
              const sc = screensByPlotId[plot.id]!;
              const pres = getStatusPresentation(sc);
              const missingGuidance = sc.hits
                .map((h) => formatClearancePlainGuidance(h))
                .filter(Boolean);
              const busy = busyId === plot.id;
              return (
                <article key={plot.id} className={styles.reviewCard}>
                  <div className={styles.cardTop}>
                    <div>
                      <span className={styles.plotId}>{plot.id}</span>
                      <h3>{plot.name}</h3>
                      <p className={styles.meta}>
                        {plot.crop.toUpperCase()} &middot; {plot.cooperativeName} &middot;{' '}
                        {plot.areaHa.toFixed(2)} ha
                      </p>
                    </div>
                    <span
                      className={styles.badge}
                      style={{
                        color: pres.colorHex,
                        backgroundColor: pres.bgHex,
                        borderColor: pres.borderHex,
                      }}
                    >
                      {pres.symbol} {getStatusLabelByLang(sc.status, lang)}
                    </span>
                  </div>

                  <p className={styles.gloss}>{pres.plainGloss}</p>
                  {missingGuidance.length > 0 && (
                    <div className={styles.guidanceBox}>
                      <strong>{isId ? 'Langkah penyelesaian:' : 'What clears this:'}</strong>{' '}
                      {missingGuidance.join(' ')}
                    </div>
                  )}

                  <div className={styles.formGrid}>
                    <input
                      type="text"
                      placeholder={
                        isId
                          ? 'Ref dokumen (mis. SKT-2024-882 atau ID Foto)'
                          : 'Document ref (e.g. SKT-2024-882 or Photo ID)'
                      }
                      value={refs[plot.id] ?? ''}
                      onChange={(e) => setRefs((prev) => ({ ...prev, [plot.id]: e.target.value }))}
                      className={styles.input}
                    />
                    <input
                      type="text"
                      placeholder={
                        isId
                          ? 'Catatan keputusan peninjau (min 5 karakter)...'
                          : 'Reviewer decision note (min 5 chars)...'
                      }
                      value={notes[plot.id] ?? ''}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [plot.id]: e.target.value }))
                      }
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.actions}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => submitDecision(plot.id, 'cleared_to_green')}
                      className={styles.clearBtn}
                    >
                      {isId ? 'Setujui & Tandai Siap' : 'Approve & Mark Ready'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => submitDecision(plot.id, 'confirmed_red')}
                      className={styles.blockBtn}
                    >
                      {isId ? 'Konfirmasi Diblokir' : 'Confirm Block'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {isId
            ? `Blokir Aturan R1 Terkunci (${lockedRedPlots.length}) — Tidak Dapat Dibatalkan`
            : `Locked Rule R1 Blocks (${lockedRedPlots.length}) — Non-Overridable`}
        </h2>
        <div className={styles.lockedGrid}>
          {lockedRedPlots.map((plot) => {
            const sc = screensByPlotId[plot.id]!;
            const pres = getStatusPresentation(sc);
            return (
              <article key={plot.id} className={styles.lockedCard}>
                <div className={styles.cardTop}>
                  <strong>
                    {plot.name.startsWith(plot.id) ? plot.name : `${plot.id} · ${plot.name}`}
                  </strong>
                  <span
                    className={styles.badge}
                    style={{
                      color: pres.colorHex,
                      backgroundColor: pres.bgHex,
                      borderColor: pres.borderHex,
                    }}
                  >
                    {isId ? 'Dikunci R1' : 'Locked by R1'}
                  </span>
                </div>
                <p className={styles.lockedReason}>{pres.sentence}</p>
              </article>
            );
          })}
        </div>
      </section>

      {reviews.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            {isId ? 'Riwayat Keputusan Audit' : 'Audit Decision History'}
          </h2>
          <ul className={styles.historyList}>
            {reviews.map((rev, idx) => (
              <li key={`${rev.plotId}-${idx}`} className={styles.historyRow}>
                <strong>{rev.plotId}</strong> &middot; {rev.decision}{' '}
                {isId ? 'oleh' : 'by'} {rev.reviewerName} (
                {formatCheckDate(rev.createdAt)}): &ldquo;{rev.note}&rdquo;
                {rev.evidenceRef ? ` [Ref: ${rev.evidenceRef}]` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
