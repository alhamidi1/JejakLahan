'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  formatCheckDate,
  formatClearancePlainGuidance,
  formatHitSentence,
  formatRulePlainLabel,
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
  imagery?: {
    beforeUrl?: string;
    afterUrl?: string;
    beforeDate?: string;
    afterDate?: string;
  } | null;
  cropLabel?: string;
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
  'A new photo only shows what is on the plot now. It cannot prove what was there in 2020, so it never clears a forest-loss block.';

const LIVE_SCREEN_STAGES = [
  'Checking tree cover loss after 2020 (Hansen/UMD GLAD)…',
  'Checking 2000–2020 forest baseline (Hansen/UMD)…',
  'Checking protected areas & state forest (WDPA / IDN)…',
  'Checking recent disturbance alerts (GLAD-L, GLAD-S2, RADD)…',
] as const;

function isHitSourceUnavailable(hit: RuleHit): boolean {
  const lower = hit.reason.toLowerCase();
  return (
    Boolean(hit.photoUnavailable) ||
    lower.includes('unavailable') ||
    lower.includes('error') ||
    lower.includes('timeout')
  );
}

function isR3DemoUnavailable(hit: RuleHit): boolean {
  return hit.rule === 'R3' && isHitSourceUnavailable(hit);
}

function formatSentenceForDisplay(sentence: string, hasR3DemoUnavailable: boolean): string {
  if (!hasR3DemoUnavailable) return sentence;
  return sentence.replace(
    /R3 source unavailable:\s*protected areas/gi,
    'R3 protected areas not checked in this demo'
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
  imagery,
  cropLabel,
  onScreenUpdated,
  onRestoreCached,
}: EvidencePanelProps) {
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveStageIndex, setLiveStageIndex] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const activePlotIdRef = useRef<string | null>(plot?.id ?? null);
  activePlotIdRef.current = plot?.id ?? null;

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [capturedAt, setCapturedAt] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoResult, setPhotoResult] = useState<PhotoCheckDisplay | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  useEffect(() => {
    setLiveError(null);
    setLiveStageIndex(0);
    setSelectedFile(null);
    setPhotoResult(null);
    setPhotoOpen(false);
  }, [plot?.id]);

  useEffect(() => {
    if (!liveLoading) {
      setLiveStageIndex(0);
      return;
    }
    const interval = setInterval(() => {
      setLiveStageIndex((prev) =>
        prev + 1 < LIVE_SCREEN_STAGES.length ? prev + 1 : prev
      );
    }, 6000);
    return () => clearInterval(interval);
  }, [liveLoading]);

  if (!plot || !screen) {
    return (
      <section className={styles.panel} aria-label="Plot evidence panel">
        <div className={styles.panelBody}>
          <div className={styles.emptyState}>
            <span className={styles.metaBadge}>Demo data</span>
            <h2 className={styles.emptyTitle}>Pick a plot to see its result</h2>
            <p className={styles.emptyCopy}>
              Tap a plot on the map, or choose one from the row above. You will see why it passed
              or failed, can re-run the satellite check, and can add a field photo.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const presentation = getStatusPresentation(screen);
  const effectiveMode = screenMeta?.mode ?? 'cached';
  const showDemoBadge = plot.mock || screenMeta?.mock !== false;
  const unavailableHits = screen.hits.filter(isHitSourceUnavailable);
  const hasUnavailableHit = unavailableHits.length > 0;
  const hasR3DemoHit = screen.hits.some(isR3DemoUnavailable);
  const onlyR3DemoUnavailable =
    hasUnavailableHit && unavailableHits.every(isR3DemoUnavailable);

  async function handleLiveScreen() {
    if (!plot) return;
    const targetPlotId = plot.id;
    setLiveLoading(true);
    setLiveStageIndex(0);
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
        if (activePlotIdRef.current === targetPlotId) {
          setLiveError(
            payload.error || 'The live check did not work. The saved result is still shown.'
          );
        }
        return;
      }

      const updatedResult: ScreenResult = {
        plotId: payload.plotId || targetPlotId,
        status: payload.status,
        hits: payload.hits,
        checkedAt: payload.checkedAt,
      };

      const nextUnavailableHits = updatedResult.hits.filter(isHitSourceUnavailable);
      const nextOnlyR3 =
        nextUnavailableHits.length > 0 && nextUnavailableHits.every(isR3DemoUnavailable);
      const notice = nextOnlyR3
        ? 'Protected areas (R3) are not checked in this demo; flagged for review and never counted as a pass.'
        : nextUnavailableHits.length > 0
          ? 'A data source was not reachable, so this plot needs a manual check. A missing source is never counted as a pass.'
          : payload.cached || payload.mode === 'cached'
            ? 'Saved result shown. The live check did not run.'
            : null;

      onScreenUpdated(targetPlotId, updatedResult, {
        mode: payload.mode ?? 'live',
        cached: payload.cached,
        mock: payload.mock,
        notice,
      });
    } catch {
      if (activePlotIdRef.current === targetPlotId) {
        setLiveError('Could not reach the server. Try again.');
      }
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
          message: json.message || 'Photo check is not available right now.',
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
        message: 'Photo check is not available right now.',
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
      return 'Post-2020 deforestation block remains unchanged: a field photo never clears Rule 1, Rule 2, or Rule 3.';
    }
    if (!isFarmClassName(photoClass)) {
      return 'Plot still needs a document or a field check: field photo does not show a farm.';
    }
    if (hasActiveR3Review) {
      return `Attached to Rule 4 as ${photoClass}, while legal-status review remains open (a photo never clears Rule 3).`;
    }
    return `Attached to Rule 4: confirms cultivated farm land use (${photoClass}); 2020 baseline rules remain governed by satellite records.`;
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
                <span>{presentation.displayLabel}</span>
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
            {showDemoBadge && <span className={styles.metaBadge}>Demo data</span>}
            <span className={styles.metaBadge}>
              {screenMeta?.cached
                ? 'saved result'
                : effectiveMode === 'live'
                  ? 'live check'
                  : 'saved result'}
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
          <p className={styles.verdictGloss}>{presentation.plainGloss}</p>
          <p className={styles.verdictTechnical}>
            {formatSentenceForDisplay(presentation.sentence, hasR3DemoHit)}
          </p>
        </div>

        {liveLoading && (
          <div className={styles.liveProgressBox} role="status" aria-live="polite">
            <strong>{LIVE_SCREEN_STAGES[liveStageIndex]}</strong> The saved result stays visible
            until the live check finishes.
          </div>
        )}

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>What the check found ({screen.hits.length})</h3>
          {screen.hits.length === 0 ? (
            <p className={styles.cleanNote}>
              No problems found. Last checked {formatCheckDate(screen.checkedAt)}.
            </p>
          ) : (
            <ol className={styles.timeline}>
              {screen.hits.map((hit, index) => {
                const guidance = formatClearancePlainGuidance(hit);
                const unavailable = isHitSourceUnavailable(hit);
                const r3Demo = isR3DemoUnavailable(hit);
                return (
                  <li key={`${hit.rule}-${index}`} className={styles.timelineItem}>
                    <div className={styles.timelineRail} aria-hidden="true">
                      <span className={styles.timelineNode}>{hit.rule}</span>
                    </div>

                    <div className={styles.timelineContent}>
                      <div className={styles.hitHeader}>
                        <span className={styles.hitRuleLabel}>{formatRulePlainLabel(hit.rule)}</span>
                        {unavailable && (
                          <span className={styles.unavailableBadge}>
                            {r3Demo ? 'not checked in this demo' : 'source unavailable'}
                          </span>
                        )}
                        {hit.cleared && <span className={styles.clearedBadge}>cleared</span>}
                        <span className={styles.hitDate}>{formatCheckDate(hit.checkedAt)}</span>
                      </div>

                      <p className={styles.hitSentence}>
                        {formatSentenceForDisplay(formatHitSentence(hit), r3Demo)}
                      </p>

                      <dl className={styles.metaGrid}>
                        <div>
                          <dt>Data used</dt>
                          <dd>
                            {hit.source}
                            {hit.version ? ` (${hit.version})` : ''}
                          </dd>
                        </div>
                        {hit.window && (
                          <div>
                            <dt>Period checked</dt>
                            <dd>{hit.window}</dd>
                          </div>
                        )}
                        {typeof hit.hectares === 'number' && (
                          <div>
                            <dt>Area affected</dt>
                            <dd>{hit.hectares} ha</dd>
                          </div>
                        )}
                        {hit.years && hit.years.length > 0 && (
                          <div>
                            <dt>Year of loss</dt>
                            <dd>{hit.years.join(', ')}</dd>
                          </div>
                        )}
                      </dl>

                      {guidance && (
                        <div className={styles.guidanceBox}>
                          <strong>How to clear it:</strong> {guidance}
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
              <span>Land type (reference only)</span>
              <span className={styles.disclosureTag}>
                Background information, not part of the result
              </span>
            </summary>
            <div className={styles.disclosureBody}>
              <p className={styles.sbtnTag}>Background only. This does not affect the result.</p>
              <dl className={styles.metaGrid}>
                <div>
                  <dt>Source</dt>
                  <dd>
                    WRI Natural Lands Map, 2020 ({plot.sbtnCited.source} {plot.sbtnCited.version})
                  </dd>
                </div>
                <div>
                  <dt>Land type</dt>
                  <dd>
                    {plot.sbtnCited.natural
                      ? `Forest in 2020 (${plot.sbtnCited.classification})`
                      : `Farm or plantation in 2020 (${plot.sbtnCited.classification})`}
                  </dd>
                </div>
                <div>
                  <dt>Checked</dt>
                  <dd>{formatCheckDate(plot.sbtnCited.checkedAt)}</dd>
                </div>
              </dl>
              <p className={styles.sbtnNote}>
                Saved background layer. It does not change the result.
              </p>
            </div>
          </details>
        )}

        {imagery?.beforeUrl && imagery?.afterUrl && (
          <details className={styles.disclosure} open>
            <summary className={styles.disclosureSummary}>
              <span>Before / after satellite imagery</span>
              <span className={styles.disclosureTag}>
                {imagery.beforeDate ?? '2021'} vs {imagery.afterDate ?? '2025'}
              </span>
            </summary>
            <div className={styles.disclosureBody}>
              <div className={styles.imageryGrid}>
                <figure className={styles.imageryFigure}>
                  <img
                    src={imagery.beforeUrl}
                    alt={`${plot.name} before (${imagery.beforeDate ?? '2021'})`}
                    className={styles.imageryThumb}
                  />
                  <figcaption>{imagery.beforeDate ?? '27 Jun 2021'} &middot; Canopy baseline</figcaption>
                </figure>
                <figure className={styles.imageryFigure}>
                  <img
                    src={imagery.afterUrl}
                    alt={`${plot.name} after (${imagery.afterDate ?? '2025'})`}
                    className={styles.imageryThumb}
                  />
                  <figcaption>{imagery.afterDate ?? '11 Jul 2025'} &middot; Observed change</figcaption>
                </figure>
              </div>
              {cropLabel && <p className={styles.cropCaption}>Commodity: {cropLabel}</p>}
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
            <span>Add a field photo</span>
            <span className={styles.disclosureTag}>Shows what is growing on the plot now</span>
          </summary>

          <div className={styles.disclosureBody}>
            <div className={styles.warningBox} role="note">
              {BASELINE_PHOTO_WARNING}
            </div>

            <form onSubmit={handlePhotoSubmit} className={styles.photoForm}>
              <label className={styles.fieldLabel}>
                <span>Photo (take one or upload)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className={styles.fileInput}
                />
              </label>

              <label className={styles.fieldLabel}>
                <span>Date the photo was taken (last 30 days)</span>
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
                {photoLoading ? 'Checking the photo…' : 'Check the photo'}
              </button>
            </form>

            {photoResult && (
              <div className={styles.photoResultBox}>
                {photoResult.unavailable || !photoResult.data ? (
                  <div>
                    <strong className={styles.photoUnavailable}>
                      Photo check is not available right now.
                    </strong>
                    <p className={styles.photoSub}>
                      {photoResult.message &&
                      photoResult.message !== 'Photo check is not available right now.'
                        ? photoResult.message
                        : 'No photo evidence attached; Rule 4 remains unchanged.'}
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
            {liveLoading ? 'Checking now…' : 'Re-run the satellite check now'}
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
              Back to saved result
            </button>
          )}
          {(screenMeta?.notice || hasUnavailableHit) && (
            <span className={styles.noticePill}>
              {screenMeta?.notice ||
                (onlyR3DemoUnavailable
                  ? 'R3 not checked in this demo'
                  : 'A data source was not reachable; flagged for manual check')}
            </span>
          )}
        </div>
        {liveError && <p className={styles.errorText}>{liveError}</p>}
      </div>
    </section>
  );
}

export default EvidencePanel;
