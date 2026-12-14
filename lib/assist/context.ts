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
  };

  return stripConfidence(context, { all: true });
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
  /\bforecast\b/i,
  /\brain(?:fall)?\b/i,
  /\btemperature\b/i,
  /\bhumidity\b/i,
  /\bprice(?:s)?\b/i,
  /\bmarket\b/i,
  /\bstock\b/i,
  /\bcrypto\b/i,
  /\bsports?\b/i,
  /\brecipe\b/i,
  /\belection\b/i,
];

const IN_SCOPE_DOMAIN_PATTERNS = [
  /\bplot(?:s)?\b/i,
  /\bp00[1-8]\b/i,
  /\blot(?:-demo-[ab])?\b/i,
  /\bfarm(?:s|er)?\b/i,
  /\beudr\b/i,
  /\bdeforestation\b/i,
  /\bforest\b/i,
  /\bbaseline\b/i,
  /\b2020\b/,
  /\b2026\b/,
  /\bscreen(?:ed|ing)?\b/i,
  /\bstatus(?:es)?\b/i,
  /\bgreen\b/i,
  /\byellow\b/i,
  /\bred\b/i,
  /\br[1-5]\b/i,
  /\bshipment(?:s)?\b/i,
  /\bseason\s+limit\b/i,
  /\bvolume\s+limit\b/i,
  /\balert(?:s)?\b/i,
  /\bphoto\b/i,
  /\byield\b/i,
  /\bcap\b/i,
  /\bkg\b/i,
  /\bdeliver(?:y|ies|ed)\b/i,
  /\bhansen\b/i,
  /\bgfw\b/i,
  /\bsbtn\b/i,
  /\bwdpa\b/i,
  /\bexport\b/i,
  /\bgeojson\b/i,
  /\bpassport\b/i,
  /\blampung\b/i,
  /\bsumber\s+jaya\b/i,
  /\bway\s+tenong\b/i,
  /\bsukau\b/i,
  /\bhectare(?:s)?\b/i,
  /\bsource(?:s)?\b/i,
  /\bdataset(?:s)?\b/i,
  /\bdds\b/i,
  /\brule(?:s)?\b/i,
  /\bprotected\b/i,
];

export function isOutOfScopeQuestion(
  question: string,
  context: AssistContext
): boolean {
  if (answerPreparedQuestion(question, context) !== null) {
    return false;
  }

  if (OUT_OF_SCOPE_PATTERNS.some((pattern) => pattern.test(question))) {
    return true;
  }

  return !IN_SCOPE_DOMAIN_PATTERNS.some((pattern) => pattern.test(question));
}
