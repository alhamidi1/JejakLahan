import {
  SEED_FARMERS,
  SEED_FARMS,
  SEED_REAL_DELIVERIES,
  SEED_REAL_LOTS,
  SEED_REAL_PLOTS,
  SEED_REAL_SCREENS,
  type CropType,
  type RealDelivery,
  type RealLot,
  type RealPlot,
  type SeedFarm,
  type SeedFarmer,
  type SeedReview,
} from '@/lib/data/seed';
import {
  loadDeliveries as loadExampleDeliveries,
  loadExpectedScreens as loadExampleScreens,
  loadFarms as loadExampleFarms,
  loadLots as loadExampleLots,
  loadPlots as loadExamplePlots,
} from '@/lib/fixtures';
import type { GeoJsonGeometry, Lot, Plot, PlotStatus, RuleHit, ScreenResult } from '@/lib/rules/types';
import { createSupabaseAdminClient, createSupabaseServerClient, getSupabasePublicConfig } from './server';

export interface WorkspaceSnapshot {
  source: 'supabase' | 'fallback';
  farms: SeedFarm[];
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult & { headlineSentence?: string }>;
  lots: RealLot[];
  deliveries: RealDelivery[];
  reviews: SeedReview[];
}

export interface FarmerDirectoryItem {
  id: string;
  fullName: string;
  phone: string | null;
  farmId: string | null;
  cooperativeName: string;
  consentSigned: boolean;
  consentAt: string | null;
  consentVersion: string;
}

function getFallbackSnapshot(): WorkspaceSnapshot {
  return {
    source: 'fallback',
    farms: SEED_FARMS,
    plots: SEED_REAL_PLOTS,
    screensByPlotId: { ...SEED_REAL_SCREENS },
    lots: SEED_REAL_LOTS,
    deliveries: SEED_REAL_DELIVERIES,
    reviews: [],
  };
}

export async function loadWorkspaceSnapshot(): Promise<WorkspaceSnapshot> {
  if (process.env.VITEST || !getSupabasePublicConfig()) {
    return getFallbackSnapshot();
  }

  try {
    const client = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    if (!client) return getFallbackSnapshot();

    const [farmsRes, plotsRes, screensRes, lotsRes, deliveriesRes, reviewsRes] = await Promise.all([
      client.from('farms').select('*').order('id'),
      client.from('plots').select('*').order('created_at', { ascending: true }),
      client.from('screenings').select('*').order('checked_at', { ascending: false }),
      client.from('lots').select('*').order('id'),
      client.from('deliveries').select('*').order('delivered_at', { ascending: false }),
      client.from('reviews').select('*').order('created_at', { ascending: false }),
    ]);

    if (farmsRes.error || plotsRes.error || screensRes.error || lotsRes.error) {
      return getFallbackSnapshot();
    }

    const farms: SeedFarm[] = (farmsRes.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      producerName: r.producer_name,
      region: r.region,
      country: r.country,
      crop: r.crop as CropType,
      cooperativeName: r.cooperative_name,
      isExample: Boolean(r.is_example),
    }));

    const farmById = new Map(farms.map((f) => [f.id, f]));

    const plots: RealPlot[] = (plotsRes.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      farmId: r.farm_id,
      farmName: r.farm_name,
      farmerId: r.farmer_id ?? 'F-0000',
      crop: r.crop as CropType,
      region: r.region,
      cooperativeName: farmById.get(r.farm_id)?.cooperativeName ?? r.farm_name,
      areaHa: Number(r.area_ha),
      plantingYear: r.planting_year ?? 2020,
      hasFarmRecord: Boolean(r.has_farm_record),
      yieldCapKg: r.yield_cap_kg ? Number(r.yield_cap_kg) : Math.round(Number(r.area_ha) * 900),
      geometry: r.geometry as GeoJsonGeometry,
      isReal: Boolean(r.is_real),
      isExample: Boolean(r.is_example),
      beforeImageUrl: r.before_image_url ?? undefined,
      afterImageUrl: r.after_image_url ?? undefined,
      beforeDate: r.before_date ?? undefined,
      afterDate: r.after_date ?? undefined,
      mappedBy: r.mapped_by ?? 'Field Team',
    }));

    if (plots.length === 0) {
      return getFallbackSnapshot();
    }

    const screensByPlotId: Record<string, ScreenResult & { headlineSentence?: string }> = {};
    for (const row of screensRes.data ?? []) {
      if (!screensByPlotId[row.plot_id]) {
        screensByPlotId[row.plot_id] = {
          plotId: row.plot_id,
          status: row.status as PlotStatus,
          hits: (row.hits ?? []) as RuleHit[],
          checkedAt: row.checked_at,
          headlineSentence: row.headline_sentence,
        };
      }
    }

    const lots: RealLot[] = (lotsRes.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      buyerLabel: r.buyer_label,
      exporterName: r.exporter_name,
      crop: r.crop as CropType,
      hsCode: r.hs_code,
      cooperativeName: r.cooperative_name,
      plotIds: Array.isArray(r.plot_ids) ? r.plot_ids : [],
      isReal: Boolean(r.is_real),
      isExample: Boolean(r.is_example),
      shariaAkad: r.sharia_akad,
    }));

    const deliveries: RealDelivery[] = (deliveriesRes.data ?? []).map((r) => ({
      id: r.id,
      lotId: r.lot_id,
      plotId: r.plot_id,
      farmerId: r.farmer_id ?? undefined,
      kg: Number(r.kg),
      beanForm: (r.bean_form ?? 'green_bean') as RealDelivery['beanForm'],
      overYieldCap: Boolean(r.over_yield_cap),
      recordedBy: r.recorded_by ?? 'Collection Point',
      deliveredAt: r.delivered_at,
      mock: true,
    }));

    const reviews: SeedReview[] = (reviewsRes.data ?? []).map((r) => ({
      plotId: r.plot_id,
      reviewerName: r.reviewer_name,
      decision: r.decision,
      note: r.note,
      evidenceRef: r.evidence_ref ?? undefined,
      createdAt: r.created_at,
    }));

    return {
      source: 'supabase',
      farms,
      plots,
      screensByPlotId,
      lots,
      deliveries,
      reviews,
    };
  } catch {
    return getFallbackSnapshot();
  }
}

export async function loadAuthenticatedFarmers(): Promise<FarmerDirectoryItem[]> {
  if (process.env.VITEST || !getSupabasePublicConfig()) {
    return SEED_FARMERS.map((f: SeedFarmer) => ({ ...f }));
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('farmers')
      .select('id, full_name, phone, farm_id, cooperative_name, consent_signed, consent_at, consent_version')
      .order('id');

    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
      farmId: row.farm_id,
      cooperativeName: row.cooperative_name,
      consentSigned: Boolean(row.consent_signed),
      consentAt: row.consent_at,
      consentVersion: row.consent_version,
    }));
  } catch {
    return [];
  }
}

export async function loadAnyLotAndDataForExportOrPassport(lotId: string): Promise<{
  lot: (Lot & Partial<RealLot>) | null;
  plots: Plot[];
  farms: Array<{ id: string; name: string }>;
  screens: Record<string, ScreenResult>;
  deliveries: RealDelivery[];
  farmerIdByPlotId: Record<string, string>;
}> {
  // Fixture lots always resolve deterministically for offline / verify scripts
  const exampleLots = loadExampleLots();
  const exampleLot = exampleLots.find((l) => l.id === lotId);
  if (exampleLot) {
    const examplePlots = loadExamplePlots();
    const exampleFarms = loadExampleFarms();
    const exampleScreens = loadExampleScreens();
    const exampleDeliveries = loadExampleDeliveries().map((d) => ({
      ...d,
      lotId: d.lotId ?? exampleLot.id,
      beanForm: 'green_bean' as const,
      overYieldCap: false,
      recordedBy: 'Fixture Demo',
    }));
    return {
      lot: {
        ...exampleLot,
        crop: 'coffee',
        hsCode: '0901',
        exporterName: 'PT Nusantara Origin Exports (Example)',
        cooperativeName: 'Sumber Jaya Cooperative',
        isReal: false,
        isExample: true,
        shariaAkad: 'Akad Wakalah & Ijarah — Rp 0 Farmer Fee',
      },
      plots: examplePlots,
      farms: exampleFarms,
      screens: exampleScreens,
      deliveries: exampleDeliveries,
      farmerIdByPlotId: Object.fromEntries(examplePlots.map((p, idx) => [p.id, `F-EX-${idx + 1}`])),
    };
  }

  const snap = await loadWorkspaceSnapshot();
  const realLot = snap.lots.find((l) => l.id === lotId);
  if (!realLot) {
    return {
      lot: null,
      plots: [],
      farms: [],
      screens: {},
      deliveries: [],
      farmerIdByPlotId: {},
    };
  }

  const mappedPlots: Plot[] = snap.plots.map((p) => ({
    id: p.id,
    name: p.name,
    farmId: p.farmId,
    farmName: p.farmName,
    areaHa: p.areaHa,
    geometry: p.geometry,
    mock: true,
    hasFarmRecord: p.hasFarmRecord,
    yieldCapKg: p.yieldCapKg,
  }));

  const mappedLot: Lot & RealLot = {
    ...realLot,
    mock: true,
  };

  return {
    lot: mappedLot,
    plots: mappedPlots,
    farms: snap.farms.map((f) => ({ id: f.id, name: f.name })),
    screens: snap.screensByPlotId,
    deliveries: snap.deliveries.filter((d) => d.lotId === realLot.id),
    farmerIdByPlotId: Object.fromEntries(snap.plots.map((p) => [p.id, p.farmerId])),
  };
}
