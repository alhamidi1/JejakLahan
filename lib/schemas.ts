import { z } from 'zod';
import { PHOTO_CLASSES } from '@/lib/rules/types';

export interface StripConfidenceOptions {
  /** When true (e.g. Gemini responses), removes any `confidence` property regardless of type. */
  all?: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively clones `value` while removing any `confidence` property whose value
 * is a number (or any `confidence` property when `options.all` is true).
 * Preserves non-numeric GFW alert confidence strings (e.g. "high", "highest") by default.
 */
export function stripConfidence<T>(value: T, options: StripConfidenceOptions = {}): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripConfidence(item, options)) as unknown as T;
  }

  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'confidence') {
        if (options.all || typeof entry === 'number') {
          continue;
        }
      }
      out[key] = stripConfidence(entry, options);
    }
    return out as T;
  }

  return value;
}

export const GeoJsonPositionSchema = z.union([
  z.tuple([z.number().finite(), z.number().finite()]),
  z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
]);

export const GeoJsonPointSchema = z.object({
  type: z.literal('Point'),
  coordinates: GeoJsonPositionSchema,
});

export const GeoJsonPolygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(GeoJsonPositionSchema).min(4)).min(1),
});

export const GeoJsonMultiPolygonSchema = z.object({
  type: z.literal('MultiPolygon'),
  coordinates: z.array(z.array(z.array(GeoJsonPositionSchema).min(4)).min(1)).min(1),
});

export const GeoJsonGeometrySchema = z.discriminatedUnion('type', [
  GeoJsonPointSchema,
  GeoJsonPolygonSchema,
  GeoJsonMultiPolygonSchema,
]);

export const PlotStatusSchema = z.enum(['green', 'yellow', 'red']);
export const RuleIdSchema = z.enum(['R1', 'R2', 'R3', 'R4', 'R5']);
export const PhotoClassSchema = z.enum(PHOTO_CLASSES);

export const ScreenRequestSchema = z
  .object({
    plotId: z.string().min(1).optional(),
    plotName: z.string().min(1).optional(),
    areaHa: z.number().positive().finite().optional(),
    geometry: GeoJsonGeometrySchema.optional(),
    hasFarmRecord: z.boolean().optional(),
    mode: z.enum(['live', 'cached']).optional(),
  })
  .refine((data) => Boolean(data.plotId || data.geometry), {
    message: 'Either plotId or geometry must be provided',
  });

export const RuleHitSchema = z.object({
  rule: RuleIdSchema,
  status: PlotStatusSchema,
  reason: z.string().min(1),
  source: z.string().min(1),
  version: z.string().optional(),
  checkedAt: z.string().min(1),
  window: z.string().optional(),
  hectares: z.number().nonnegative().finite().optional(),
  years: z.array(z.number().int()).optional(),
  cleared: z.boolean().optional(),
  photoClass: PhotoClassSchema.optional(),
  photoReason: z.string().optional(),
  photoCapturedAt: z.string().optional(),
  photoUnavailable: z.boolean().optional(),
});

export const SbtnCitedSchema = z.object({
  classification: z.string(),
  natural: z.boolean(),
  source: z.string(),
  version: z.string(),
  checkedAt: z.string(),
  note: z.string(),
});

export const ScreenResponseSchema = z.object({
  plotId: z.string().min(1),
  status: PlotStatusSchema,
  hits: z.array(RuleHitSchema),
  checkedAt: z.string().min(1),
  mode: z.enum(['live', 'cached']).optional(),
  cached: z.boolean().optional(),
  mock: z.boolean().optional(),
  sbtnCited: SbtnCitedSchema.optional(),
});

export const DiagSourceStatusSchema = z.object({
  ok: z.boolean(),
  dataset: z.string().min(1),
  version: z.string().min(1),
  checkedAt: z.string().min(1),
  error: z.string().optional(),
});

export const DiagResponseSchema = z.object({
  ok: z.boolean(),
  mode: z.enum(['live', 'cached']),
  missing: z.array(z.string()),
  missingSources: z.array(z.string()),
  checkedAt: z.string().min(1),
  sources: z.record(z.string(), DiagSourceStatusSchema).optional(),
  cacheAgeSeconds: z.number().nonnegative().nullable().optional(),
  upstreamCalls: z.number().int().nonnegative().optional(),
  ai: z
    .object({
      ok: z.boolean(),
      model: z.string().nullable(),
      chain: z.array(z.string()),
      failure: z.string().optional(),
      reason: z.string().optional(),
      attempts: z.array(z.object({ model: z.string(), failure: z.string(), detail: z.string() })),
      checkedAt: z.string().min(1),
    })
    .optional(),
});

export const DeliveryRequestSchema = z.object({
  plotId: z.string().min(1),
  lotId: z.string().min(1).optional(),
  kg: z.number().positive().finite(),
  deliveredAt: z.string().min(1).optional(),
});

export const AssistMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(2000),
});

export const AssistRequestSchema = z.object({
  question: z.string().trim().min(1).max(500),
  plotId: z.string().min(1).optional(),
  lotId: z.string().min(1).optional(),
  mode: z.enum(['live', 'cached']).optional(),
  history: z.array(AssistMessageSchema).max(16).optional(),
  currentPath: z.string().max(200).optional(),
});

export const AssistResponseSchema = z.object({
  answer: z.string().min(1),
  verified: z.boolean(),
  unmatchedNumbers: z.array(z.string()),
  refused: z.boolean(),
  modelUsed: z.string().min(1),
  fallbackUsed: z.boolean(),
  mode: z.enum(['live', 'cached']),
  checkedAt: z.string().min(1),
  unavailable: z.boolean().optional(),
  unavailableReason: z.string().optional(),
});

export const PhotoRequestSchema = z.object({
  imageBase64: z.string().min(1),
  mimeType: z.string().min(1).default('image/jpeg'),
  capturedAt: z.string().min(1),
  uploadedAt: z.string().min(1).optional(),
  plotId: z.string().min(1).optional(),
});

export const PhotoModelOutputSchema = z.object({
  class: PhotoClassSchema,
  reason: z.string().min(1),
  visible_evidence: z.string().min(1),
});

export const PhotoResponseSchema = z.object({
  ok: z.boolean(),
  attached: z.boolean(),
  unavailable: z.boolean().optional(),
  message: z.string().min(1),
  data: PhotoModelOutputSchema.extend({
    capturedAt: z.string().min(1),
    uploadedAt: z.string().min(1).optional(),
  }).nullable(),
  modelUsed: z.string().optional(),
  fallbackUsed: z.boolean().optional(),
  checkedAt: z.string().min(1),
});

export type ScreenRequest = z.infer<typeof ScreenRequestSchema>;
export type ScreenResponse = z.infer<typeof ScreenResponseSchema>;
export type DiagResponse = z.infer<typeof DiagResponseSchema>;
export type DeliveryRequest = z.infer<typeof DeliveryRequestSchema>;
export type AssistMessage = z.infer<typeof AssistMessageSchema>;
export type AssistRequest = z.infer<typeof AssistRequestSchema>;
export type AssistResponse = z.infer<typeof AssistResponseSchema>;
export type PhotoRequest = z.infer<typeof PhotoRequestSchema>;
export type PhotoModelOutput = z.infer<typeof PhotoModelOutputSchema>;
export type PhotoResponse = z.infer<typeof PhotoResponseSchema>;
