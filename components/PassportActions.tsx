'use client';

import { useState } from 'react';
import styles from '../app/passport/[lotId]/passport.module.css';

interface PassportActionsProps {
  lotId: string;
  isReady: boolean;
  passportUrl: string;
  hash: string;
  blockingIds: string[];
}

export default function PassportActions({
  lotId,
  isReady,
  passportUrl,
  hash,
  blockingIds,
}: PassportActionsProps) {
  const [downloading, setDownloading] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleDownloadGeoJson() {
    if (!isReady) {
      setFeedback({
        ok: false,
        text: `Export refused: blocked by ${blockingIds.join(', ') || 'an unresolved plot'}.`,
      });
      return;
    }

    setDownloading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/export?lotId=${encodeURIComponent(lotId)}`);
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: string;
          blockingPlotIds?: string[];
        } | null;
        setFeedback({
          ok: false,
          text:
            err?.blockingPlotIds && err.blockingPlotIds.length > 0
              ? `Blocked by ${err.blockingPlotIds.join(', ')}. EU GeoJSON export refused.`
              : err?.error ?? `Could not export GeoJSON (HTTP ${res.status}).`,
        });
        return;
      }

      const geojsonText = await res.text();
      const parsed = JSON.parse(geojsonText) as { features?: unknown[] };
      const count = parsed.features?.length ?? 0;

      const blob = new Blob([geojsonText], { type: 'application/geo+json;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${lotId}.geojson`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);

      setFeedback({
        ok: true,
        text: `Downloaded ${lotId}.geojson (${count} EU TRACES features).`,
      });
    } catch {
      setFeedback({
        ok: false,
        text: 'Unable to reach the GeoJSON export service.',
      });
    } finally {
      setDownloading(false);
    }
  }

  async function handleCopyHash() {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      setFeedback({ ok: false, text: 'Clipboard unavailable in this browser.' });
    }
  }

  async function handleCopyLink() {
    try {
      const urlToCopy =
        typeof window !== 'undefined' && passportUrl.startsWith('/')
          ? `${window.location.origin}${passportUrl}`
          : passportUrl;
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setFeedback({ ok: false, text: 'Clipboard unavailable in this browser.' });
    }
  }

  return (
    <div className={`${styles.actionsWrap} no-print`}>
      <div className={styles.actionButtons}>
        <button
          type="button"
          onClick={handleDownloadGeoJson}
          disabled={!isReady || downloading}
          title={
            isReady
              ? `Download EU-shaped GeoJSON for ${lotId}`
              : `Export disabled while blocked by ${blockingIds.join(', ') || 'a plot'}`
          }
          className={isReady ? styles.exportBtn : styles.exportBtnBlocked}
        >
          {downloading
            ? 'Building EU GeoJSON…'
            : isReady
              ? 'Download EU GeoJSON'
              : 'Export Blocked'}
        </button>

        <button type="button" onClick={handleCopyHash} className={styles.secondaryActionBtn}>
          {copiedHash ? 'Copied hash ✓' : 'Copy SHA-256'}
        </button>

        <button type="button" onClick={handleCopyLink} className={styles.secondaryActionBtn}>
          {copiedLink ? 'Copied link ✓' : 'Copy Passport Link'}
        </button>
      </div>

      {feedback && (
        <p className={feedback.ok ? styles.actionFeedbackOk : styles.actionFeedbackErr} role="status">
          {feedback.text}
        </p>
      )}
    </div>
  );
}
