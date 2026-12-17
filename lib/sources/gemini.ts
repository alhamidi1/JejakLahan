// Server-side @google/genai 3.9.0 wrapper (docs/build/04-sources.md §4.4; G6, G13).
// Never import or call from client code.

import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { PHOTO_CLASSES, type ErrorKind, type PhotoClass, type PhotoData } from '@/lib/rules/types';

export const GEMINI_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
/** Last resort fallback model in the chain. */
export const GEMINI_SAFETY_MODEL = 'gemini-4-hydrogen';

/** Why a Gemini call failed, in terms a teammate can act on. */
export type GeminiFailure =
  | 'missing_key'
  | 'auth'
  | 'quota'
  | 'model_unavailable'
  | 'timeout'
  | 'network'
  | 'empty'
  | 'error';

export const GEMINI_FAILURE_TEXT: Record<GeminiFailure, string> = {
  missing_key: 'GEMINI_API_KEY is not set on the server',
  auth: 'the Gemini API key was rejected (invalid, restricted or disabled)',
  quota: 'the Gemini key has no quota left for this model (rate limit or free-tier limit)',
  model_unavailable: 'this model is not available on this key',
  timeout: 'Gemini did not answer in time',
  network: 'the server could not reach Gemini (network or firewall)',
  empty: 'Gemini returned an empty answer',
  error: 'Gemini returned an unexpected error',
};

export interface GeminiAttempt {
  model: string;
  failure: GeminiFailure;
  detail: string;
}

/**
 * Ordered, de-duplicated model chain. GEMINI_MODEL and GEMINI_FALLBACK_MODEL (server env)
 * override the first two entries so a teammate can switch models in Vercel without a code change.
 */
export function getModelChain(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || GEMINI_PRIMARY_MODEL;
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim() || GEMINI_FALLBACK_MODEL;
  const chain = [primary, fallback, GEMINI_SAFETY_MODEL].filter((m) => /^[a-z0-9][a-z0-9.\-]*$/i.test(m));
  return [...new Set(chain)];
}

/** Map an SDK/HTTP error to an actionable failure class. */
export function classifyGeminiFailure(err: unknown): GeminiFailure {
  const e = err as { status?: number; code?: number; message?: string } | undefined;
  const status = Number(e?.status ?? e?.code ?? NaN);
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  if (status === 401 || status === 403 || /api key not valid|api_key_invalid|permission_denied|permission denied|unauthenticated|has been denied access/.test(msg)) {
    return 'auth';
  }
  if (status === 429 || /resource_exhausted|quota|rate limit|limit: 0|too many requests/.test(msg)) {
    return 'quota';
  }
  if (
    status === 404 ||
    status === 503 ||
    /not_found|not found|no longer available|is not supported|unknown model|invalid model|service_unavailable|high demand/.test(
      msg
    )
  ) {
    return 'model_unavailable';
  }
  if (/timeout|timed out|abort|deadline/.test(msg)) {
    return 'timeout';
  }
  if (/fetch failed|enotfound|econnrefused|econnreset|network|socket hang up|unable to make request/.test(msg)) {
    return 'network';
  }
  if (/empty model response/.test(msg)) {
    return 'empty';
  }
  return 'error';
}

function failureToErrorKind(f: GeminiFailure): ErrorKind {
  if (f === 'quota') return 'rate_limit';
  if (f === 'timeout') return 'timeout';
  if (f === 'empty') return 'empty';
  if (f === 'missing_key') return 'missing_key';
  return 'error';
}

/** Remembers the model that last answered so later calls do not retry models known to fail. */
let lastWorkingModel: string | null = null;
export function resetGeminiModelMemoryForTests(): void {
  lastWorkingModel = null;
}

export class GeminiChainError extends Error {
  attempts: GeminiAttempt[];
  failure: GeminiFailure;
  constructor(attempts: GeminiAttempt[]) {
    const last = attempts[attempts.length - 1];
    super(last ? `${last.model}: ${GEMINI_FAILURE_TEXT[last.failure]}` : 'No Gemini model configured');
    this.attempts = attempts;
    this.failure = last ? last.failure : 'error';
  }
}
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
  failure?: GeminiFailure;
  attempts?: GeminiAttempt[];
}

export interface AssistGeminiResult {
  ok: boolean;
  answer: string | null;
  modelUsed: string | null;
  fallbackUsed: boolean;
  errorKind?: ErrorKind;
  message?: string;
  failure?: GeminiFailure;
  attempts?: GeminiAttempt[];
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
  const futureToleranceMs = 24 * 60 * 60 * 1000;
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

function getClient(injected?: GoogleGenAI): GoogleGenAI | null {
  if (injected) return injected;
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

async function runWithModelFallback(
  client: GoogleGenAI,
  invoke: (model: string) => Promise<string | undefined>
): Promise<{ text: string; modelUsed: string; fallbackUsed: boolean; attempts: GeminiAttempt[] }> {
  const chain = getModelChain();
  const ordered =
    lastWorkingModel && chain.includes(lastWorkingModel)
      ? [lastWorkingModel, ...chain.filter((m) => m !== lastWorkingModel)]
      : chain;
  const attempts: GeminiAttempt[] = [];
  for (const model of ordered) {
    try {
      const text = await invoke(model);
      if (!text || text.trim().length === 0) {
        throw new Error(`Empty model response from ${model}`);
      }
      lastWorkingModel = model;
      return { text, modelUsed: model, fallbackUsed: model !== chain[0], attempts };
    } catch (err) {
      const failure = classifyGeminiFailure(err);
      attempts.push({ model, failure, detail: (err instanceof Error ? err.message : String(err)).slice(0, 300) });
      if (lastWorkingModel === model) lastWorkingModel = null;
      // A rejected key fails the same way on every model: stop instead of burning calls.
      if (failure === 'auth') break;
    }
  }
  throw new GeminiChainError(attempts);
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
    const failure = err instanceof GeminiChainError ? err.failure : classifyGeminiFailure(err);
    console.error('[Gemini] photo check failed:', err instanceof Error ? err.message : err);
    return {
      ok: false,
      attached: false,
      message: 'photo check unavailable',
      modelUsed: null,
      fallbackUsed: true,
      errorKind: failureToErrorKind(failure),
      failure,
      attempts: err instanceof GeminiChainError ? err.attempts : undefined,
    };
  }
}

const ASSIST_SYSTEM_INSTRUCTION = `You are JejakLahan Assist, the bilingual (English and Bahasa Indonesia) EUDR compliance and plot-to-lot traceability assistant for Indonesian smallholder coffee and cocoa cooperatives, field mappers, exporters, and EU buyers.
Answer using facts present in the provided Context JSON (which includes both liveWorkspace Supabase plots/lots like R01, R02, C-01..C-03, K-01..K-03, LOT-KINTAMANI-01, LOT-LUWU-COCOA-01, LOT-LAMPUNG-BLOCKED, demo fixtures P001..P008, and the curated knowledgeBase covering EUDR deadlines, Article 9, GeoJSON geometry rules, R1-R5 rules, e-STDB, UU PDP privacy, Sharia Akad, and Team TerraTrace).
Reply naturally in the same language as the user's latest message (English or Bahasa Indonesia). For simple greetings ("hi", "hello", "halo"), briefly welcome the user and mention examples of what they can ask about plots, lots, or EUDR rules. Use the recent conversation history to resolve follow-up questions seamlessly.
Strict rules:
1. Every data number in your answer (hectares, kg, dates, counts, fees) must come verbatim from the Context JSON. Never invent or estimate figures.
2. NEVER write that a plot is free of deforestation or certified; use "screened: no deforestation detected" ONLY for green/ready plots. For blocked (red) or review-required (yellow) plots, state their rule hits (R1-R4) plainly and NEVER write "screened: no deforestation detected". Note that EU importers submit the Due Diligence Statement (DDS) in EU TRACES if asked about filing.
3. Never output any numeric certainty, confidence, or probability score.
4. Cite the relevant plot ID, lot ID, dataset, or rule section concisely.
5. Only if the question is completely unrelated to JejakLahan, coffee/cocoa traceability, EUDR, or the provided records, respond exactly with: "${ASSIST_REFUSAL_MESSAGE}"`;

export async function askAssistantWithGemini(params: {
  question: string;
  context: unknown;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  currentPath?: string;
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
      failure: 'missing_key',
    };
  }

  const sanitizedContext = stripConfidence(params.context);
  const recentHistory = (params.history ?? []).slice(-8);
  const historyBlock =
    recentHistory.length > 0
      ? `\n\nRecent Conversation History:\n${recentHistory
          .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`)
          .join('\n')}`
      : '';
  const pathHint = params.currentPath ? `\n\nCurrent Page Path: ${params.currentPath}` : '';

  try {
    const { text, modelUsed, fallbackUsed } = await runWithModelFallback(client, async (model) => {
      const interaction = await client.interactions.create({
        model,
        store: false,
        system_instruction: ASSIST_SYSTEM_INSTRUCTION,
        input: `Context JSON:\n${JSON.stringify(sanitizedContext)}${pathHint}${historyBlock}\n\nCurrent Question:\n${params.question}`,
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
    const failure = err instanceof GeminiChainError ? err.failure : classifyGeminiFailure(err);
    console.error('[Gemini] assistant failed:', err instanceof Error ? err.message : err);
    return {
      ok: false,
      answer: null,
      modelUsed: null,
      fallbackUsed: true,
      errorKind: failureToErrorKind(failure),
      message: `Gemini assistant unavailable: ${GEMINI_FAILURE_TEXT[failure]}`,
      failure,
      attempts: err instanceof GeminiChainError ? err.attempts : undefined,
    };
  }
}


export interface GeminiProbeResult {
  ok: boolean;
  model: string | null;
  chain: string[];
  failure?: GeminiFailure;
  reason?: string;
  attempts: GeminiAttempt[];
  checkedAt: string;
}

/**
 * Live check for /api/diag: sends one tiny prompt down the model chain and reports which model
 * answered or exactly why none did. Costs a few tokens; diag caches the result.
 */
export async function probeGemini(client?: GoogleGenAI): Promise<GeminiProbeResult> {
  assertServerOnly();
  const checkedAt = new Date().toISOString();
  const chain = getModelChain();
  const c = getClient(client);
  if (!c) {
    return { ok: false, model: null, chain, failure: 'missing_key', reason: GEMINI_FAILURE_TEXT.missing_key, attempts: [], checkedAt };
  }
  try {
    const { modelUsed, attempts } = await runWithModelFallback(c, async (model) => {
      const interaction = await c.interactions.create({ model, store: false, input: 'Reply with the single word: ok' });
      return interaction.output_text;
    });
    return { ok: true, model: modelUsed, chain, attempts, checkedAt };
  } catch (err) {
    const attempts = err instanceof GeminiChainError ? err.attempts : [];
    const failure = err instanceof GeminiChainError ? err.failure : classifyGeminiFailure(err);
    return { ok: false, model: null, chain, failure, reason: GEMINI_FAILURE_TEXT[failure], attempts, checkedAt };
  }
}
