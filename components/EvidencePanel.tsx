'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import CameraCaptureModal from '@/components/CameraCaptureModal';
import { compressImageFile, localIsoDate } from '@/lib/client/image';
import {
  formatCheckDate,
  formatClearancePlainGuidance,
  getStatusPresentation,
  getStatusStyle,
  isStatusBlocked,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import {
  FARM_PHOTO_CLASSES,
  type PhotoClass,
  type Plot,
  type PlotStatus,
  type RuleHit,
  type RuleId,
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
  'A recent photo only shows what is on the plot today. It cannot prove what was there in 2020 and never overrides post-2020 forest loss.';

const LIVE_SCREEN_STAGES = [
  'Checking forest loss after 2020 (Hansen/UMD GLAD)…',
  'Checking 2020 canopy baseline (Hansen/UMD)…',
  'Checking protected areas & state forest (WDPA / IDN)…',
  'Checking recent satellite alerts (GLAD-L, GLAD-S2, RADD)…',
] as const;

const CLEAN_RULE_TITLES: Record<RuleId, string> = {
  R1: 'Forest loss after 2020',
  R2: '2020 forest baseline',
  R3: 'Legal right to farm',
  R4: 'Farm record & recent alerts',
  R5: 'Field photo check',
};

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

function getHitStatusLabel(status: PlotStatus, cleared?: boolean, r3Demo?: boolean): string {
  if (cleared) return '✓ Cleared';
  if (r3Demo) return '! Not checked';
  if (isStatusReady(status)) return '✓ Passed';
  if (isStatusBlocked(status)) return '× Failed';
  return '! Needs review';
}

function formatPlainHitReason(hit: RuleHit, r3Demo: boolean): string {
  if (r3Demo) {
    return 'Protected-area overlap was not checked automatically in this demo.';
  }
  if (isHitSourceUnavailable(hit)) {
    return 'This satellite dataset could not be reached, so the plot stays in review.';
  }
  if (hit.rule === 'R1' && isStatusBlocked(hit.status)) {
    const ha = typeof hit.hectares === 'number' ? `${hit.hectares} ha of` : 'Post-2020';
    const yrs = hit.years && hit.years.length > 0 ? ` in ${hit.years.join(', ')}` : '';
    return `Satellite records show ${ha} tree-cover loss${yrs} after 31 Dec 2020.`;
  }
  if (hit.rule === 'R1' && isStatusReady(hit.status)) {
    return 'No tree-cover loss detected after the 31 Dec 2020 cutoff.';
  }
  if (hit.rule === 'R2' && isStatusReady(hit.status)) {
    return 'Land was already non-forest or cultivated before 31 Dec 2020.';
  }
  if (hit.rule === 'R3' && isStatusReady(hit.status)) {
    return 'No overlap found with protected areas or state forest land.';
  }
  if (hit.rule === 'R4' && isStatusReady(hit.status)) {
    return 'Registered farm record present with no unexplained disturbance alerts.';
  }
  return hit.reason.charAt(0).toUpperCase() + hit.reason.slice(1) + '.';
}

function getExportImpactCopy(status: PlotStatus): string {
  if (isStatusReady(status)) {
    return 'Export impact: Eligible to join EU export lots and buyer QR passports.';
  }
  if (isStatusBlocked(status)) {
    return 'Export impact: Automatically blocks any export lot that includes this plot.';
  }
  return 'Export impact: Held from export until the open review item below is resolved.';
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
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturedAt, setCapturedAt] = useState<string>(() => localIsoDate());
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoResult, setPhotoResult] = useState<PhotoCheckDisplay | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  useEffect(() => {
    setLiveError(null);
    setLiveStageIndex(0);
    setSelectedFile(null);
    setPhotoPreviewUrl(null);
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
            <span className={styles.metaBadge}>Plot Inspector</span>
            <h2 className={styles.emptyTitle}>Select a plot to view its EUDR check</h2>
            <p className={styles.emptyCopy}>
              Click any plot chip above or polygon on the satellite map to view why it is ready,
              under review, or blocked, or to run a live satellite check.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const presentation = getStatusPresentation(screen);
  const effectiveMode = screenMeta?.mode ?? 'cached';
  const isSamplePlot = Boolean(screenMeta?.mock || cropLabel?.toLowerCase().includes('sample'));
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
            payload.error || 'The live satellite check did not succeed. Showing the saved check.'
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
        ? 'Protected areas (R3) are not checked automatically in this demo.'
        : nextUnavailableHits.length > 0
          ? 'One satellite source could not be reached; held for manual check.'
          : payload.mode === 'cached'
            ? 'Showing saved snapshot check.'
            : payload.cached
              ? 'Showing 24h cached live satellite check.'
              : null;

      onScreenUpdated(targetPlotId, updatedResult, {
        mode: payload.mode ?? 'live',
        cached: payload.cached,
        mock: payload.mock ?? isSamplePlot,
        notice,
      });
    } catch {
      if (activePlotIdRef.current === targetPlotId) {
        setLiveError('Could not reach the screening server. Try again.');
      }
    } finally {
      setLiveLoading(false);
    }
  }

  function selectPhotoFile(file: File | null) {
    setSelectedFile(file);
    setPhotoResult(null);
    if (!file) {
      setPhotoPreviewUrl(null);
      return;
    }
    setPhotoOpen(true);
    void compressImageFile(file, 480, 0.75)
      .then((c) => setPhotoPreviewUrl(c.previewUrl))
      .catch(() => undefined);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    selectPhotoFile(file);
  }

  async function handlePhotoSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!plot || !selectedFile) return;

    setPhotoLoading(true);
    setPhotoOpen(true);
    try {
      const compressed = await compressImageFile(selectedFile);
      setPhotoPreviewUrl(compressed.previewUrl);
      const uploadedAt = localIsoDate();

      const response = await fetch('/api/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId: plot.id,
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          capturedAt,
          uploadedAt,
        }),
      });

      const json = (await response.json().catch(() => null)) as {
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
      } | null;

      if (!response.ok || !json) {
        setPhotoResult({
          ok: false,
          attached: false,
          unavailable: true,
          message: `Photo check failed (HTTP ${response.status}).`,
          data: null,
        });
        return;
      }

      const extracted = json.data ?? json.photo ?? null;

      if (!response.ok || !json.ok || json.unavailable || !extracted) {
        setPhotoResult({
          ok: false,
          attached: false,
          unavailable: true,
          message: json.message || 'Photo check is unavailable right now.',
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
        message: 'Photo check is unavailable right now.',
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

    if (hasActiveR1Block || isStatusBlocked(screen!.status)) {
      return 'Post-2020 forest loss block remains unchanged: a field photo never clears Rule 1.';
    }
    if (!isFarmClassName(photoClass)) {
      return 'Held for review: uploaded photo does not clearly show coffee or cocoa.';
    }
    if (hasActiveR3Review) {
      return `Attached to Rule 4 (${photoClass}). Legal land-right review (Rule 3) remains open.`;
    }
    return `Attached to Rule 4: confirms active farm cover (${photoClass}).`;
  }

  return (
    <section className={styles.panel} aria-label={`Evidence for ${plot.name}`}>
      <div className={styles.panelBody}>
        {/* TOP HEADER & STATUS */}
        <div className={styles.headerRow}>
          <div className={styles.badgeGroup}>
            <span className={styles.plotIdBadge}>{plot.id}</span>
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

          <div className={styles.tagGroup}>
            {isSamplePlot ? (
              <span className={styles.samplePill}>Sample plot</span>
            ) : (
              <span className={styles.realPill}>Ground-truth plot</span>
            )}
            <span className={effectiveMode === 'live' && !screenMeta?.cached ? styles.liveTag : styles.cachedTag}>
              {screenMeta?.cached || effectiveMode !== 'live' ? 'Saved check' : 'Live check'}
            </span>
          </div>
        </div>

        <div>
          <h2 className={styles.plotTitle}>{plot.name}</h2>
          {cropLabel && <p className={styles.cropLine}>{cropLabel}</p>}
        </div>

        {/* CLEAN 3-METRIC SUMMARY STRIP */}
        <div className={styles.factsStrip}>
          <div className={styles.factCell}>
            <span>Plot area</span>
            <strong className={styles.tabular}>{plot.areaHa.toFixed(2)} ha</strong>
          </div>
          <div className={styles.factCell}>
            <span>Cooperative</span>
            <strong>{plot.farmName}</strong>
          </div>
          <div className={styles.factCell}>
            <span>Last checked</span>
            <strong>{formatCheckDate(screen.checkedAt)}</strong>
          </div>
        </div>

        {/* PLAIN-ENGLISH DECISION CARD */}
        <div
          className={styles.summaryBox}
          style={{
            borderColor: presentation.borderHex,
            borderLeftColor: presentation.colorHex,
            backgroundColor: presentation.bgHex,
          }}
          role="status"
        >
          <p className={styles.plainGloss} style={{ color: presentation.colorHex }}>
            {presentation.plainGloss}
          </p>
          <p className={styles.exportImpact}>{getExportImpactCopy(screen.status)}</p>
        </div>

        {liveLoading && (
          <div className={styles.progressStrip} role="status" aria-live="polite">
            <span className={styles.progressSpinner} aria-hidden="true" />
            <span>
              <strong>{LIVE_SCREEN_STAGES[liveStageIndex]}</strong> Keeping saved verdict visible
              until complete.
            </span>
          </div>
        )}

        {/* SCANNABLE CHECKLIST OF RULES */}
        <div className={styles.subSection}>
          <h3 className={styles.sectionHeading}>
            Screening breakdown ({screen.hits.length} checks)
          </h3>
          {screen.hits.length === 0 ? (
            <p className={styles.cleanNote}>
              No risk signals triggered as of {formatCheckDate(screen.checkedAt)}.
            </p>
          ) : (
            <ul className={styles.timelineList}>
              {screen.hits.map((hit, index) => {
                const guidance = formatClearancePlainGuidance(hit);
                const unavailable = isHitSourceUnavailable(hit);
                const r3Demo = isR3DemoUnavailable(hit);
                const hitStyle = getStatusStyle(hit.status);

                return (
                  <li key={`${hit.rule}-${index}`} className={styles.timelineItem}>
                    <div className={styles.hitTop}>
                      <span className={styles.ruleCodePill}>{hit.rule}</span>
                      <span className={styles.rulePill}>{CLEAN_RULE_TITLES[hit.rule]}</span>
                      <span
                        className={styles.hitBadge}
                        style={{
                          color: hitStyle.colorHex,
                          backgroundColor: hitStyle.bgHex,
                          borderColor: hitStyle.borderHex,
                        }}
                      >
                        {getHitStatusLabel(hit.status, hit.cleared, r3Demo)}
                      </span>
                    </div>

                    <p className={styles.hitSentence}>{formatPlainHitReason(hit, r3Demo)}</p>

                    <p className={styles.hitSource}>
                      Source: {hit.source}
                      {hit.version ? ` ${hit.version}` : ''} &middot; Checked{' '}
                      {formatCheckDate(hit.checkedAt)}
                      {hit.window ? ` (${hit.window})` : ''}
                    </p>

                    {guidance && (
                      <div className={styles.guidanceBox}>
                        <strong>Next step to clear:</strong> {guidance}
                      </div>
                    )}
                    {unavailable && !guidance && (
                      <p className={styles.hitSource}>Flagged for review — missing sources never pass.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* BEFORE / AFTER IMAGERY FOR BENCHMARKS (R01 / R02) */}
        {imagery?.beforeUrl && imagery?.afterUrl && (
          <details className={styles.disclosure} open>
            <summary className={styles.disclosureSummary}>
              <span>Dated satellite comparison</span>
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
                  <figcaption>{imagery.beforeDate ?? '27 Jun 2021'} &middot; Before</figcaption>
                </figure>
                <figure className={styles.imageryFigure}>
                  <img
                    src={imagery.afterUrl}
                    alt={`${plot.name} after (${imagery.afterDate ?? '2025'})`}
                    className={styles.imageryThumb}
                  />
                  <figcaption>{imagery.afterDate ?? '11 Jul 2025'} &middot; After</figcaption>
                </figure>
              </div>
            </div>
          </details>
        )}

        {/* COLLAPSIBLE TECHNICAL AUDIT DETAILS & SBTN REFERENCE */}
        <details className={styles.disclosure}>
          <summary className={styles.disclosureSummary}>
            <span>Technical audit log &amp; land-cover layer</span>
            <span className={styles.disclosureTag}>For EUDR auditors</span>
          </summary>
          <div className={styles.disclosureBody}>
            <p className={styles.verdictSentence}>
              {formatSentenceForDisplay(presentation.sentence, hasR3DemoHit)}
            </p>
            {plot.sbtnCited && (
              <dl className={styles.metaGrid}>
                <div>
                  <dt>Background reference (not a rule input)</dt>
                  <dd>
                    {plot.sbtnCited.source} {plot.sbtnCited.version} &middot;{' '}
                    {plot.sbtnCited.natural
                      ? `Natural forest (${plot.sbtnCited.classification})`
                      : `Cultivated / non-natural (${plot.sbtnCited.classification})`}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </details>

        {/* COLLAPSIBLE FIELD PHOTO CHECK (RULE 5) */}
        <details
          className={styles.disclosure}
          open={photoOpen}
          onToggle={(e) => {
            const next = e.currentTarget.open;
            if (next !== photoOpen) setPhotoOpen(next);
          }}
        >
          <summary className={styles.disclosureSummary}>
            <span>Add a field photo (Rule 5)</span>
            <span className={styles.disclosureTag}>Confirms current crop cover</span>
          </summary>

          <div className={styles.disclosureBody}>
            <div className={styles.warningBox} role="note">
              {BASELINE_PHOTO_WARNING}
            </div>

            <form onSubmit={handlePhotoSubmit} className={styles.photoForm}>
              <div className={styles.photoSourceRow}>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className={styles.cameraButton}
                >
                  Take Photo (Camera)
                </button>
                <label className={styles.uploadButton}>
                  <span>Upload photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className={styles.hiddenFileInput}
                  />
                </label>
              </div>

              {photoPreviewUrl && (
                <div className={styles.photoPreviewStrip}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoPreviewUrl}
                    alt="Selected field photo"
                    className={styles.photoPreviewThumb}
                  />
                  <div className={styles.photoPreviewInfo}>
                    <span className={styles.photoPreviewName}>
                      {selectedFile?.name || 'Camera capture'}
                    </span>
                    <button
                      type="button"
                      onClick={() => selectPhotoFile(null)}
                      className={styles.clearPhotoBtn}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )}

              <label className={styles.fieldLabel}>
                <span>Date taken (within 30 days)</span>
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
                {photoLoading ? 'Checking photo…' : 'Analyze field photo'}
              </button>
            </form>

            {photoResult && (
              <div className={styles.photoResultBox}>
                {photoResult.unavailable || !photoResult.data ? (
                  <div>
                    <strong className={styles.photoUnavailable}>
                      Photo check is unavailable right now.
                    </strong>
                    <p className={styles.photoSub}>
                      {photoResult.message &&
                      photoResult.message !== 'Photo check is unavailable right now.'
                        ? photoResult.message
                        : 'No photo attached; screening remains unchanged.'}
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
                      <strong>Observed:</strong> {photoResult.data.visible_evidence}
                    </p>
                    <p className={styles.photoEffect}>
                      {renderPhotoRuleEffect(photoResult.data.class)}
                    </p>
                    {photoResult.modelUsed && (
                      <p className={styles.photoModelMeta}>Model: {photoResult.modelUsed}</p>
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
            {liveLoading ? 'Checking satellite data…' : 'Re-check live satellite data'}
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
              Restore saved check
            </button>
          )}
        </div>
        {(screenMeta?.notice || hasUnavailableHit) && (
          <span className={styles.noticePill}>
            {screenMeta?.notice ||
              (onlyR3DemoUnavailable
                ? 'Protected areas (R3) are not checked automatically in this demo.'
                : 'A data source was unreachable; flagged for review.')}
          </span>
        )}
        {liveError && <p className={styles.errorText}>{liveError}</p>}
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => selectPhotoFile(file)}
      />
    </section>
  );
}

export default EvidencePanel;
