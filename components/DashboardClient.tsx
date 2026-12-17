'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import EvidencePanel, { type ScreenMeta } from '@/components/EvidencePanel';
import { useLanguage } from '@/components/LanguageProvider';
import { MapView } from '@/components/MapView';
import type { CropType, RealDelivery, RealLot, RealPlot } from '@/lib/data/seed';
import {
  getStatusLabelByLang,
  getStatusStyle,
  isStatusBlocked,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import { computePolygonAreaHa } from '@/lib/geo/area';
import type { GeoJsonGeometry, Plot, ScreenResult } from '@/lib/rules/types';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { FarmerDirectoryItem } from '@/lib/supabase/store';
import styles from '../app/dashboard/dashboard.module.css';

interface BulkItemInput {
  plotName: string;
  farmerName: string;
  crop: CropType;
  farmId: string;
  areaHa?: number;
  geometry: GeoJsonGeometry;
}

function makeSmallSquare(lon: number, lat: number, areaHa: number): GeoJsonGeometry {
  const halfSideDeg = Math.sqrt(Math.max(0.25, areaHa) * 10_000) / (2 * 111_000);
  const w = Number((lon - halfSideDeg).toFixed(6));
  const e = Number((lon + halfSideDeg).toFixed(6));
  const s = Number((lat - halfSideDeg).toFixed(6));
  const n = Number((lat + halfSideDeg).toFixed(6));
  return {
    type: 'Polygon',
    coordinates: [
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ],
  };
}

function parseCsvOrGeoJson(rawText: string): BulkItemInput[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as {
      type?: string;
      features?: Array<{
        properties?: Record<string, unknown>;
        geometry?: GeoJsonGeometry;
      }>;
    };
    const features = Array.isArray(parsed.features) ? parsed.features : [];
    return features
      .filter((f) => f && f.geometry)
      .slice(0, 15)
      .map((f, idx) => {
        const props = f.properties ?? {};
        const cropVal = String(props.crop ?? 'coffee').toLowerCase() === 'cocoa' ? 'cocoa' : 'coffee';
        const geom = f.geometry as GeoJsonGeometry;
        const computedHa =
          geom.type === 'Polygon'
            ? Number(computePolygonAreaHa(geom.coordinates[0] ?? []).toFixed(4))
            : Number(props.area_ha ?? props.Area ?? 1.5);
        return {
          plotName: String(props.name ?? props.ProductionPlace ?? `Imported Plot ${idx + 1}`),
          farmerName: String(props.farmer_name ?? props.ProducerName ?? `Farmer Batch #${idx + 1}`),
          crop: cropVal,
          farmId: cropVal === 'cocoa' ? 'FARM-LUWU' : 'FARM-KINTAMANI',
          areaHa: Number.isFinite(computedHa) && computedHa > 0 ? computedHa : 1.5,
          geometry: geom,
        };
      });
  }

  // CSV format: name,lat,lon,area_ha,crop,farmer_name
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const startIdx = lines[0]?.toLowerCase().includes('lat') ? 1 : 0;
  const items: BulkItemInput[] = [];
  for (let i = startIdx; i < lines.length && items.length < 15; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const name = cols[0] || `CSV Plot ${i + 1}`;
    const lat = Number(cols[1]);
    const lon = Number(cols[2]);
    const areaHa = Number(cols[3]) || 1.6;
    const cropVal: CropType = (cols[4] ?? '').toLowerCase() === 'cocoa' ? 'cocoa' : 'coffee';
    const farmerName = cols[5] || `Smallholder ${i + 1}`;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    items.push({
      plotName: name,
      farmerName,
      crop: cropVal,
      farmId: cropVal === 'cocoa' ? 'FARM-LUWU' : 'FARM-KINTAMANI',
      areaHa,
      geometry: makeSmallSquare(lon, lat, areaHa),
    });
  }
  return items;
}

export default function DashboardClient({
  initialPlots,
  initialScreens,
  initialLots,
  initialDeliveries,
  initialFarmers,
  initialTab = 'overview',
  userRoleLabel,
}: {
  initialPlots: RealPlot[];
  initialScreens: Record<string, ScreenResult>;
  initialLots: RealLot[];
  initialDeliveries: RealDelivery[];
  initialFarmers: FarmerDirectoryItem[];
  initialTab?: string;
  userRoleLabel: string;
}) {
  const router = useRouter();
  const { lang } = useLanguage();
  const [tab, setTab] = useState<'overview' | 'cooperative'>(
    initialTab === 'cooperative' ? 'cooperative' : 'overview'
  );
  const [screensByPlotId, setScreensByPlotId] = useState<Record<string, ScreenResult>>(initialScreens);
  const [screenMetaByPlotId, setScreenMetaByPlotId] = useState<Record<string, ScreenMeta>>({});
  const [cropFilter, setCropFilter] = useState<'all' | CropType>('all');
  const [coopFilter, setCoopFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'review' | 'blocked'>('all');
  const [enable3D, setEnable3D] = useState<boolean>(true);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(
    initialPlots[0]?.id ?? null
  );
  const [zoomVersion, setZoomVersion] = useState(0);
  const [zoomToSelected, setZoomToSelected] = useState(false);
  const [fitAllVersion, setFitAllVersion] = useState(0);

  const [realtimeNotice, setRealtimeNotice] = useState<string | null>(null);
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [resetPin, setResetPin] = useState('');
  const [resetStatus, setResetStatus] = useState<string | null>(null);

  useEffect(() => {
    setScreensByPlotId(initialScreens);
  }, [initialScreens]);

  useEffect(() => {
    const sb = createSupabaseBrowserClient();
    if (!sb) return;

    const channel = sb
      .channel('jejaklahan-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'plots' },
        () => {
          setRealtimeNotice(
            lang === 'id'
              ? 'Pembaruan langsung: Lahan baru masuk dari perangkat lapangan.'
              : 'Live sync: New field plot received from Supabase Realtime.'
          );
          router.refresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deliveries' },
        () => {
          setRealtimeNotice(
            lang === 'id'
              ? 'Pembaruan langsung: Pengiriman panen baru dicatat di titik kumpul.'
              : 'Live sync: New collection-point delivery synced to lot ledger.'
          );
          router.refresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reviews' },
        () => {
          setRealtimeNotice('Live sync: Compliance review decision updated.');
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [router, lang]);

  const cooperatives = useMemo(
    () => Array.from(new Set(initialPlots.map((p) => p.cooperativeName))).sort(),
    [initialPlots]
  );

  const filteredPlots = useMemo(() => {
    return initialPlots.filter((p) => {
      if (cropFilter !== 'all' && p.crop !== cropFilter) return false;
      if (coopFilter !== 'all' && p.cooperativeName !== coopFilter) return false;
      const sc = screensByPlotId[p.id];
      if (!sc) return statusFilter === 'all';
      if (statusFilter === 'ready') return isStatusReady(sc.status);
      if (statusFilter === 'review') return isStatusReview(sc.status);
      if (statusFilter === 'blocked') return isStatusBlocked(sc.status);
      return true;
    });
  }, [initialPlots, cropFilter, coopFilter, statusFilter, screensByPlotId]);

  const counts = useMemo(() => {
    let ready = 0;
    let review = 0;
    let blocked = 0;
    for (const p of initialPlots) {
      const sc = screensByPlotId[p.id];
      if (!sc) continue;
      if (isStatusReady(sc.status)) ready += 1;
      else if (isStatusReview(sc.status)) review += 1;
      else if (isStatusBlocked(sc.status)) blocked += 1;
    }
    return { ready, review, blocked };
  }, [initialPlots, screensByPlotId]);

  const totalKgTraced = useMemo(
    () => initialDeliveries.reduce((acc, d) => acc + d.kg, 0),
    [initialDeliveries]
  );

  const selectedRealPlot =
    initialPlots.find((p) => p.id === selectedPlotId) ?? filteredPlots[0] ?? null;

  const mapPlots: Plot[] = useMemo(
    () =>
      filteredPlots.map((p) => ({
        id: p.id,
        name: p.name,
        farmId: p.farmId,
        farmName: p.farmName,
        areaHa: p.areaHa,
        geometry: p.geometry,
        mock: true,
        hasFarmRecord: p.hasFarmRecord,
        yieldCapKg: p.yieldCapKg,
      })),
    [filteredPlots]
  );

  const selectedStandardPlot: Plot | null = selectedRealPlot
    ? {
        id: selectedRealPlot.id,
        name: selectedRealPlot.name,
        farmId: selectedRealPlot.farmId,
        farmName: selectedRealPlot.farmName,
        areaHa: selectedRealPlot.areaHa,
        geometry: selectedRealPlot.geometry,
        mock: true,
        hasFarmRecord: selectedRealPlot.hasFarmRecord,
        yieldCapKg: selectedRealPlot.yieldCapKg,
      }
    : null;

  async function runBulkImport(items: BulkItemInput[]) {
    if (items.length === 0) {
      setBulkStatus('No valid plots found in file.');
      return;
    }
    setBulkBusy(true);
    setBulkStatus(`Screening ${items.length} uploaded plot(s) via satellite rules...`);
    try {
      const res = await fetch('/api/plots/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plots: items }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        importedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setBulkStatus(json.error ?? 'Bulk import failed');
        return;
      }
      setBulkStatus(`Imported & screened ${json.importedCount} plot(s) into Supabase.`);
      router.refresh();
    } catch {
      setBulkStatus('Network error during bulk import.');
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCsvOrGeoJson(text);
      await runBulkImport(parsed);
    } catch {
      setBulkStatus('Could not parse uploaded GeoJSON or CSV file.');
    }
  }

  async function handleSampleBulkTest() {
    const sampleCsv = [
      'name,lat,lon,area_ha,crop,farmer_name',
      'Kintamani Demo Batch 1,-8.234500,115.327100,1.6,coffee,I Made Sukarta',
      'Luwu Cocoa Demo Batch 2,-2.551200,120.345500,2.2,cocoa,Rahmawati Hasan',
    ].join('\n');
    await runBulkImport(parseCsvOrGeoJson(sampleCsv));
  }

  async function handlePresenterReset() {
    if (!resetPin.trim()) return;
    setResetStatus('Resetting visitor demo entries...');
    try {
      const res = await fetch('/api/admin/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: resetPin.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setResetStatus(json.message ?? json.error ?? 'Done');
      if (res.ok) router.refresh();
    } catch {
      setResetStatus('Reset failed.');
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {userRoleLabel} &middot; LIVE SUPABASE WORKSPACE
          </p>
          <h1 className={styles.title}>
            {counts.blocked} blocked &middot; {counts.review} in review &middot; {counts.ready} EU-ready
          </h1>
          <p className={styles.sub}>
            {initialLots.length} active export lots &middot; {totalKgTraced.toLocaleString('en-US')} kg
            beans traced &middot; Phone &rarr; laptop synced via Supabase Realtime
          </p>
        </div>

        <div className={styles.tabGroup}>
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`${styles.tabBtn} ${tab === 'overview' ? styles.tabBtnActive : ''}`}
          >
            Exporter Operations
          </button>
          <button
            type="button"
            onClick={() => setTab('cooperative')}
            className={`${styles.tabBtn} ${tab === 'cooperative' ? styles.tabBtnActive : ''}`}
          >
            Cooperative &amp; UU PDP Registry ({initialFarmers.length})
          </button>
          <Link href="/dashboard/cards" className={styles.cardsLink}>
            Print A4 Farmer QR Cards &rarr;
          </Link>
        </div>
      </header>

      {realtimeNotice && (
        <div role="status" className={styles.realtimeBanner}>
          <span>{realtimeNotice}</span>
          <button
            type="button"
            onClick={() => setRealtimeNotice(null)}
            className={styles.dismissBtn}
          >
            Dismiss
          </button>
        </div>
      )}

      {tab === 'overview' ? (
        <>
          <div className={styles.toolbar}>
            <div className={styles.filters}>
              <select
                aria-label="Filter by crop"
                className={styles.select}
                value={cropFilter}
                onChange={(e) => setCropFilter(e.target.value as 'all' | CropType)}
              >
                <option value="all">All Crops (Coffee &amp; Cocoa)</option>
                <option value="coffee">Coffee (HS 0901)</option>
                <option value="cocoa">Cocoa (HS 1801)</option>
              </select>

              <select
                aria-label="Filter by cooperative"
                className={styles.select}
                value={coopFilter}
                onChange={(e) => setCoopFilter(e.target.value)}
              >
                <option value="all">All Cooperatives</option>
                {cooperatives.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                className={styles.select}
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'ready' | 'review' | 'blocked')
                }
              >
                <option value="all">All Statuses</option>
                <option value="ready">Ready</option>
                <option value="review">Review Required</option>
                <option value="blocked">Blocked</option>
              </select>

              <button
                type="button"
                className={styles.smallBtn}
                onClick={() => setEnable3D((v) => !v)}
              >
                {enable3D ? '3D Terrain: On' : '3D Terrain: Off'}
              </button>

              <button
                type="button"
                className={styles.smallBtn}
                onClick={() => {
                  setSelectedPlotId(null);
                  setZoomToSelected(false);
                  setFitAllVersion((v) => v + 1);
                }}
              >
                All ({filteredPlots.length})
              </button>
            </div>

            <div className={styles.quickActions}>
              <Link href="/mapper" className={styles.goldAction}>
                + Map Plot (Phone)
              </Link>
              <Link href="/lots" className={styles.outlineAction}>
                Export EU GeoJSON &rarr;
              </Link>
            </div>
          </div>

          <div className={styles.chipsRow}>
            {filteredPlots.map((p) => {
              const sc = screensByPlotId[p.id];
              const st = sc ? getStatusStyle(sc.status) : getStatusStyle('yellow');
              const active = selectedRealPlot?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlotId(p.id);
                    setZoomToSelected(true);
                    setZoomVersion((v) => v + 1);
                  }}
                  className={`${styles.plotChip} ${active ? styles.plotChipActive : ''}`}
                >
                  <span className={styles.chipDot} style={{ backgroundColor: st.mapHex }} />
                  <span>{p.id}</span>
                  <span className={styles.chipMeta}>
                    {p.crop}
                    {p.isExample ? ' · sample' : ''}
                  </span>
                </button>
              );
            })}
          </div>

          <div className={styles.splitGrid}>
            <div className={styles.mapCol}>
              <MapView
                plots={mapPlots}
                screensByPlotId={screensByPlotId}
                selectedPlotId={selectedPlotId}
                zoomToSelected={zoomToSelected}
                zoomRequestVersion={zoomVersion}
                fitAllVersion={fitAllVersion}
                onSelectPlot={(id) => {
                  setSelectedPlotId(id);
                  setZoomToSelected(true);
                  setZoomVersion((v) => v + 1);
                }}
                drawMode={false}
                draftCorners={[]}
                enable3D={enable3D}
              />
            </div>

            <div className={styles.panelCol}>
              <EvidencePanel
                plot={selectedStandardPlot}
                screen={selectedStandardPlot ? screensByPlotId[selectedStandardPlot.id] ?? null : null}
                screenMeta={
                  selectedStandardPlot
                    ? screenMetaByPlotId[selectedStandardPlot.id] ?? {
                        mode: 'live',
                        mock: Boolean(selectedRealPlot?.isExample),
                      }
                    : undefined
                }
                cropLabel={
                  selectedRealPlot
                    ? `${selectedRealPlot.crop.toUpperCase()} · ${selectedRealPlot.cooperativeName}${
                        selectedRealPlot.isExample ? ' · Sample plot' : ''
                      }`
                    : undefined
                }
                imagery={
                  selectedRealPlot?.beforeImageUrl && selectedRealPlot?.afterImageUrl
                    ? {
                        beforeUrl: selectedRealPlot.beforeImageUrl,
                        afterUrl: selectedRealPlot.afterImageUrl,
                        beforeDate: selectedRealPlot.beforeDate,
                        afterDate: selectedRealPlot.afterDate,
                      }
                    : null
                }
                onScreenUpdated={(id, updated, meta) => {
                  setScreensByPlotId((prev) => ({ ...prev, [id]: updated }));
                  setScreenMetaByPlotId((prev) => ({ ...prev, [id]: meta }));
                }}
              />
            </div>
          </div>

          <div className={styles.toolsGrid}>
            <section className={styles.toolCard}>
              <h2>Bulk Import Plots (CSV / GeoJSON)</h2>
              <p>
                Upload a GeoJSON FeatureCollection or CSV (<code>name,lat,lon,area_ha,crop,farmer_name</code>)
                to batch-screen smallholder plots server-side.
              </p>
              <div className={styles.toolRow}>
                <input
                  type="file"
                  accept=".geojson,.json,.csv"
                  disabled={bulkBusy}
                  onChange={handleBulkFileUpload}
                  className={styles.fileInput}
                />
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleSampleBulkTest}
                  className={styles.goldAction}
                >
                  {bulkBusy ? 'Screening...' : 'Run Sample 2-Plot Batch'}
                </button>
              </div>
              {bulkStatus && <p className={styles.statusNote}>{bulkStatus}</p>}
            </section>

            <section className={styles.toolCard}>
              <h2>Booth Presenter Reset (PIN Protected)</h2>
              <p>
                Clears visitor-created demo plots and test deliveries while preserving benchmark
                plots <code>R01</code>, <code>R02</code>, and core lots.
              </p>
              <div className={styles.toolRow}>
                <input
                  type="password"
                  placeholder="PIN (1812)"
                  value={resetPin}
                  onChange={(e) => setResetPin(e.target.value)}
                  className={styles.pinInput}
                />
                <button
                  type="button"
                  onClick={handlePresenterReset}
                  className={styles.outlineAction}
                >
                  Reset Visitor Plots
                </button>
              </div>
              {resetStatus && <p className={styles.statusNote}>{resetStatus}</p>}
            </section>
          </div>
        </>
      ) : (
        <section className={styles.coopCard}>
          <div className={styles.coopHeader}>
            <div>
              <h2>Cooperative Member &amp; UU PDP Consent Registry</h2>
              <p>
                Personal farmer names and phone numbers are visible ONLY to signed-in cooperative &amp;
                exporter officers — never on public buyer passports.
              </p>
            </div>
            <Link href="/dashboard/cards" className={styles.goldAction}>
              Open Printable A4 QR Cards &rarr;
            </Link>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Farmer ID</th>
                  <th>Farmer Name</th>
                  <th>Phone</th>
                  <th>Cooperative</th>
                  <th>UU PDP Consent</th>
                  <th>Mapped Plot &amp; Status</th>
                </tr>
              </thead>
              <tbody>
                {initialFarmers.map((f) => {
                  const plot = initialPlots.find((p) => p.farmerId === f.id);
                  const sc = plot ? screensByPlotId[plot.id] : undefined;
                  const st = sc ? getStatusStyle(sc.status) : null;
                  return (
                    <tr key={f.id}>
                      <td className={styles.mono}>{f.id}</td>
                      <td>{f.fullName}</td>
                      <td className={styles.mono}>{f.phone ?? '—'}</td>
                      <td>{f.cooperativeName}</td>
                      <td>
                        {f.consentSigned
                          ? `Signed (${f.consentVersion})`
                          : 'Pending'}
                      </td>
                      <td>
                        {plot ? (
                          <span>
                            {plot.id}{' '}
                            {st && sc ? (
                              <span
                                style={{
                                  color: st.colorHex,
                                  fontWeight: 700,
                                  marginLeft: '0.35rem',
                                }}
                              >
                                {st.symbol} {getStatusLabelByLang(sc.status, lang)}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          'Not mapped yet'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
