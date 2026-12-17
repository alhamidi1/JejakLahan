'use client';

import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import CameraCaptureModal from '@/components/CameraCaptureModal';
import { useLanguage } from '@/components/LanguageProvider';
import { MapView } from '@/components/MapView';
import { compressImageFile, localIsoDate } from '@/lib/client/image';
import type { CropType, RealPlot, SeedFarm } from '@/lib/data/seed';
import { getStatusLabelByLang, getStatusStyle } from '@/lib/format/status';
import { computePolygonAreaHa, roundCoord } from '@/lib/geo/area';
import type { GeoJsonGeometry, PlotStatus, ScreenResult } from '@/lib/rules/types';
import styles from '../app/mapper/mapper.module.css';

function parseCoordinateLines(raw: string): Array<[number, number]> {
  const lines = raw
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean);
  const pts: Array<[number, number]> = [];
  for (const line of lines) {
    const parts = line.split(/[,\s]+/).map((p) => Number(p.trim()));
    if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) continue;
    const [a, b] = parts;
    // Accept either "lat, lon" (Indonesian field convention: -9..6, 95..141) or "lon, lat"
    if (Math.abs(a) <= 15 && b >= 90 && b <= 145) {
      pts.push([roundCoord(b, 6), roundCoord(a, 6)]);
    } else {
      pts.push([roundCoord(a, 6), roundCoord(b, 6)]);
    }
  }
  return pts;
}

export default function MapperClient({
  farms,
  existingPlots,
  initialScreens,
}: {
  farms: SeedFarm[];
  existingPlots: RealPlot[];
  initialScreens: Record<string, ScreenResult>;
}) {
  const { lang } = useLanguage();
  const [captureMode, setCaptureMode] = useState<'draw' | 'coords'>('coords');
  const [draftCorners, setDraftCorners] = useState<Array<[number, number]>>([]);
  const [coordsText, setCoordsText] = useState<string>(
    '-8.232150, 115.325410\n-8.232150, 115.326520\n-8.231210, 115.326520\n-8.231210, 115.325410'
  );
  const [singlePointAreaHa, setSinglePointAreaHa] = useState<number>(1.8);

  const [plotName, setPlotName] = useState('Kintamani North Ridge #04');
  const [farmerName, setFarmerName] = useState('');
  const [farmerPhone, setFarmerPhone] = useState('');
  const [crop, setCrop] = useState<CropType>('coffee');
  const [farmId, setFarmId] = useState(farms[1]?.id ?? farms[0]?.id ?? 'FARM-KINTAMANI');
  const [plantingYear, setPlantingYear] = useState<number>(2017);
  const [consentSigned, setConsentSigned] = useState<boolean>(false);

  const [photoChecking, setPhotoChecking] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null);
  const [photoResult, setPhotoResult] = useState<{
    class: string;
    reason: string;
    visible_evidence: string;
  } | null>(null);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    farmerId: string;
    plotId: string;
    areaHa: number;
    yieldCapKg: number;
    status: PlotStatus;
    headlineSentence: string;
    qrSvg: string;
  } | null>(null);

  const parsedCoordPoints = useMemo(() => parseCoordinateLines(coordsText), [coordsText]);
  const activePoints = captureMode === 'draw' ? draftCorners : parsedCoordPoints;

  const computedAreaHa = useMemo(() => {
    if (activePoints.length >= 3) {
      return Number(computePolygonAreaHa([...activePoints, activePoints[0]]).toFixed(4));
    }
    if (activePoints.length === 1) {
      return singlePointAreaHa;
    }
    return 0;
  }, [activePoints, singlePointAreaHa]);

  const mapPreviewPlots = useMemo(
    () =>
      existingPlots.slice(0, 8).map((p) => ({
        id: p.id,
        name: p.name,
        farmId: p.farmId,
        farmName: p.farmName,
        areaHa: p.areaHa,
        geometry: p.geometry,
        mock: true as const,
      })),
    [existingPlots]
  );

  function handleUseMyGps() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported on this browser; paste 6-decimal GPS coordinates instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lon = roundCoord(pos.coords.longitude, 6);
        const lat = roundCoord(pos.coords.latitude, 6);
        if (captureMode === 'draw') {
          setDraftCorners((prev) => [...prev, [lon, lat]]);
        } else {
          setCoordsText(`${lat.toFixed(6)}, ${lon.toFixed(6)}`);
        }
      },
      () => {
        setError('Could not read GPS location. Tap corners on the map or enter coordinates manually.');
      }
    );
  }

  function handleLoadBlockedTestPreset() {
    setCaptureMode('coords');
    setCoordsText(
      '-5.302900, 104.066300\n-5.302900, 104.068300\n-5.300900, 104.068300\n-5.300900, 104.066300'
    );
    setPlotName('Lampung Test Clearing Check');
    setCrop('coffee');
    setFarmId('FARM-LAMPUNG');
  }

  async function processPhotoFile(file: File) {
    setPhotoChecking(true);
    setPhotoMessage(null);
    setPhotoResult(null);

    try {
      const compressed = await compressImageFile(file);
      setPhotoPreviewUrl(compressed.previewUrl);
      setPhotoSizeKb(compressed.sizeKb);

      const todayLocal = localIsoDate();
      const res = await fetch('/api/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          capturedAt: todayLocal,
          uploadedAt: todayLocal,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        data?: { class: string; reason: string; visible_evidence: string } | null;
      } | null;

      if (!res.ok) {
        setPhotoMessage(
          lang === 'id'
            ? `Cek foto gagal (HTTP ${res.status}).`
            : `Photo check failed (HTTP ${res.status}).`
        );
        return;
      }
      if (json?.ok && json.data) {
        setPhotoResult(json.data);
        setPhotoMessage(
          lang === 'id'
            ? 'Hasil cek foto Gemini terlampir (catatan: foto saat ini tidak pernah menghapus R1/R2).'
            : 'Gemini field-photo check attached (note: a current photo never clears R1/R2).'
        );
      } else {
        setPhotoMessage(
          json?.message ??
            (lang === 'id'
              ? 'Cek foto sedang tidak tersedia.'
              : 'Photo check unavailable right now.')
        );
      }
    } catch {
      setPhotoMessage(
        lang === 'id'
          ? 'Gagal memproses foto. Coba ambil ulang foto yang lebih kecil.'
          : 'Could not process or upload photo. Try retaking a smaller photo.'
      );
    } finally {
      setPhotoChecking(false);
    }
  }

  async function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processPhotoFile(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!consentSigned) {
      setError('Confirm smallholder UU PDP consent before saving.');
      return;
    }

    if (activePoints.length === 2 || activePoints.length === 0) {
      setError('Enter 1 GPS point (for plots <= 4 ha) or at least 3 polygon corners.');
      return;
    }

    const geometry: GeoJsonGeometry =
      activePoints.length === 1
        ? { type: 'Point', coordinates: activePoints[0] }
        : {
            type: 'Polygon',
            coordinates: [[...activePoints, activePoints[0]]],
          };

    if (geometry.type === 'Point' && singlePointAreaHa > 4) {
      setError('EUDR allows a single GPS point ONLY for plots up to 4 ha. Draw a polygon for > 4 ha.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/mapper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotName,
          farmerName,
          farmerPhone,
          crop,
          farmId,
          plantingYear,
          consentSigned,
          geometry,
          areaHa: geometry.type === 'Point' ? singlePointAreaHa : computedAreaHa,
          ...(photoResult ? { photoData: photoResult } : {}),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        farmerId?: string;
        plotId?: string;
        areaHa?: number;
        yieldCapKg?: number;
        status?: PlotStatus;
        headlineSentence?: string;
        qrSvg?: string;
      };

      if (!res.ok || !json.ok || !json.plotId || !json.status) {
        setError(json.error ?? 'Failed to save & screen plot.');
        return;
      }

      setSavedResult({
        farmerId: json.farmerId ?? 'F-NEW',
        plotId: json.plotId,
        areaHa: json.areaHa ?? computedAreaHa,
        yieldCapKg: json.yieldCapKg ?? Math.round(computedAreaHa * 900),
        status: json.status,
        headlineSentence: json.headlineSentence ?? '',
        qrSvg: json.qrSvg ?? '',
      });
    } catch {
      setError('Network error saving field plot.');
    } finally {
      setSubmitting(false);
    }
  }

  const savedStyle = savedResult ? getStatusStyle(savedResult.status) : null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {lang === 'id' ? 'APLIKASI LAPANGAN · PEMETA DESA' : 'MOBILE FIELD APP · VILLAGE MAPPER'}
          </p>
          <h1 className={styles.title}>
            {lang === 'id'
              ? 'Petakan Lahan & Daftarkan Petani (UU PDP)'
              : 'Map Smallholder Plot & Register Farmer'}
          </h1>
          <p className={styles.sub}>
            {lang === 'id'
              ? 'Ketuk sudut poligon di peta atau tempel koordinat GPS 6-desimal. Tersimpan ke Supabase, membuat QR ID Petani, dan langsung memindai riwayat satelit.'
              : 'Tap corners on the map or paste 6-decimal GPS coordinates. Saves to Supabase, generates a Farmer QR ID, and screens satellite history live.'}
          </p>
        </div>

        <div className={styles.modeSwitch}>
          <button
            type="button"
            onClick={() => setCaptureMode('coords')}
            className={`${styles.modeBtn} ${captureMode === 'coords' ? styles.modeBtnActive : ''}`}
          >
            {lang === 'id' ? 'Tempel GPS (6 Desimal)' : 'Paste GPS (6 Decimals)'}
          </button>
          <button
            type="button"
            onClick={() => setCaptureMode('draw')}
            className={`${styles.modeBtn} ${captureMode === 'draw' ? styles.modeBtnActive : ''}`}
          >
            {lang === 'id' ? 'Ketuk Sudut di Peta' : 'Tap Corners on Map'}
          </button>
        </div>
      </header>

      <div className={styles.grid}>
        {/* Left: Geometry Capture */}
        <section className={styles.captureCard}>
          <div className={styles.mapWrap}>
            <MapView
              plots={mapPreviewPlots}
              screensByPlotId={initialScreens}
              selectedPlotId={null}
              zoomToSelected={false}
              onSelectPlot={() => {}}
              drawMode={captureMode === 'draw'}
              draftCorners={activePoints}
              onAddCorner={(coord) => {
                setCaptureMode('draw');
                setDraftCorners((prev) => [...prev, coord]);
              }}
            />
          </div>

          <div className={styles.captureToolbar}>
            <button type="button" onClick={handleUseMyGps} className={styles.toolBtn}>
              {lang === 'id' ? 'Gunakan GPS Ponsel Saya' : 'Use My Phone GPS'}
            </button>
            <button type="button" onClick={handleLoadBlockedTestPreset} className={styles.toolBtn}>
              {lang === 'id' ? 'Uji Koordinat Bukaan R01' : 'Test R01 Clearing Coordinates'}
            </button>
            {captureMode === 'draw' && draftCorners.length > 0 && (
              <button
                type="button"
                onClick={() => setDraftCorners([])}
                className={styles.clearBtn}
              >
                {lang === 'id' ? `Hapus (${draftCorners.length})` : `Clear (${draftCorners.length})`}
              </button>
            )}
          </div>

          {captureMode === 'coords' && (
            <label className={styles.coordsBox}>
              <span>
                {lang === 'id' ? (
                  <>
                    Koordinat (satu <code>lat, lon</code> per baris; 1 titik diizinkan untuk &le; 4 ha,
                    atau 3+ sudut poligon)
                  </>
                ) : (
                  <>
                    Coordinates (one <code>lat, lon</code> per line; 1 point allowed for &le; 4 ha, or
                    3+ polygon corners)
                  </>
                )}
              </span>
              <textarea
                rows={4}
                value={coordsText}
                onChange={(e) => setCoordsText(e.target.value)}
                className={styles.textarea}
              />
            </label>
          )}

          {activePoints.length === 1 && (
            <label className={styles.field}>
              <span>
                {lang === 'id'
                  ? 'Perkiraan luas lahan (ha — 1 titik maksimal 4 ha)'
                  : 'Estimated plot hectares (single point allowed up to 4 ha)'}
              </span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="4"
                value={singlePointAreaHa}
                onChange={(e) => setSinglePointAreaHa(Number(e.target.value))}
                className={styles.input}
              />
            </label>
          )}

          <div className={styles.areaReadout}>
            <span>{lang === 'id' ? 'Proyeksi luas setara:' : 'Equal-area projection:'}</span>
            <strong>
              {computedAreaHa > 0
                ? `${computedAreaHa.toFixed(2)} ha · ${lang === 'id' ? 'Batas' : 'Cap'} ${Math.round(computedAreaHa * 900)} kg/${lang === 'id' ? 'thn' : 'yr'}`
                : lang === 'id'
                  ? 'Tambah 1 titik atau 3+ sudut'
                  : 'Add 1 point or 3+ corners'}
            </strong>
          </div>
        </section>

        {/* Right: Farmer Registration + Photo + Submit */}
        <section className={styles.formCard}>
          <form onSubmit={handleSubmit} className={styles.form}>
            <label className={styles.field}>
              <span>{lang === 'id' ? 'Nama Lahan' : 'Plot Name'}</span>
              <input
                type="text"
                required
                value={plotName}
                onChange={(e) => setPlotName(e.target.value)}
                className={styles.input}
              />
            </label>

            <div className={styles.twoCol}>
              <label className={styles.field}>
                <span>{lang === 'id' ? 'Nama Lengkap Petani (Privat UU PDP)' : 'Farmer Full Name (Private UU PDP)'}</span>
                <input
                  type="text"
                  required
                  placeholder={lang === 'id' ? 'mis. Pak Ahmad Fauzi' : 'e.g. Pak Ahmad Fauzi'}
                  value={farmerName}
                  onChange={(e) => setFarmerName(e.target.value)}
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span>{lang === 'id' ? 'Telepon Petani (Opsional)' : 'Farmer Phone (Optional)'}</span>
                <input
                  type="tel"
                  placeholder="+62-812-..."
                  value={farmerPhone}
                  onChange={(e) => setFarmerPhone(e.target.value)}
                  className={styles.input}
                />
              </label>
            </div>

            <div className={styles.threeCol}>
              <label className={styles.field}>
                <span>{lang === 'id' ? 'Komoditas' : 'Commodity'}</span>
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value as CropType)}
                  className={styles.input}
                >
                  <option value="coffee">{lang === 'id' ? 'Kopi (HS 0901)' : 'Coffee (HS 0901)'}</option>
                  <option value="cocoa">{lang === 'id' ? 'Kakao (HS 1801)' : 'Cocoa (HS 1801)'}</option>
                </select>
              </label>

              <label className={styles.field}>
                <span>{lang === 'id' ? 'Koperasi / BUMDes' : 'Cooperative / BUMDes'}</span>
                <select
                  value={farmId}
                  onChange={(e) => setFarmId(e.target.value)}
                  className={styles.input}
                >
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.cooperativeName} &mdash; {f.region}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>{lang === 'id' ? 'Tahun Tanam' : 'Planting Year'}</span>
                <input
                  type="number"
                  min={1960}
                  max={2026}
                  value={plantingYear}
                  onChange={(e) => setPlantingYear(Number(e.target.value))}
                  className={styles.input}
                />
              </label>
            </div>

            <div className={styles.photoBox}>
              <div className={styles.photoBoxHeader}>
                <span className={styles.photoLabel}>
                  {lang === 'id'
                    ? 'Foto Lapangan + Cek Gemini Vision (Opsional, R5)'
                    : 'Field Photo + Gemini Vision Check (Optional, R5)'}
                </span>
                {photoPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreviewUrl(null);
                      setPhotoSizeKb(null);
                      setPhotoResult(null);
                      setPhotoMessage(null);
                    }}
                    className={styles.clearPhotoBtn}
                  >
                    {lang === 'id' ? 'Hapus foto' : 'Remove photo'}
                  </button>
                )}
              </div>

              <div className={styles.photoActionsRow}>
                <button
                  type="button"
                  disabled={photoChecking}
                  onClick={() => setCameraOpen(true)}
                  className={styles.cameraBtn}
                >
                  {lang === 'id' ? 'Ambil Foto (Kamera)' : 'Take Photo (Camera)'}
                </button>
                <label className={styles.uploadLabel}>
                  <span>{lang === 'id' ? 'Unggah Gambar' : 'Upload Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={photoChecking}
                    onChange={handlePhotoUpload}
                    className={styles.hiddenFileInput}
                  />
                </label>
              </div>

              {photoPreviewUrl && (
                <div className={styles.photoPreviewRow}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoPreviewUrl}
                    alt={lang === 'id' ? 'Pratinjau foto lapangan' : 'Captured field preview'}
                    className={styles.photoPreviewThumb}
                  />
                  <div className={styles.photoPreviewMeta}>
                    <span className={styles.photoMetaLine}>
                      {lang === 'id' ? 'JPEG Terkompresi' : 'Compressed JPEG'} ({photoSizeKb ?? '?'} KB)
                    </span>
                    {photoChecking && (
                      <p className={styles.photoNote}>
                        {lang === 'id'
                          ? 'Menganalisis tutupan lahan dengan Gemini...'
                          : 'Analyzing land cover with Gemini...'}
                      </p>
                    )}
                    {photoResult && (
                      <p className={styles.photoResult}>
                        {lang === 'id' ? 'Kelas:' : 'Class:'}{' '}
                        <strong>{photoResult.class}</strong> &mdash; {photoResult.reason}
                      </p>
                    )}
                    {photoMessage && <p className={styles.photoNote}>{photoMessage}</p>}
                  </div>
                </div>
              )}

              {!photoPreviewUrl && photoChecking && (
                <p className={styles.photoNote}>
                  {lang === 'id'
                    ? 'Menganalisis tutupan lahan dengan Gemini...'
                    : 'Analyzing land cover with Gemini...'}
                </p>
              )}
              {!photoPreviewUrl && photoMessage && (
                <p className={styles.photoNote}>{photoMessage}</p>
              )}
            </div>

            <label className={styles.consentRow}>
              <input
                type="checkbox"
                checked={consentSigned}
                onChange={(e) => setConsentSigned(e.target.checked)}
                className={styles.checkbox}
              />
              <span>
                {lang === 'id' ? (
                  <>
                    <strong>Persetujuan Petani UU PDP:</strong> Saya telah menjelaskan kepada petani
                    bahwa koordinat GPS dan ID Petani anonim digunakan untuk cek EUDR, sementara nama
                    dan telepon tetap privat di koperasi dengan biaya Rp 0.
                  </>
                ) : (
                  <>
                    <strong>UU PDP Farmer Consent:</strong> I explained to the farmer that GPS boundary
                    coordinates and a pseudonymous Farmer ID are shared for EUDR checks, while their
                    personal name and phone stay private inside the cooperative, at Rp 0 cost to them.
                  </>
                )}
              </span>
            </label>

            {error && (
              <div role="alert" className={styles.errorBanner}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!consentSigned || submitting}
              className={styles.submitBtn}
            >
              {submitting
                ? lang === 'id'
                  ? 'Memindai Satelit Langsung (<15 dtk)...'
                  : 'Screening Live via Satellite (<15s)...'
                : lang === 'id'
                  ? 'Simpan Lahan, Buat QR Petani & Pindai Langsung'
                  : 'Save Plot, Generate Farmer QR & Screen Live'}
            </button>
          </form>

          {savedResult && savedStyle && (
            <div
              className={styles.resultCard}
              style={{
                borderColor: savedStyle.borderHex,
                backgroundColor: savedStyle.bgHex,
              }}
            >
              <div className={styles.resultHead}>
                <div>
                  <span className={styles.resultBadge} style={{ color: savedStyle.colorHex }}>
                    {savedStyle.symbol} {getStatusLabelByLang(savedResult.status, lang)}
                  </span>
                  <h3>
                    {lang === 'id' ? 'Lahan' : 'Plot'} {savedResult.plotId} &middot;{' '}
                    {lang === 'id' ? 'Petani' : 'Farmer'} {savedResult.farmerId}
                  </h3>
                  <p>
                    {savedResult.areaHa.toFixed(2)} ha &middot;{' '}
                    {lang === 'id' ? 'Batas panen' : 'Yield cap'} {savedResult.yieldCapKg} kg
                  </p>
                </div>
                {savedResult.qrSvg && (
                  <div
                    className={styles.farmerQr}
                    dangerouslySetInnerHTML={{ __html: savedResult.qrSvg }}
                  />
                )}
              </div>
              <p className={styles.resultSentence}>{savedResult.headlineSentence}</p>
              <div className={styles.resultActions}>
                <button
                  type="button"
                  onClick={() => {
                    setSavedResult(null);
                    setDraftCorners([]);
                    setFarmerName('');
                    setFarmerPhone('');
                    setConsentSigned(false);
                    setPhotoPreviewUrl(null);
                    setPhotoSizeKb(null);
                    setPhotoResult(null);
                    setPhotoMessage(null);
                    setError(null);
                  }}
                  className={styles.resultLink}
                >
                  {lang === 'id' ? '+ Petakan lahan lain' : '+ Map another plot'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          void processPhotoFile(file);
        }}
      />
    </div>
  );
}
