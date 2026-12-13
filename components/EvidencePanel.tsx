'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  formatCheckDate,
  formatHitSentence,
  getClearanceGuidance,
  getStatusPresentation,
} from '@/lib/format/status';
import {
  FARM_PHOTO_CLASSES,
  type PhotoClass,
  type Plot,
  type RuleHit,
  type ScreenResult,
} from '@/lib/rules/types';
import styles from './EvidencePanel.module.css';

export interface ScreenMeta {
  mode?: 'live' | 'cached';
  cached?: boolean;
  mock?: boolean;
  notice?: string | null;
}

export interface EvidencePanelProps {
  plot: Plot | null;
  screen: ScreenResult | null;
  screenMeta?: ScreenMeta;
  onScreenUpdated: (plotId: string, updated: ScreenResult, meta: ScreenMeta) => void;
  onRestoreCached?: (plotId: string) => void;
}

interface PhotoCheckDisplay {
  ok: boolean;
  attached: boolean;
  unavailable?: boolean;
  message?: string;
  modelUsed?: string;
  fallbackUsed?: boolean;
  checkedAt?: string;
  data: {
    class: string;
    reason: string;
    visible_evidence: string;
    capturedAt: string;
  } | null;
}

const BASELINE_PHOTO_WARNING =
  'A 2026 field photo records present land use only and says nothing about the 2020 forest baseline.';

function isHitSourceUnavailable(hit: RuleHit): boolean {
  const lower = hit.reason.toLowerCase();
  return (
    Boolean(hit.photoUnavailable) ||
    lower.includes('unavailable') ||
    lower.includes('error') ||
    lower.includes('timeout')
  );
}

function readFileAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not read image file'));
        return;
      }
      const header = result.slice(0, commaIdx);
      const mimeMatch = header.match(/^data:([^;]+);base64$/i);
      resolve({
        base64: result.slice(commaIdx + 1),
        mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });
}

function isFarmClassName(value: string): value is PhotoClass {
  return (FARM_PHOTO_CLASSES as readonly string[]).includes(value);
}

export function EvidencePanel({
  plot,
  screen,
  screenMeta,
  onScreenUpdated,
  onRestoreCached,
}: EvidencePanelProps) {
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [capturedAt, setCapturedAt] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoResult, setPhotoResult] = useState<PhotoCheckDisplay | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  useEffect(() => {
    setLiveError(null);
    setSelectedFile(null);
    setPhotoResult(null);
    setPhotoOpen(false);
  }, [plot?.id]);

  if (!plot || !screen) {
    return (
      <section className={styles.panel} aria-label="Plot evidence panel">
        <div className={styles.panelBody}>
          <div className={styles.emptyState}>
            <span className={styles.metaBadge}>demo data</span>
            <h2 className={styles.emptyTitle}>Select a plot to inspect evidence</h2>
            <p className={styles.emptyCopy}>
              Tap a polygon on the satellite imagery or choose a plot in the bar above to inspect
              R1&ndash;R5 evidence, run live satellite screening, or check a field photo.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const presentation = getStatusPresentation(screen);
  const effectiveMode = screenMeta?.mode ?? 'cached';
  const showDemoBadge = plot.mock || screenMeta?.mock !== false;
  const hasUnavailableHit = screen.hits.some(isHitSourceUnavailable);

  async function handleLiveScreen() {
    if (!plot) return;
    setLiveLoading(true);
    setLiveError(null);

    try {
      const response = await fetch('/api/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId: plot.id,
          plotName: plot.name,
          geometry: plot.geometry,
          areaHa: plot.areaHa,
          hasFarmRecord: plot.hasFarmRecord,
          mode: 'live',
        }),
      });

      const payload = (await response.json()) as {
        plotId?: string;
        status?: ScreenResult['status'];
        hits?: RuleHit[];
        checkedAt?: string;
        mode?: 'live' | 'cached';
        cached?: boolean;
        mock?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.status || !Array.isArray(payload.hits) || !payload.checkedAt) {
        setLiveError(payload.error || 'Live screening failed; previous evidence preserved.');
        return;
      }

      const updatedResult: ScreenResult = {
        plotId: payload.plotId || plot.id,
        status: payload.status,
        hits: payload.hits,
        checkedAt: payload.checkedAt,
      };

      const hitUnavailable = updatedResult.hits.some(isHitSourceUnavailable);
      const notice = hitUnavailable
        ? 'source unavailable (live key unset or upstream error); flagged for review, never treated as a pass.'
        : payload.cached || payload.mode === 'cached'
          ? 'cached result returned'
          : null;

      onScreenUpdated(plot.id, updatedResult, {
        mode: payload.mode ?? 'live',
        cached: payload.cached,
        mock: payload.mock,
        notice,
      });
    } catch {
      setLiveError('Network error while contacting /api/screen.');
    } finally {
      setLiveLoading(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPhotoResult(null);
    if (file) {
      setPhotoOpen(true);
    }
  }

  async function handlePhotoSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!plot || !selectedFile) return;

    setPhotoLoading(true);
    setPhotoOpen(true);
    try {
      const { base64, mimeType } = await readFileAsBase64(selectedFile);
      const uploadedAt = new Date().toISOString().slice(0, 10);

      const response = await fetch('/api/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId: plot.id,
          imageBase64: base64,
          mimeType,
          capturedAt,
          uploadedAt,
        }),
      });

      const json = (await response.json()) as {
        ok?: boolean;
        attached?: boolean;
        unavailable?: boolean;
        message?: string;
        modelUsed?: string;
        fallbackUsed?: boolean;
        checkedAt?: string;
        data?: {
          class: string;
          reason: string;
          visible_evidence: string;
          capturedAt: string;
        } | null;
        photo?: {
          class: string;
          reason: string;
          visible_evidence: string;
          capturedAt: string;
        } | null;
      };

      const extracted = json.data ?? json.photo ?? null;

      if (!response.ok || !json.ok || json.unavailable || !extracted) {
        setPhotoResult({
          ok: false,
          attached: false,
          unavailable: true,
          message: json.message || 'photo check unavailable',
          modelUsed: json.modelUsed,
          fallbackUsed: json.fallbackUsed,
          checkedAt: json.checkedAt,
          data: null,
        });
        return;
      }

      setPhotoResult({
        ok: true,
        attached: Boolean(json.attached),
        unavailable: false,
        message: json.message,
        modelUsed: json.modelUsed,
        fallbackUsed: json.fallbackUsed,
        checkedAt: json.checkedAt,
        data: extracted,
      });
    } catch {
      setPhotoResult({
        ok: false,
        attached: false,
        unavailable: true,
        message: 'photo check unavailable',
        data: null,
      });
    } finally {
      setPhotoLoading(false);
    }
  }

  function renderPhotoRuleEffect(photoClass: string): string {
    const hasActiveR1Block = screen!.hits.some(
      (h) => h.rule === 'R1' && !h.cleared && !isHitSourceUnavailable(h)
    );
    const hasActiveR3Review = screen!.hits.some((h) => h.rule === 'R3' && !h.cleared);

    if (hasActiveR1Block || presentation.badgeLabel === 'Blocked') {
      return 'R1 post-2020 deforestation block remains unchanged: a field photo never clears R1, R2, or R3.';
    }
    if (!isFarmClassName(photoClass)) {
      return 'R4 remains Review required: field photo does not show a farm.';
    }
    if (hasActiveR3Review) {
      return `Attached to R4 as ${photoClass}, while R3 legal-status review remains open (a photo never clears R3).`;
    }
    return `Attached to R4: confirms cultivated farm land use (${photoClass}); R1 and R2 baseline rules remain governed by satellite records.`;
  }

  return (
    <section className={styles.panel} aria-label={`Evidence for ${plot.name}`}>
      <div className={styles.panelBody}>
        <div className={styles.header}>
          <div className={styles.headerMain}>
            <div className={styles.titleRow}>
              <span className={styles.plotId}>{plot.id}</span>
              <span
                className={styles.statusBadge}
                style={{
                  color: presentation.colorHex,
                  backgroundColor: presentation.bgHex,
                  borderColor: presentation.borderHex,
                }}
              >
                <span aria-hidden="true">{presentation.symbol}</span>
                <span>{presentation.badgeLabel}</span>
              </span>
            </div>
            <h2 className={styles.plotTitle}>{plot.name}</h2>
            <p className={styles.plotMeta}>
              {plot.farmName} &middot;{' '}
              <span className={styles.tabular}>{plot.areaHa.toFixed(4)} ha</span> &middot; Checked{' '}
              {formatCheckDate(screen.checkedAt)}
            </p>
          </div>

          <div className={styles.badgeRow}>
            {showDemoBadge && <span className={styles.metaBadge}>demo data</span>}
            <span className={styles.metaBadge}>
              {screenMeta?.cached ? 'cached' : effectiveMode}
            </span>
          </div>
        </div>

        <div
          className={styles.verdictQuote}
          style={{
            borderLeftColor: presentation.colorHex,
            backgroundColor: presentation.bgHex,
            color: presentation.colorHex,
          }}
          role="status"
        >
          {presentation.sentence}
        </div>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Rule timeline ({screen.hits.length})</h3>
          {screen.hits.length === 0 ? (
            <p className={styles.cleanNote}>
              No blocking or review rules fired across R1&ndash;R5. Check date:{' '}
              {formatCheckDate(screen.checkedAt)}.
            </p>
          ) : (
            <ol className={styles.timeline}>
              {screen.hits.map((hit, index) => {
                const guidance = getClearanceGuidance(hit);
                const unavailable = isHitSourceUnavailable(hit);
                return (
                  <li key={`${hit.rule}-${index}`} className={styles.timelineItem}>
                    <div className={styles.timelineRail} aria-hidden="true">
                      <span className={styles.timelineNode}>{hit.rule}</span>
                    </div>

                    <div className={styles.timelineContent}>
                      <div className={styles.hitHeader}>
                        {unavailable && (
                          <span className={styles.unavailableBadge}>source unavailable</span>
                        )}
                        {hit.cleared && <span className={styles.clearedBadge}>cleared</span>}
                        <span className={styles.hitDate}>{formatCheckDate(hit.checkedAt)}</span>
                      </div>

                      <p className={styles.hitSentence}>{formatHitSentence(hit)}</p>

                      <dl className={styles.metaGrid}>
                        <div>
                          <dt>Source</dt>
                          <dd>
                            {hit.source}
                            {hit.version ? ` (${hit.version})` : ''}
                          </dd>
                        </div>
                        {hit.window && (
                          <div>
                            <dt>Window</dt>
                            <dd>{hit.window}</dd>
                          </div>
                        )}
                        {typeof hit.hectares === 'number' && (
                          <div>
                            <dt>Hectares</dt>
                            <dd>{hit.hectares} ha</dd>
                          </div>
                        )}
                        {hit.years && hit.years.length > 0 && (
                          <div>
                            <dt>Years</dt>
                            <dd>{hit.years.join(', ')}</dd>
                          </div>
                        )}
                      </dl>

                      {guidance && (
                        <div className={styles.guidanceBox}>
                          <strong>What clears this:</strong> {guidance}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {plot.sbtnCited && (
          <details className={styles.disclosure}>
            <summary className={styles.disclosureSummary}>
              <span>SBTN Natural Lands v1.1</span>
              <span className={styles.disclosureTag}>Cited reference layer</span>
            </summary>
            <div className={styles.disclosureBody}>
              <p className={styles.sbtnTag}>Cited reference layer only — not a rule input</p>
              <dl className={styles.metaGrid}>
                <div>
                  <dt>Dataset</dt>
                  <dd>
                    {plot.sbtnCited.source} {plot.sbtnCited.version}
                  </dd>
                </div>
                <div>
                  <dt>Classification</dt>
                  <dd>
                    {plot.sbtnCited.classification} (
                    {plot.sbtnCited.natural ? 'Natural land' : 'Non-natural land'})
                  </dd>
                </div>
                <div>
                  <dt>Checked</dt>
                  <dd>{formatCheckDate(plot.sbtnCited.checkedAt)}</dd>
                </div>
              </dl>
              <p className={styles.sbtnNote}>{plot.sbtnCited.note}</p>
            </div>
          </details>
        )}

        <details
          className={styles.disclosure}
          open={photoOpen}
          onToggle={(e) => {
            const next = e.currentTarget.open;
            if (next !== photoOpen) setPhotoOpen(next);
          }}
        >
          <summary className={styles.disclosureSummary}>
            <span>Field Photo Check (R5 &rarr; R4)</span>
            <span className={styles.disclosureTag}>Land-use evidence</span>
          </summary>

          <div className={styles.disclosureBody}>
            <div className={styles.warningBox} role="note">
              <strong>Important:</strong> {BASELINE_PHOTO_WARNING} Never alters R1, R2, or R3.
            </div>

            <form onSubmit={handlePhotoSubmit} className={styles.photoForm}>
              <label className={styles.fieldLabel}>
                <span>Field photo (camera or upload)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className={styles.fileInput}
                />
              </label>

              <label className={styles.fieldLabel}>
                <span>Capture date (within 30 days)</span>
                <input
                  type="date"
                  value={capturedAt}
                  onChange={(e) => setCapturedAt(e.target.value)}
                  className={styles.dateInput}
                  required
                />
              </label>

              <button
                type="submit"
                className={styles.secondaryButton}
                disabled={!selectedFile || photoLoading}
              >
                {photoLoading ? 'Checking photo…' : 'Check field photo'}
              </button>
            </form>

            {photoResult && (
              <div className={styles.photoResultBox}>
                {photoResult.unavailable || !photoResult.data ? (
                  <div>
                    <strong className={styles.photoUnavailable}>photo check unavailable</strong>
                    <p className={styles.photoSub}>
                      {photoResult.message && photoResult.message !== 'photo check unavailable'
                        ? photoResult.message
                        : 'No photo evidence attached; R4 remains unchanged.'}
                    </p>
                  </div>
                ) : (
                  <div className={styles.photoDetails}>
                    <div className={styles.photoHeaderRow}>
                      <span className={styles.photoClassBadge}>{photoResult.data.class}</span>
                      <span className={styles.hitDate}>
                        Captured {formatCheckDate(photoResult.data.capturedAt)}
                      </span>
                    </div>
                    <p className={styles.photoField}>
                      <strong>Reason:</strong> {photoResult.data.reason}
                    </p>
                    <p className={styles.photoField}>
                      <strong>Visible evidence:</strong> {photoResult.data.visible_evidence}
                    </p>
                    <p className={styles.photoEffect}>
                      {renderPhotoRuleEffect(photoResult.data.class)}
                    </p>
                    {photoResult.modelUsed && (
                      <p className={styles.photoModelMeta}>
                        Model: {photoResult.modelUsed}
                        {photoResult.fallbackUsed ? ' (fallback)' : ''}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </details>
      </div>

      <div className={styles.stickyFooter}>
        <div className={styles.actionsRow}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={handleLiveScreen}
            disabled={liveLoading}
          >
            {liveLoading ? 'Screening live…' : 'Screen live'}
          </button>
          {effectiveMode === 'live' && onRestoreCached && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => {
                setLiveError(null);
                onRestoreCached(plot.id);
              }}
            >
              Restore cached
            </button>
          )}
          {(screenMeta?.notice || hasUnavailableHit) && (
            <span className={styles.noticePill}>
              {screenMeta?.notice || 'source unavailable'}
            </span>
          )}
        </div>
        {liveError && <p className={styles.errorText}>{liveError}</p>}
      </div>
    </section>
  );
}

export default EvidencePanel;
