import type { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'next/server';
import {
  PhotoRequestSchema,
  PhotoResponseSchema,
  stripConfidence,
} from '@/lib/schemas';
import {
  classifyFieldPhoto,
  GEMINI_PRIMARY_MODEL,
  parseAndValidatePhotoResponse,
} from '@/lib/sources/gemini';

export const dynamic = 'force-dynamic';

const BASELINE_DISCLAIMER =
  'A 2026 field photo records present land use only and says nothing about the 2020 forest baseline.';

export interface HandlePhotoCheckOptions {
  recordedModelOutput?: unknown;
  modelUsed?: string;
  fallbackUsed?: boolean;
  client?: GoogleGenAI;
  checkedAt?: string;
}

export async function handlePhotoCheck(
  rawInput: unknown,
  options: HandlePhotoCheckOptions = {}
) {
  const sanitizedInput = stripConfidence(rawInput, { all: true });
  const parsed = PhotoRequestSchema.safeParse(sanitizedInput);
  if (!parsed.success) {
    return {
      status: 400 as const,
      body: {
        ok: false,
        attached: false,
        unavailable: true,
        message: parsed.error.issues.map((i) => i.message).join('; '),
        data: null,
        checkedAt: options.checkedAt ?? new Date().toISOString(),
        ruleTarget: 'R4' as const,
        baselineDisclaimer: BASELINE_DISCLAIMER,
      },
    };
  }

  const req = parsed.data;
  const uploadedAt = req.uploadedAt ?? options.checkedAt ?? new Date().toISOString();
  const checkedAt = options.checkedAt ?? new Date().toISOString();

  let ok = false;
  let attached = false;
  let data: {
    class: (typeof import('@/lib/rules/types').PHOTO_CLASSES)[number];
    reason: string;
    visible_evidence: string;
    capturedAt: string;
    uploadedAt?: string;
  } | null = null;
  let modelUsed: string | undefined = options.modelUsed;
  let fallbackUsed = options.fallbackUsed ?? false;

  if (options.recordedModelOutput !== undefined) {
    const sanitizedModel = stripConfidence(options.recordedModelOutput, {
      all: true,
    });
    const validated = parseAndValidatePhotoResponse(
      sanitizedModel,
      req.capturedAt,
      uploadedAt
    );
    modelUsed = modelUsed ?? GEMINI_PRIMARY_MODEL;
    if (validated.ok) {
      ok = true;
      attached = true;
      data = validated.data;
    }
  } else {
    const result = await classifyFieldPhoto({
      imageBase64: req.imageBase64,
      mimeType: req.mimeType,
      capturedAt: req.capturedAt,
      uploadedAt,
      client: options.client,
    });
    modelUsed = result.modelUsed ?? modelUsed;
    fallbackUsed = result.fallbackUsed;
    if (result.ok && result.attached && result.data) {
      ok = true;
      attached = true;
      data = result.data;
    }
  }

  const coreResponse = PhotoResponseSchema.parse(
    stripConfidence(
      {
        ok,
        attached,
        unavailable: !ok,
        message: ok ? BASELINE_DISCLAIMER : 'photo check unavailable',
        data: ok ? data : null,
        ...(modelUsed ? { modelUsed } : {}),
        fallbackUsed,
        checkedAt,
      },
      { all: true }
    )
  );

  return {
    status: 200 as const,
    body: stripConfidence(
      {
        ...coreResponse,
        ruleTarget: 'R4' as const,
        baselineDisclaimer: BASELINE_DISCLAIMER,
      },
      { all: true }
    ),
  };
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        attached: false,
        unavailable: true,
        message: 'Invalid JSON request body',
        data: null,
        checkedAt: new Date().toISOString(),
      },
      { status: 400 }
    );
  }

  const { status, body } = await handlePhotoCheck(rawBody);
  return NextResponse.json(body, { status });
}
