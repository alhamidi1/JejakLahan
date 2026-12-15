import type { Delivery, GeoJsonGeometry, PlotStatus, RuleHit, ScreenResult } from '@/lib/rules/types';

export type CropType = 'coffee' | 'cocoa';
export type UserRole = 'exporter' | 'cooperative' | 'mapper' | 'collection_point' | 'reviewer';

export interface SeedFarm {
  id: string;
  name: string;
  producerName: string;
  region: string;
  country: string;
  crop: CropType;
  cooperativeName: string;
  isExample: boolean;
}

export interface SeedFarmer {
  id: string;
  fullName: string;
  phone: string;
  farmId: string;
  cooperativeName: string;
  consentSigned: boolean;
  consentAt: string;
  consentVersion: string;
}

export interface RealPlot {
  id: string;
  name: string;
  farmId: string;
  farmName: string;
  farmerId: string;
  crop: CropType;
  region: string;
  cooperativeName: string;
  areaHa: number;
  plantingYear: number;
  hasFarmRecord: boolean;
  yieldCapKg: number;
  geometry: GeoJsonGeometry;
  isReal: boolean;
  isExample: boolean;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  beforeDate?: string;
  afterDate?: string;
  mappedBy: string;
}

export interface RealLot {
  id: string;
  name: string;
  buyerLabel: string;
  exporterName: string;
  crop: CropType;
  hsCode: string;
  cooperativeName: string;
  plotIds: string[];
  isReal: boolean;
  isExample: boolean;
  shariaAkad: string;
}

export interface RealDelivery extends Delivery {
  lotId: string;
  farmerId?: string;
  beanForm: 'green_bean' | 'parchment' | 'dry_cocoa';
  overYieldCap: boolean;
  recordedBy: string;
}

export interface SeedReview {
  plotId: string;
  reviewerName: string;
  decision: 'cleared_to_green' | 'confirmed_red' | 'request_more_evidence';
  note: string;
  evidenceRef?: string;
  createdAt: string;
}

function makeBoxPolygon(centerLon: number, centerLat: number, halfWidthDeg: number, halfHeightDeg: number): GeoJsonGeometry {
  const w = Number((centerLon - halfWidthDeg).toFixed(6));
  const e = Number((centerLon + halfWidthDeg).toFixed(6));
  const s = Number((centerLat - halfHeightDeg).toFixed(6));
  const n = Number((centerLat + halfHeightDeg).toFixed(6));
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

export const SEED_FARMS: SeedFarm[] = [
  {
    id: 'FARM-LAMPUNG',
    name: 'Koperasi Bukit Barisan Lampung',
    producerName: 'Koperasi Bukit Barisan Lampung',
    region: 'Lampung Barat, Sumatra',
    country: 'ID',
    crop: 'coffee',
    cooperativeName: 'Koperasi Bukit Barisan',
    isExample: false,
  },
  {
    id: 'FARM-KINTAMANI',
    name: 'Koperasi Kopi Kintamani',
    producerName: 'Koperasi Kopi Kintamani',
    region: 'Bangli, Bali',
    country: 'ID',
    crop: 'coffee',
    cooperativeName: 'Koperasi Kopi Kintamani',
    isExample: false,
  },
  {
    id: 'FARM-TEMANGGUNG',
    name: 'BUMDes Makmur Temanggung',
    producerName: 'BUMDes Makmur Temanggung',
    region: 'Temanggung, Central Java',
    country: 'ID',
    crop: 'coffee',
    cooperativeName: 'BUMDes Makmur Temanggung',
    isExample: false,
  },
  {
    id: 'FARM-LUWU',
    name: 'Koperasi Kakao Luwu',
    producerName: 'Koperasi Kakao Luwu',
    region: 'Luwu, South Sulawesi',
    country: 'ID',
    crop: 'cocoa',
    cooperativeName: 'Koperasi Kakao Luwu',
    isExample: false,
  },
];

export const SEED_FARMERS: SeedFarmer[] = [
  {
    id: 'F-0101',
    fullName: 'Hendra Wijaya',
    phone: '+62-812-7100-0101',
    farmId: 'FARM-LAMPUNG',
    cooperativeName: 'Koperasi Bukit Barisan',
    consentSigned: true,
    consentAt: '2026-12-10T08:30:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0102',
    fullName: 'Suryadi Pratama',
    phone: '+62-812-7100-0102',
    farmId: 'FARM-LAMPUNG',
    cooperativeName: 'Koperasi Bukit Barisan',
    consentSigned: true,
    consentAt: '2026-12-10T09:15:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0201',
    fullName: 'I Wayan Sudarma',
    phone: '+62-813-3900-0201',
    farmId: 'FARM-KINTAMANI',
    cooperativeName: 'Koperasi Kopi Kintamani',
    consentSigned: true,
    consentAt: '2026-12-11T07:45:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0202',
    fullName: 'Slamet Santoso',
    phone: '+62-815-4200-0202',
    farmId: 'FARM-TEMANGGUNG',
    cooperativeName: 'BUMDes Makmur Temanggung',
    consentSigned: true,
    consentAt: '2026-12-11T10:20:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0203',
    fullName: 'Murtini Lestari',
    phone: '+62-815-4200-0203',
    farmId: 'FARM-TEMANGGUNG',
    cooperativeName: 'BUMDes Makmur Temanggung',
    consentSigned: true,
    consentAt: '2026-12-12T08:00:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0301',
    fullName: 'Baharuddin Malik',
    phone: '+62-811-4400-0301',
    farmId: 'FARM-LUWU',
    cooperativeName: 'Koperasi Kakao Luwu',
    consentSigned: true,
    consentAt: '2026-12-12T09:30:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0302',
    fullName: 'Nurhayati Rahman',
    phone: '+62-811-4400-0302',
    farmId: 'FARM-LUWU',
    cooperativeName: 'Koperasi Kakao Luwu',
    consentSigned: true,
    consentAt: '2026-12-12T10:15:00Z',
    consentVersion: 'UU-PDP-v1',
  },
  {
    id: 'F-0303',
    fullName: 'Arifuddin Tahir',
    phone: '+62-811-4400-0303',
    farmId: 'FARM-LUWU',
    cooperativeName: 'Koperasi Kakao Luwu',
    consentSigned: true,
    consentAt: '2026-12-13T07:50:00Z',
    consentVersion: 'UU-PDP-v1',
  },
];

export const SEED_REAL_PLOTS: RealPlot[] = [
  {
    id: 'R01',
    name: 'R01 · Lampung Barat Boundary',
    farmId: 'FARM-LAMPUNG',
    farmName: 'Koperasi Bukit Barisan',
    farmerId: 'F-0101',
    crop: 'coffee',
    region: 'Lampung Barat, Sumatra',
    cooperativeName: 'Koperasi Bukit Barisan',
    areaHa: 4.89,
    plantingYear: 2022,
    hasFarmRecord: true,
    yieldCapKg: Math.round(4.89 * 900),
    geometry: makeBoxPolygon(104.06734, -5.30192, 0.001, 0.00099),
    isReal: true,
    isExample: false,
    beforeImageUrl: '/evidence/r01-before-2021-06-27.jpg',
    afterImageUrl: '/evidence/r01-after-2025-07-11.jpg',
    beforeDate: '2021-06-27',
    afterDate: '2025-07-11',
    mappedBy: 'Maya Qasimi (Ground Truth)',
  },
  {
    id: 'R02',
    name: 'R02 · Lampung Barat Clearing',
    farmId: 'FARM-LAMPUNG',
    farmName: 'Koperasi Bukit Barisan',
    farmerId: 'F-0102',
    crop: 'coffee',
    region: 'Lampung Barat, Sumatra',
    cooperativeName: 'Koperasi Bukit Barisan',
    areaHa: 5.82,
    plantingYear: 2023,
    hasFarmRecord: true,
    yieldCapKg: Math.round(5.82 * 900),
    geometry: makeBoxPolygon(104.082, -5.30737, 0.00109, 0.00108),
    isReal: true,
    isExample: false,
    beforeImageUrl: '/evidence/r02-before-2021-06-27.jpg',
    afterImageUrl: '/evidence/r02-after-2025-07-11.jpg',
    beforeDate: '2021-06-27',
    afterDate: '2025-07-11',
    mappedBy: 'Maya Qasimi (Ground Truth)',
  },
  {
    id: 'C-01',
    name: 'C-01 · Kintamani Terrace North',
    farmId: 'FARM-KINTAMANI',
    farmName: 'Koperasi Kopi Kintamani',
    farmerId: 'F-0201',
    crop: 'coffee',
    region: 'Bangli, Bali',
    cooperativeName: 'Koperasi Kopi Kintamani',
    areaHa: 2.4,
    plantingYear: 2016,
    hasFarmRecord: true,
    yieldCapKg: Math.round(2.4 * 900),
    geometry: makeBoxPolygon(115.3245, -8.2312, 0.00072, 0.00068),
    isReal: true,
    isExample: false,
    mappedBy: 'Village Mapper (Bali)',
  },
  {
    id: 'C-02',
    name: 'C-02 · Temanggung Shade Robusta',
    farmId: 'FARM-TEMANGGUNG',
    farmName: 'BUMDes Makmur Temanggung',
    farmerId: 'F-0202',
    crop: 'coffee',
    region: 'Temanggung, Central Java',
    cooperativeName: 'BUMDes Makmur Temanggung',
    areaHa: 1.8,
    plantingYear: 2015,
    hasFarmRecord: true,
    yieldCapKg: Math.round(1.8 * 900),
    geometry: makeBoxPolygon(110.1742, -7.3185, 0.00062, 0.00059),
    isReal: true,
    isExample: false,
    mappedBy: 'Village Mapper (Temanggung)',
  },
  {
    id: 'C-03',
    name: 'C-03 · Temanggung Ridge Review',
    farmId: 'FARM-TEMANGGUNG',
    farmName: 'BUMDes Makmur Temanggung',
    farmerId: 'F-0203',
    crop: 'coffee',
    region: 'Temanggung, Central Java',
    cooperativeName: 'BUMDes Makmur Temanggung',
    areaHa: 2.1,
    plantingYear: 2018,
    hasFarmRecord: false,
    yieldCapKg: Math.round(2.1 * 900),
    geometry: makeBoxPolygon(110.1814, -7.3118, 0.00068, 0.00063),
    isReal: true,
    isExample: false,
    mappedBy: 'Village Mapper (Temanggung)',
  },
  {
    id: 'K-01',
    name: 'K-01 · Luwu Utara Agroforestry Cocoa',
    farmId: 'FARM-LUWU',
    farmName: 'Koperasi Kakao Luwu',
    farmerId: 'F-0301',
    crop: 'cocoa',
    region: 'Luwu, South Sulawesi',
    cooperativeName: 'Koperasi Kakao Luwu',
    areaHa: 3.1,
    plantingYear: 2014,
    hasFarmRecord: true,
    yieldCapKg: Math.round(3.1 * 900),
    geometry: makeBoxPolygon(120.342, -2.548, 0.00081, 0.00077),
    isReal: true,
    isExample: false,
    mappedBy: 'Village Mapper (Luwu)',
  },
  {
    id: 'K-02',
    name: 'K-02 · Luwu Timur Heritage Cocoa',
    farmId: 'FARM-LUWU',
    farmName: 'Koperasi Kakao Luwu',
    farmerId: 'F-0302',
    crop: 'cocoa',
    region: 'Luwu, South Sulawesi',
    cooperativeName: 'Koperasi Kakao Luwu',
    areaHa: 2.6,
    plantingYear: 2017,
    hasFarmRecord: true,
    yieldCapKg: Math.round(2.6 * 900),
    geometry: makeBoxPolygon(120.892, -2.621, 0.00075, 0.00071),
    isReal: true,
    isExample: false,
    mappedBy: 'Village Mapper (Luwu)',
  },
  {
    id: 'K-03',
    name: 'K-03 · Luwu Forest Margin Cocoa',
    farmId: 'FARM-LUWU',
    farmName: 'Koperasi Kakao Luwu',
    farmerId: 'F-0303',
    crop: 'cocoa',
    region: 'Luwu, South Sulawesi',
    cooperativeName: 'Koperasi Kakao Luwu',
    areaHa: 2.9,
    plantingYear: 2019,
    hasFarmRecord: false,
    yieldCapKg: Math.round(2.9 * 900),
    geometry: makeBoxPolygon(120.368, -2.562, 0.00079, 0.00074),
    isReal: true,
    isExample: false,
    mappedBy: 'Village Mapper (Luwu)',
  },
];

function makeHits(
  status: PlotStatus,
  r1Reason: string,
  opts: {
    lossHa?: number;
    lossYears?: number[];
    r3Status?: PlotStatus;
    r3Reason?: string;
    r4Status?: PlotStatus;
    r4Reason?: string;
  } = {}
): RuleHit[] {
  const checkedAt = '2026-12-15T06:00:00Z';
  const hits: RuleHit[] = [
    {
      rule: 'R1',
      status: opts.lossHa && opts.lossHa > 0 ? 'red' : 'green',
      reason: r1Reason,
      source: 'umd_tree_cover_loss',
      version: 'v1.13',
      checkedAt,
      window: '2021-2025',
      ...(typeof opts.lossHa === 'number' ? { hectares: opts.lossHa } : {}),
      ...(opts.lossYears ? { years: opts.lossYears } : {}),
    },
    {
      rule: 'R2',
      status: 'green',
      reason: '2020 baseline canopy verified prior to cut-off',
      source: 'umd_tree_cover_density_2000',
      version: 'v1.6',
      checkedAt,
    },
    {
      rule: 'R3',
      status: opts.r3Status ?? 'green',
      reason: opts.r3Reason ?? 'No protected area overlap flagged against WDPA',
      source: 'protected_areas_wdpa',
      version: 'v1.13',
      checkedAt,
    },
    {
      rule: 'R4',
      status: opts.r4Status ?? 'green',
      reason: opts.r4Reason ?? 'No recent unexplained disturbance alert',
      source: 'gfw_integrated_alerts',
      version: 'latest',
      checkedAt,
    },
  ];
  if (status === 'red' && hits[0].status !== 'red') {
    hits[0].status = 'red';
  }
  return hits;
}

export const SEED_REAL_SCREENS: Record<string, ScreenResult & { headlineSentence: string }> = {
  R01: {
    plotId: 'R01',
    status: 'red',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Blocked (R1): 2.14 ha tree cover loss detected in 2022–2024 (after 31 Dec 2020) in Hansen/UMD GLAD v1.13; confirmed in before/after satellite imagery.',
    hits: makeHits('red', 'Post-2020 tree cover loss detected (2.14 ha across 2022–2024)', {
      lossHa: 2.14,
      lossYears: [2022, 2023, 2024],
    }),
  },
  R02: {
    plotId: 'R02',
    status: 'red',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Blocked (R1): 3.45 ha forest clearing detected after 31 Dec 2020 in Hansen/UMD GLAD v1.13; visible between 27 Jun 2021 and 11 Jul 2025.',
    hits: makeHits('red', 'Post-2020 forest clearing detected (3.45 ha across 2022–2024)', {
      lossHa: 3.45,
      lossYears: [2022, 2023, 2024],
    }),
  },
  'C-01': {
    plotId: 'C-01',
    status: 'green',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Screened: no deforestation detected after 31 Dec 2020 in Hansen/UMD GLAD v1.13; cooperative farm record and UU PDP consent verified.',
    hits: makeHits('green', 'No tree cover loss recorded after 31 Dec 2020'),
  },
  'C-02': {
    plotId: 'C-02',
    status: 'green',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Screened: no deforestation detected after 31 Dec 2020 in Hansen/UMD GLAD v1.13; shade agroforestry since 2015.',
    hits: makeHits('green', 'No tree cover loss recorded after 31 Dec 2020'),
  },
  'C-03': {
    plotId: 'C-03',
    status: 'yellow',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Review required (R4): recent GFW disturbance alert overlaps edge pixel and farm record is incomplete; requires reviewer confirmation or field photo.',
    hits: makeHits('yellow', 'No tree cover loss recorded after 31 Dec 2020', {
      r4Status: 'yellow',
      r4Reason: 'Unexplained recent disturbance alert and missing farm record',
    }),
  },
  'K-01': {
    plotId: 'K-01',
    status: 'green',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Screened: no deforestation detected after 31 Dec 2020 in Hansen/UMD GLAD v1.13; heritage cocoa canopy established 2014.',
    hits: makeHits('green', 'No tree cover loss recorded after 31 Dec 2020'),
  },
  'K-02': {
    plotId: 'K-02',
    status: 'green',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Screened: no deforestation detected after 31 Dec 2020 in Hansen/UMD GLAD v1.13; zero protected-area overlap.',
    hits: makeHits('green', 'No tree cover loss recorded after 31 Dec 2020'),
  },
  'K-03': {
    plotId: 'K-03',
    status: 'yellow',
    checkedAt: '2026-12-15T06:00:00Z',
    headlineSentence:
      'Review required (R3, R4): plot borders state forest buffer; upload land-use right (SKT / Social Forestry) and field photo.',
    hits: makeHits('yellow', 'No tree cover loss recorded after 31 Dec 2020', {
      r3Status: 'yellow',
      r3Reason: 'State forest margin overlap requires SKT or social forestry permit',
      r4Status: 'yellow',
      r4Reason: 'Recent boundary pruning alert requires field confirmation',
    }),
  },
};

export const SEED_REAL_LOTS: RealLot[] = [
  {
    id: 'LOT-KINTAMANI-01',
    name: 'Kintamani & Temanggung Coffee Export Lot',
    buyerLabel: 'Nordic Roast GmbH (Hamburg, EU)',
    exporterName: 'PT Nusantara Origin Exports',
    crop: 'coffee',
    hsCode: '0901',
    cooperativeName: 'Koperasi Kopi Kintamani',
    plotIds: ['C-01', 'C-02'],
    isReal: true,
    isExample: false,
    shariaAkad: 'Akad Wakalah & Ijarah — Rp 0 Farmer Fee',
  },
  {
    id: 'LOT-LUWU-COCOA-01',
    name: 'Luwu Sustainable Cocoa Bean Lot',
    buyerLabel: 'Antwerp Cacao Trading NV (Belgium, EU)',
    exporterName: 'PT Nusantara Origin Exports',
    crop: 'cocoa',
    hsCode: '1801',
    cooperativeName: 'Koperasi Kakao Luwu',
    plotIds: ['K-01', 'K-02'],
    isReal: true,
    isExample: false,
    shariaAkad: 'Akad Wakalah & Ijarah — Rp 0 Farmer Fee',
  },
  {
    id: 'LOT-LAMPUNG-BLOCKED',
    name: 'Lampung Barat Mixed Lot (Hold)',
    buyerLabel: 'Rotterdam Bean Importers BV (Netherlands, EU)',
    exporterName: 'PT Nusantara Origin Exports',
    crop: 'coffee',
    hsCode: '0901',
    cooperativeName: 'Koperasi Bukit Barisan',
    plotIds: ['R01', 'C-02'],
    isReal: true,
    isExample: false,
    shariaAkad: 'Akad Wakalah & Ijarah — Rp 0 Farmer Fee',
  },
];

export const SEED_REAL_DELIVERIES: RealDelivery[] = [
  {
    id: 'DEL-KINT-001',
    lotId: 'LOT-KINTAMANI-01',
    plotId: 'C-01',
    farmerId: 'F-0201',
    kg: 1250,
    beanForm: 'green_bean',
    overYieldCap: false,
    recordedBy: 'Collection Point Kintamani',
    deliveredAt: '2026-12-13T10:15:00Z',
    mock: true,
  },
  {
    id: 'DEL-KINT-002',
    lotId: 'LOT-KINTAMANI-01',
    plotId: 'C-02',
    farmerId: 'F-0202',
    kg: 940,
    beanForm: 'green_bean',
    overYieldCap: false,
    recordedBy: 'Collection Point Temanggung',
    deliveredAt: '2026-12-13T14:20:00Z',
    mock: true,
  },
  {
    id: 'DEL-LUWU-001',
    lotId: 'LOT-LUWU-COCOA-01',
    plotId: 'K-01',
    farmerId: 'F-0301',
    kg: 1620,
    beanForm: 'dry_cocoa',
    overYieldCap: false,
    recordedBy: 'Collection Point Luwu Utara',
    deliveredAt: '2026-12-14T09:10:00Z',
    mock: true,
  },
  {
    id: 'DEL-LUWU-002',
    lotId: 'LOT-LUWU-COCOA-01',
    plotId: 'K-02',
    farmerId: 'F-0302',
    kg: 1180,
    beanForm: 'dry_cocoa',
    overYieldCap: false,
    recordedBy: 'Collection Point Luwu Timur',
    deliveredAt: '2026-12-14T11:45:00Z',
    mock: true,
  },
];
