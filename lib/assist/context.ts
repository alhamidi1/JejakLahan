import {
  FIXTURE_RECORDED_AT,
  loadDeliveries,
  loadExpectedScreens,
  loadFarms,
  loadLots,
  loadPlots,
  loadSourceBundle,
  type ExpectedScreenRecord,
  type Farm,
} from '@/lib/fixtures';
import {
  evaluateLot,
  getPlotDeliverySummary,
  type LotEvaluation,
  type PlotDeliverySummary,
} from '@/lib/lots';
import type { AlertRow, Delivery, SbtnCited } from '@/lib/rules/types';
import { stripConfidence } from '@/lib/schemas';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const PREPARED_QUESTIONS = [
  'How many plots are ready, need a check, or are blocked?',
  'Why is plot P003 blocked?',
  'Why does plot P002 need a check, and what would clear it?',
  "Which shipment can leave, which cannot, and how much of P005's season limit is left?",
  'Can a new field photo prove what the plot looked like in 2020, or clear a blocked plot?',
] as const;

const LEGACY_PREPARED_QUESTIONS = [
  'How many plots are green, yellow, and red across the screened records?',
  'Why is plot P003 blocked as red?',
  'Why is plot P002 yellow and what is needed to clear it?',
  'Which export lot is ready, which is blocked, and how much yield cap remains on P005?',
  'Can a 2026 field photo prove the 2020 forest baseline or clear a red plot?',
] as const;

export const REFUSAL_SENTENCE =
  'I cannot answer that from JejakLahan screening records.';

export interface AssistPlotSummary {
  id: string;
  name: string;
  farmId: string;
  farmName: string;
  areaHa: number;
  hasFarmRecord?: boolean;
  yieldCapKg?: number;
  sbtnCited?: SbtnCited;
  mock: true;
}

export interface AssistContext {
  farms: Farm[];
  plots: AssistPlotSummary[];
  screens: Record<string, ExpectedScreenRecord>;
  alertsByPlotId: Record<string, AlertRow[]>;
  lots: LotEvaluation[];
  deliveries: Delivery[];
  plotSummaries: PlotDeliverySummary[];
  sources: Array<{
    name: string;
    dataset: string;
    version: string;
    checkedAt: string;
    role: string;
  }>;
  headlineCounts: {
    total: number;
    green: number;
    yellow: number;
    red: number;
  };
  ruleFacts: {
    cutoffDate: string;
    cutoffYear: number;
    postCutoffStartYear: number;
    baselineYear: number;
    photoMaxAgeDays: number;
    currentPhotoYear: number;
    checkedAt: string;
  };
  knowledgeBase: {
    productOverview: string;
    eudrDeadlines: {
      largeAndMediumOperators: string;
      smallAndMicroProducers: string;
      deforestationCutoffDate: string;
      recordRetentionYears: number;
      legalBoundary: string;
    };
    article9AndGeoJson: {
      article: string;
      pointMaxHa: number;
      polygonOverHa: number;
      coordinateDecimals: number;
      crs: string;
      geometryRules: string;
      commoditiesCovered: string[];
    };
    rulesSummary: Array<{
      id: string;
      name: string;
      behavior: string;
    }>;
    collectionAndYieldCap: {
      annualYieldCapKgPerHa: number;
      hardBlockHttpStatus: number;
      antiMixingRule: string;
    };
    indonesiaContextAndStdb: {
      euCoffeeExportSharePct: number;
      euCocoaExportSharePct: number;
      smallholderCountMillion: number;
      stdbRegisteredHaMillion: number;
      totalSmallholderHaMillion: number;
      eStdbNote: string;
    };
    privacyAndUuPdp: {
      law: string;
      article: number;
      implementingRegDate: string;
      rules: string;
    };
    businessModelAndSharia: {
      farmerFeeIdr: number;
      exporterPricingIdrPerPlot: string;
      akadPrinciples: string;
    };
    teamAndProject: string;
  };
  liveWorkspace?: {
    source: string;
    counts: {
      total: number;
      ready: number;
      review: number;
      blocked: number;
    };
    farms: Array<{
      id: string;
      name: string;
      region: string;
      crop: string;
      cooperativeName: string;
    }>;
    plots: Array<{
      id: string;
      name: string;
      farmId: string;
      farmerId: string;
      crop: string;
      region: string;
      cooperativeName: string;
      areaHa: number;
      plantingYear: number;
      yieldCapKg: number;
      hasFarmRecord: boolean;
      beforeDate?: string;
      afterDate?: string;
    }>;
    screens: Record<
      string,
      {
        status: string;
        checkedAt: string;
        headlineSentence?: string;
        hits: Array<{
          rule: string;
          status: string;
          reason: string;
          source: string;
          version?: string;
          hectares?: number;
          years?: number[];
          checkedAt: string;
          cleared?: boolean;
        }>;
      }
    >;
    lots: Array<{
      id: string;
      name: string;
      buyerLabel: string;
      exporterName: string;
      crop: string;
      hsCode: string;
      cooperativeName: string;
      plotIds: string[];
      status: 'ready' | 'blocked';
    }>;
    deliveries: Array<{
      id: string;
      plotId: string;
      lotId?: string;
      kg: number;
      deliveredAt: string;
    }>;
  };
}

export function buildAssistContext(): AssistContext {
  const farms = loadFarms();
  const fullPlots = loadPlots();
  const plots: AssistPlotSummary[] = fullPlots.map((plot) => ({
    id: plot.id,
    name: plot.name,
    farmId: plot.farmId,
    farmName: plot.farmName,
    areaHa: plot.areaHa,
    hasFarmRecord: plot.hasFarmRecord,
    yieldCapKg: plot.yieldCapKg,
    sbtnCited: plot.sbtnCited,
    mock: plot.mock,
  }));

  const screens = loadExpectedScreens();
  const alertsByPlotId: Record<string, AlertRow[]> = {};
  for (const plot of plots) {
    const bundle = loadSourceBundle(plot.id);
    if (bundle?.alerts.ok && bundle.alerts.data) {
      alertsByPlotId[plot.id] = bundle.alerts.data.rows;
    }
  }
  const lots = loadLots().map((lot) => evaluateLot(lot, screens));
  const deliveries = loadDeliveries();
  const plotSummaries = fullPlots.map((plot) =>
    getPlotDeliverySummary(plot, deliveries)
  );

  let green = 0;
  let yellow = 0;
  let red = 0;
  for (const plot of plots) {
    const status = screens[plot.id]?.status;
    if (status === 'green') green += 1;
    else if (status === 'red') red += 1;
    else yellow += 1;
  }

  const context: AssistContext = {
    farms,
    plots,
    screens,
    alertsByPlotId,
    lots,
    deliveries,
    plotSummaries,
    sources: [
      {
        name: 'Global Nature Watch, tree cover loss (Hansen/UMD GLAD)',
        dataset: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: FIXTURE_RECORDED_AT,
        role: 'R1 post-2020 deforestation cutoff',
      },
      {
        name: 'Global Nature Watch, tree cover density 2000 (Hansen/UMD GLAD)',
        dataset: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: FIXTURE_RECORDED_AT,
        role: 'R2 2020 forest baseline',
      },
      {
        name: 'Global Nature Watch, protected areas & state forest (WDPA / IDN)',
        dataset: 'wdpa_protected_areas / idn_forest_area',
        version: 'v1.13',
        checkedAt: FIXTURE_RECORDED_AT,
        role: 'R3 legal status overlap',
      },
      {
        name: 'Global Nature Watch, integrated deforestation alerts (GLAD-L, GLAD-S2, RADD)',
        dataset: 'gfw_integrated_alerts',
        version: 'latest',
        checkedAt: FIXTURE_RECORDED_AT,
        role: 'R4 recent disturbance alerts',
      },
      {
        name: 'WRI SBTN Natural Lands Map',
        dataset: 'WRI/SBTN/naturalLands/v1_1/2020',
        version: 'v1.1 (2020 baseline)',
        checkedAt: FIXTURE_RECORDED_AT,
        role: 'Cited reference layer only; not a rule input',
      },
    ],
    headlineCounts: {
      total: plots.length,
      green,
      yellow,
      red,
    },
    ruleFacts: {
      cutoffDate: '2020-12-31',
      cutoffYear: 2020,
      postCutoffStartYear: 2021,
      baselineYear: 2000,
      photoMaxAgeDays: 30,
      currentPhotoYear: 2026,
      checkedAt: FIXTURE_RECORDED_AT,
    },
    knowledgeBase: {
      productOverview:
        'JejakLahan is an EUDR risk-screening and plot-to-lot traceability platform for Indonesian smallholder coffee (HS 0901) and cocoa (HS 1801) built by Team TerraTrace (UII). It connects mobile GPS farm mapping, automated satellite forest screening, collection-point yield caps, EU-ready GeoJSON exports, and scannable QR buyer passports.',
      eudrDeadlines: {
        largeAndMediumOperators: '30 December 2026',
        smallAndMicroProducers: '30 June 2027',
        deforestationCutoffDate: '31 December 2020',
        recordRetentionYears: 5,
        legalBoundary:
          'The EU importer/operator submits the official Due Diligence Statement (DDS) inside the EU TRACES system. JejakLahan prepares verified plot geometry, yield checks, GeoJSON exports, and QR passports — JejakLahan never files DDS or grants blanket certification.',
      },
      article9AndGeoJson: {
        article: 'EUDR Article 9 geolocation & due-diligence evidence requirements',
        pointMaxHa: 4,
        polygonOverHa: 4,
        coordinateDecimals: 6,
        crs: 'WGS84 EPSG:4326',
        geometryRules:
          'Plots up to 4 ha may be exported as a Point or Polygon; plots strictly above 4 ha require a Polygon. Coordinates must have at least 6 decimal places, closed rings, zero holes, and zero self-intersections.',
        commoditiesCovered: ['Coffee (HS 0901)', 'Cocoa (HS 1801)'],
      },
      rulesSummary: [
        {
          id: 'R1',
          name: 'Post-2020 Forest Loss Cutoff',
          behavior:
            'Checks Hansen/UMD GLAD tree-cover loss (2021+) inside land forested on 31 Dec 2020. Any qualifying loss causes a hard Blocked (red) verdict naming hectares and years. Reviewers and photos cannot override R1.',
        },
        {
          id: 'R2',
          name: '2020 Baseline Canopy Cover',
          behavior:
            'Uses year-2000 tree-cover density (>= 10% canopy, >= 0.5 ha FAO threshold) minus 2001-2020 loss. Source outage leaves plot in Review required (yellow) — never Ready.',
        },
        {
          id: 'R3',
          name: 'Legal Right to Farm',
          behavior:
            'Checks WDPA protected areas and Indonesian state forest classification. Overlap or unverified source puts the plot in Review until land title, SKT, or social forestry permit documentation is uploaded.',
        },
        {
          id: 'R4',
          name: 'Farm Record & Integrated Alerts',
          behavior:
            'Requires registered farmer record/consent plus Global Forest Watch integrated alerts check (GLAD-L, GLAD-S2, RADD). Unexplained alerts flag Review.',
        },
        {
          id: 'R5',
          name: 'Field Photo AI Vision (Gemini)',
          behavior:
            'Classifies recent (<= 30 days old) field photos into 6 fixed classes (coffee_under_shade, cocoa_under_shade, open_farm, forest, bare_land, not_a_farm) with all numeric confidence scores stripped. Clears R4 alerts only — never clears R1 or proves 2020 forest baseline.',
        },
      ],
      collectionAndYieldCap: {
        annualYieldCapKgPerHa: 900,
        hardBlockHttpStatus: 409,
        antiMixingRule:
          'Collection points scan the Farmer QR card and enforce a 900 kg/ha annual yield cap to prevent mixing unverified beans into clean lots. Exporting any lot containing a non-ready plot is refused with HTTP 409.',
      },
      indonesiaContextAndStdb: {
        euCoffeeExportSharePct: 30,
        euCocoaExportSharePct: 18,
        smallholderCountMillion: 2.6,
        stdbRegisteredHaMillion: 0.84,
        totalSmallholderHaMillion: 12.6,
        eStdbNote:
          'Supports pre-filling data needed for Indonesia national smallholder registration (e-STDB) and cooperative farm records.',
      },
      privacyAndUuPdp: {
        law: 'Indonesia Personal Data Protection Law (UU PDP No. 27/2022)',
        article: 56,
        implementingRegDate: '16 January 2027',
        rules:
          'Farmers grant explicit consent before GPS mapping; farmer names and phone numbers remain locked inside cooperative Supabase Row-Level Security (RLS) while public buyer passports display pseudonymous Farmer ID codes only.',
      },
      businessModelAndSharia: {
        farmerFeeIdr: 0,
        exporterPricingIdrPerPlot: 'Rp 100,000 to Rp 150,000 per screened plot (paid by exporters/cooperatives)',
        akadPrinciples:
          'Transparent fee structure aligned with Akad Wakalah and Akad Ijarah principles: Rp 0 fee charged to smallholder farmers, and zero-gharar (no hidden scoring or ambiguity) verifiable open-dataset audit trails with SHA-256 passport hashes.',
      },
      teamAndProject:
        'Built by Team TerraTrace, Fakultas Teknologi Industri, Universitas Islam Indonesia (UII): Maya Zeyad Ahmed Qasimi (Architecture, Satellite Rules & AI), Abdullah Noman Mohammed Al-Hamidi (Business Model, Deployment & Supabase Platform), and Aisha Azamat (Field Research, UU PDP & Ethics).',
    },
  };

  return stripConfidence(context, { all: true });
}

export async function buildLiveAssistContext(): Promise<AssistContext> {
  const base = buildAssistContext();
  try {
    const snap = await loadWorkspaceSnapshot();
    let ready = 0;
    let review = 0;
    let blocked = 0;
    const screensSummary: NonNullable<AssistContext['liveWorkspace']>['screens'] = {};

    for (const p of snap.plots) {
      const sc = snap.screensByPlotId[p.id];
      const st = sc?.status ?? 'yellow';
      if (st === 'green') ready += 1;
      else if (st === 'red') blocked += 1;
      else review += 1;

      if (sc) {
        screensSummary[p.id] = {
          status: sc.status,
          checkedAt: sc.checkedAt,
          headlineSentence: sc.headlineSentence,
          hits: sc.hits.map((h) => ({
            rule: h.rule,
            status: h.status,
            reason: h.reason,
            source: h.source,
            version: h.version,
            hectares: h.hectares,
            years: h.years,
            checkedAt: h.checkedAt,
            cleared: h.cleared,
          })),
        };
      }
    }

    const lotsSummary = snap.lots.map((lot) => {
      const lotReady =
        lot.plotIds.length > 0 &&
        lot.plotIds.every((pid) => snap.screensByPlotId[pid]?.status === 'green');
      return {
        id: lot.id,
        name: lot.name,
        buyerLabel: lot.buyerLabel,
        exporterName: lot.exporterName,
        crop: lot.crop,
        hsCode: lot.hsCode,
        cooperativeName: lot.cooperativeName,
        plotIds: lot.plotIds,
        status: lotReady ? ('ready' as const) : ('blocked' as const),
      };
    });

    return stripConfidence(
      {
        ...base,
        liveWorkspace: {
          source: snap.source,
          counts: {
            total: snap.plots.length,
            ready,
            review,
            blocked,
          },
          farms: snap.farms.map((f) => ({
            id: f.id,
            name: f.name,
            region: f.region,
            crop: f.crop,
            cooperativeName: f.cooperativeName,
          })),
          plots: snap.plots.map((p) => ({
            id: p.id,
            name: p.name,
            farmId: p.farmId,
            farmerId: p.farmerId,
            crop: p.crop,
            region: p.region,
            cooperativeName: p.cooperativeName,
            areaHa: p.areaHa,
            plantingYear: p.plantingYear,
            yieldCapKg: p.yieldCapKg,
            hasFarmRecord: p.hasFarmRecord,
            beforeDate: p.beforeDate,
            afterDate: p.afterDate,
          })),
          screens: screensSummary,
          lots: lotsSummary,
          deliveries: snap.deliveries.map((d) => ({
            id: d.id,
            plotId: d.plotId,
            lotId: d.lotId,
            kg: d.kg,
            deliveredAt: d.deliveredAt,
          })),
        },
      },
      { all: true }
    );
  } catch {
    return base;
  }
}

function normalizeQuestion(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function answerPreparedQuestion(
  question: string,
  context: AssistContext
): string | null {
  const norm = normalizeQuestion(question);

  // Q1: counts & statuses
  if (
    norm === normalizeQuestion(PREPARED_QUESTIONS[0]) ||
    norm === normalizeQuestion(LEGACY_PREPARED_QUESTIONS[0])
  ) {
    const greenIds = context.plots
      .filter((p) => context.screens[p.id]?.status === 'green')
      .map((p) => p.id);
    const yellowIds = context.plots
      .filter((p) => context.screens[p.id]?.status === 'yellow')
      .map((p) => p.id);
    const redIds = context.plots
      .filter((p) => context.screens[p.id]?.status === 'red')
      .map((p) => p.id);

    return `Across ${context.headlineCounts.total} screened plots (demo data, checked ${context.ruleFacts.checkedAt}), ${context.headlineCounts.green} are green (${greenIds.join(', ')}; screened: no deforestation detected), ${context.headlineCounts.yellow} is yellow (${yellowIds.join(', ')}; review required), and ${context.headlineCounts.red} are red (${redIds.join(', ')}; blocked).`;
  }

  // Q2: P003 red deforestation
  if (
    norm === normalizeQuestion(PREPARED_QUESTIONS[1]) ||
    norm === normalizeQuestion(LEGACY_PREPARED_QUESTIONS[1])
  ) {
    const p003 = context.screens.P003;
    const r1 = p003?.hits.find((h) => h.rule === 'R1');
    if (!p003 || !r1) return null;
    const years = (r1.years ?? []).join(', ');
    return `Plot P003 is blocked (red) under R1 because post-${context.ruleFacts.cutoffYear} tree cover loss of ${r1.hectares} ha was detected in ${years} inside the ${context.ruleFacts.cutoffYear} forest baseline (source: ${r1.source} ${r1.version}, checked ${r1.checkedAt}).`;
  }

  // Q3: P002 yellow legal/alert
  if (
    norm === normalizeQuestion(PREPARED_QUESTIONS[2]) ||
    norm === normalizeQuestion(LEGACY_PREPARED_QUESTIONS[2])
  ) {
    const p002 = context.screens.P002;
    const r3 = p002?.hits.find((h) => h.rule === 'R3');
    const r4 = p002?.hits.find((h) => h.rule === 'R4');
    if (!p002 || !r3 || !r4) return null;
    const alertDate = context.alertsByPlotId.P002?.[0]?.d ?? '2024-06-15';
    return `Plot P002 is yellow under R3 and R4 (checked ${p002.checkedAt}): R3 flags a ${r3.hectares} ha overlap inside state forest area (class HL) in ${r3.source} ${r3.version}, which requires documenting the right to farm; R4 flags an unconfirmed ${r4.hectares} ha high-confidence disturbance alert dated ${alertDate} in ${r4.source}, which can be cleared with a verified field photo within ${context.ruleFacts.photoMaxAgeDays} days or a farm delivery record when R1 and R2 are clean.`;
  }

  // Q4: LOT-DEMO-A/B & P005 yield cap
  if (
    norm === normalizeQuestion(PREPARED_QUESTIONS[3]) ||
    norm === normalizeQuestion(LEGACY_PREPARED_QUESTIONS[3])
  ) {
    const lotA = context.lots.find((l) => l.lot.id === 'LOT-DEMO-A');
    const lotB = context.lots.find((l) => l.lot.id === 'LOT-DEMO-B');
    const p005 = context.plotSummaries.find((s) => s.plotId === 'P005');
    if (!lotA || !lotB || !p005) return null;
    return `LOT-DEMO-A is ${lotA.status} with ${lotA.plotCount} green plots (${lotA.lot.plotIds.join(', ')}). LOT-DEMO-B is ${lotB.status} because P003 is red (${lotB.redCount} red, ${lotB.greenCount} green). On plot P005, ${p005.deliveredKg} kg has been delivered against a ${p005.capKg} kg yield cap, leaving ${p005.remainingKg} kg remaining.`;
  }

  // Q5: photo / 2020 baseline rule
  if (
    norm === normalizeQuestion(PREPARED_QUESTIONS[4]) ||
    norm === normalizeQuestion(LEGACY_PREPARED_QUESTIONS[4])
  ) {
    return `No. A ${context.ruleFacts.currentPhotoYear} field photo records present land use only (captured within ${context.ruleFacts.photoMaxAgeDays} days of upload) and says nothing about the ${context.ruleFacts.cutoffYear} forest baseline. It can clear R4 only when R1 and R2 found no post-${context.ruleFacts.cutoffYear} loss, and it never clears R1, R2, or R3 or turns a red plot green.`;
  }

  return null;
}

const OUT_OF_SCOPE_PATTERNS = [
  /\bweather\b/i,
  /\bcuaca\b/i,
  /\bforecast\b/i,
  /\brain(?:fall)?\b/i,
  /\btemperature\b/i,
  /\bhumidity\b/i,
  /\bstock\s+market\b/i,
  /\bcrypto(?:currency)?\b/i,
  /\bbitcoin\b/i,
  /\bsports?\b/i,
  /\bfootball\b/i,
  /\bsoccer\b/i,
  /\brecipe\b/i,
  /\bresep\b/i,
  /\belection\b/i,
  /\bhoroscope\b/i,
  /\bcelebrity\b/i,
];

const JEJAKLAHAN_CONTEXT_HINTS = [
  /\bjejaklahan\b/i,
  /\beudr\b/i,
  /\bplot(?:s)?\b/i,
  /\blahan\b/i,
  /\blot(?:s)?\b/i,
  /\bcoffee\b|\bkopi\b/i,
  /\bcocoa\b|\bkakao\b/i,
  /\bdeforestation\b|\bdeforestasi\b/i,
  /\bhansen\b|\bgfw\b|\bgeojson\b|\bstdb\b|\buu\s*pdp\b|\bsharia\b|\bsyariah\b/i,
];

export function isOutOfScopeQuestion(
  question: string,
  context: AssistContext
): boolean {
  if (answerPreparedQuestion(question, context) !== null) {
    return false;
  }

  if (JEJAKLAHAN_CONTEXT_HINTS.some((pattern) => pattern.test(question))) {
    return false;
  }

  return OUT_OF_SCOPE_PATTERNS.some((pattern) => pattern.test(question));
}
