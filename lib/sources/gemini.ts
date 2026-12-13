// Server-side @google/genai 3.9.0 wrapper (docs/build/04-sources.md §4.4; G6, G13).
// Never import or call from client code.

import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { PHOTO_CLASSES, type ErrorKind, type PhotoClass, type PhotoData } from '@/lib/rules/types';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-4-neon';
export const PHOTO_MAX_AGE_DAYS = 30;
export const ASSIST_REFUSAL_MESSAGE =
  'I cannot answer that from the available screening and lot records.';

const PhotoOutputSchema = z.object({
  class: z.enum(PHOTO_CLASSES),
  reason: z.string().trim().min(1),
  visible_evidence: z.string().trim().min(1),
});

export interface PhotoValidationSuccess {
  ok: true;
  attached: true;
  data: PhotoData & { class: PhotoClass };
}

export interface PhotoValidationFailure {
  ok: false;
  attached: false;
  message: 'photo check unavailable';
  error?: string;
}

export type PhotoValidationResult = PhotoValidationSuccess | PhotoValidationFailure;

export interface ClassifyPhotoResult {
  ok: boolean;
  attached: boolean;
  data?: PhotoData & { class: PhotoClass };
  message?: 'photo check unavailable';
  modelUsed: string | null;
  fallbackUsed: boolean;
  errorKind?: ErrorKind;
}

export interface AssistGeminiResult {
  ok: boolean;
  answer: string | null;
  modelUsed: string | null;
  fallbackUsed: boolean;
  errorKind?: ErrorKind;
  message?: string;
}

function assertServerOnly(): void {
  if (typeof window !== 'undefined') {
    throw new Error('Gemini client is server-only');
  }
}

/**
 * Recursively removes any `confidence` property from an object/array tree (G6).
 */
export function stripConfidence<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripConfidence(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k.toLowerCase() === 'confidence') {
      continue;
    }
    out[k] = stripConfidence(v);
  }
  return out as T;
}

function parseRawJson(raw: unknown): unknown {
  if (typeof raw !== 'string') {
    return raw;
  }
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function isWithinCaptureWindow(capturedAt: string, uploadedAt: string): boolean {
  const capturedMs = Date.parse(capturedAt);
  const uploadedMs = Date.parse(uploadedAt);
  if (Number.isNaN(capturedMs) || Number.isNaN(uploadedMs)) {
    return false;
  }
  const diffMs = uploadedMs - capturedMs;
  const maxAgeMs = PHOTO_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
  const futureToleranceMs = 5 * 60 * 1000;
  return diffMs >= -futureToleranceMs && diffMs <= maxAgeMs;
}

export function parseAndValidatePhotoResponse(
  raw: unknown,
  capturedAt: string,
  uploadedAt: string = new Date().toISOString()
): PhotoValidationResult {
  if (!isWithinCaptureWindow(capturedAt, uploadedAt)) {
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      error: 'Photo capture date is invalid or outside the 30-day window',
    };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = parseRawJson(raw);
  } catch {
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      error: 'Invalid JSON from model',
    };
  }

  const sanitized = stripConfidence(parsedRaw);
  const checked = PhotoOutputSchema.safeParse(sanitized);
  if (!checked.success) {
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      error: 'Photo classification failed schema validation',
    };
  }

  const data = stripConfidence({
    class: checked.data.class,
    reason: checked.data.reason,
    visible_evidence: checked.data.visible_evidence,
    capturedAt,
    uploadedAt,
  });

  return {
    ok: true,
    attached: true,
    data,
  };
}

function classifyGeminiError(err: unknown): ErrorKind {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  if (msg.includes('429') || msg.includes('rate') || msg.includes('quota')) {
    return 'rate_limit';
  }
  if (msg.includes('timeout') || msg.includes('abort')) {
    return 'timeout';
  }
  return 'error';
}

function getClient(injected?: GoogleGenAI): GoogleGenAI | null {
  if (injected) return injected;
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

async function runWithModelFallback(
  client: GoogleGenAI,
  invoke: (model: string) => Promise<string | undefined>
): Promise<{ text: string; modelUsed: string; fallbackUsed: boolean }> {
  try {
    const primaryText = await invoke(GEMINI_PRIMARY_MODEL);
    if (!primaryText || primaryText.trim().length === 0) {
      throw new Error('Empty model response from primary model');
    }
    return {
      text: primaryText,
      modelUsed: GEMINI_PRIMARY_MODEL,
      fallbackUsed: false,
    };
  } catch {
    const fallbackText = await invoke(GEMINI_FALLBACK_MODEL);
    if (!fallbackText || fallbackText.trim().length === 0) {
      throw new Error('Empty model response from fallback model');
    }
    return {
      text: fallbackText,
      modelUsed: GEMINI_FALLBACK_MODEL,
      fallbackUsed: true,
    };
  }
}

const PHOTO_CLASSIFICATION_PROMPT = `Classify this field photo into exactly one of:
- coffee under shade
- cocoa under shade
- open farm
- forest
- bare land
- not a farm

Return JSON only with keys:
- class: one of the six exact strings above
- reason: short plain-language explanation of the observed land cover
- visible_evidence: concrete visual elements seen in the photo
Do not include any confidence score or probability.`;

export async function classifyFieldPhoto(params: {
  imageBase64: string;
  mimeType: string;
  capturedAt: string;
  uploadedAt?: string;
  client?: GoogleGenAI;
}): Promise<ClassifyPhotoResult> {
  assertServerOnly();

  const uploadedAt = params.uploadedAt ?? new Date().toISOString();
  if (!isWithinCaptureWindow(params.capturedAt, uploadedAt)) {
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      modelUsed: null,
      fallbackUsed: false,
      errorKind: 'error',
    };
  }

  const client = getClient(params.client);
  if (!client) {
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      modelUsed: null,
      fallbackUsed: false,
      errorKind: 'missing_key',
    };
  }

  try {
    const { text, modelUsed, fallbackUsed } = await runWithModelFallback(client, async (model) => {
      const interaction = await client.interactions.create({
        model,
        store: false,
        input: [
          { type: 'text', text: PHOTO_CLASSIFICATION_PROMPT },
          { type: 'image', data: params.imageBase64, mime_type: params.mimeType },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              class: { type: 'string', enum: [...PHOTO_CLASSES] },
              reason: { type: 'string' },
              visible_evidence: { type: 'string' },
            },
            required: ['class', 'reason', 'visible_evidence'],
          },
        },
      });
      return interaction.output_text;
    });

    const validated = parseAndValidatePhotoResponse(text, params.capturedAt, uploadedAt);
    if (!validated.ok) {
      return {
        ok: false,
        attached: false,
        message: 'photo check unavailable',
        modelUsed,
        fallbackUsed,
        errorKind: 'error',
      };
    }

    return {
      ok: true,
      attached: true,
      data: stripConfidence(validated.data),
      modelUsed,
      fallbackUsed,
    };
  } catch (err) {
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      modelUsed: null,
      fallbackUsed: true,
      errorKind: classifyGeminiError(err),
    };
  }
}

const ASSIST_SYSTEM_INSTRUCTION = `You are the JejakLahan due-diligence assistant.
Answer ONLY using facts present in the provided JSON context.
Rules:
1. Every number in your answer must appear verbatim in the JSON context. Never invent or estimate numbers.
2. Never claim a plot is free of deforestation or certified; phrase clean results as "screened: no deforestation detected".
3. Never output any numeric certainty or probability score.
4. If the question cannot be answered from the provided JSON context, respond exactly with: "${ASSIST_REFUSAL_MESSAGE}"`;

export async function askAssistantWithGemini(params: {
  question: string;
  context: unknown;
  client?: GoogleGenAI;
}): Promise<AssistGeminiResult> {
  assertServerOnly();

  const client = getClient(params.client);
  if (!client) {
    return {
      ok: false,
      answer: null,
      modelUsed: null,
      fallbackUsed: false,
      errorKind: 'missing_key',
      message: 'Gemini API key is not configured',
    };
  }

  const sanitizedContext = stripConfidence(params.context);

  try {
    const { text, modelUsed, fallbackUsed } = await runWithModelFallback(client, async (model) => {
      const interaction = await client.interactions.create({
        model,
        store: false,
        system_instruction: ASSIST_SYSTEM_INSTRUCTION,
        input: `Context JSON:\n${JSON.stringify(sanitizedContext)}\n\nQuestion:\n${params.question}`,
      });
      return interaction.output_text;
    });

    const bannedPhrasePattern = new RegExp('deforestation' + '-free', 'gi');
    const cleanedAnswer = text.trim().replace(bannedPhrasePattern, 'screened: no deforestation detected');

    return stripConfidence({
      ok: true,
      answer: cleanedAnswer,
      modelUsed,
      fallbackUsed,
    });
  } catch (err) {
    return {
      ok: false,
      answer: null,
      modelUsed: null,
      fallbackUsed: true,
      errorKind: classifyGeminiError(err),
      message: 'Gemini assistant unavailable',
    };
  }
}
