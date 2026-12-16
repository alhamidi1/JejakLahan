import { NextResponse } from 'next/server';
import {
  answerPreparedQuestion,
  buildLiveAssistContext,
  isOutOfScopeQuestion,
  PREPARED_QUESTIONS,
  REFUSAL_SENTENCE,
} from '@/lib/assist/context';
import { verifyAnswerNumbers } from '@/lib/assist/numbercheck';
import { getEnvStatus } from '@/lib/env';
import { FIXTURE_RECORDED_AT } from '@/lib/fixtures';
import {
  AssistRequestSchema,
  AssistResponseSchema,
  stripConfidence,
} from '@/lib/schemas';
import * as geminiSource from '@/lib/sources/gemini';

export const dynamic = 'force-dynamic';

function buildValidatedResponse(payload: unknown) {
  const sanitized = stripConfidence(payload, { all: true });
  return AssistResponseSchema.parse(sanitized);
}

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      questions: [...PREPARED_QUESTIONS],
    },
    { status: 200 }
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body' },
      { status: 400 }
    );
  }

  const parsed = AssistRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues.map((issue) => issue.message).join('; '),
      },
      { status: 400 }
    );
  }

  const req = parsed.data;
  const context = await buildLiveAssistContext();
  const env = getEnvStatus();
  const effectiveMode: 'live' | 'cached' = req.mode ?? env.mode;
  const nowIso = new Date().toISOString();

  if (isOutOfScopeQuestion(req.question, context)) {
    const response = buildValidatedResponse({
      answer: REFUSAL_SENTENCE,
      verified: true,
      unmatchedNumbers: [],
      refused: true,
      modelUsed: 'context-guard',
      fallbackUsed: false,
      mode: 'cached' as const,
      checkedAt: nowIso,
    });
    return NextResponse.json(response, { status: 200 });
  }

  const hasHistory = Boolean(req.history && req.history.length > 0);
  const preparedAnswer = !hasHistory ? answerPreparedQuestion(req.question, context) : null;

  // Prepared single-turn questions stay instant & zero-quota unless live mode is explicitly requested.
  // Custom or multi-turn follow-up questions run live via Gemini whenever a key exists, even in cached mode.
  const assistantLive =
    req.mode !== 'cached' && env.hasGemini && (preparedAnswer === null || req.mode === 'live');
  let unavailableReason: string | undefined;

  if (assistantLive) {
    const geminiRes = await geminiSource.askAssistantWithGemini({
      question: req.question,
      context,
      history: req.history,
      currentPath: req.currentPath,
    });

    if (geminiRes.ok && geminiRes.answer) {
      const trimmed = geminiRes.answer.trim();
      const modelUsed = geminiRes.modelUsed ?? geminiSource.GEMINI_PRIMARY_MODEL;

      if (
        trimmed === REFUSAL_SENTENCE ||
        trimmed === geminiSource.ASSIST_REFUSAL_MESSAGE
      ) {
        const response = buildValidatedResponse({
          answer: REFUSAL_SENTENCE,
          verified: true,
          unmatchedNumbers: [],
          refused: true,
          modelUsed,
          fallbackUsed: geminiRes.fallbackUsed,
          mode: 'live' as const,
          checkedAt: nowIso,
        });
        return NextResponse.json(response, { status: 200 });
      }

      const numCheck = verifyAnswerNumbers(trimmed, context);
      if (!numCheck.ok) {
        const response = buildValidatedResponse({
          answer: REFUSAL_SENTENCE,
          verified: false,
          unmatchedNumbers: numCheck.unmatchedNumbers,
          refused: true,
          modelUsed,
          fallbackUsed: geminiRes.fallbackUsed,
          mode: 'live' as const,
          checkedAt: nowIso,
        });
        return NextResponse.json(response, { status: 200 });
      }

      const response = buildValidatedResponse({
        answer: trimmed,
        verified: true,
        unmatchedNumbers: [],
        refused: false,
        modelUsed,
        fallbackUsed: geminiRes.fallbackUsed,
        mode: 'live' as const,
        checkedAt: nowIso,
      });
      return NextResponse.json(response, { status: 200 });
    }

    // Gemini error / 429 fallback: say exactly why, so the team can fix it from /api/diag
    unavailableReason = geminiRes.message ?? 'Gemini assistant unavailable';
    if (preparedAnswer !== null) {
      const numCheck = verifyAnswerNumbers(preparedAnswer, context);
      const response = buildValidatedResponse({
        answer: numCheck.ok ? preparedAnswer : REFUSAL_SENTENCE,
        verified: numCheck.ok,
        unmatchedNumbers: numCheck.unmatchedNumbers,
        refused: !numCheck.ok,
        modelUsed: 'context-prepared',
        fallbackUsed: true,
        mode: 'cached' as const,
        checkedAt: FIXTURE_RECORDED_AT,
        unavailable: true,
        unavailableReason,
      });
      return NextResponse.json(response, { status: 200 });
    }

    const response = buildValidatedResponse({
      answer: REFUSAL_SENTENCE,
      verified: true,
      unmatchedNumbers: [],
      refused: true,
      modelUsed: 'context-guard',
      fallbackUsed: true,
      mode: 'cached' as const,
      checkedAt: nowIso,
      unavailable: true,
      unavailableReason,
    });
    return NextResponse.json(response, { status: 200 });
  }

  if (preparedAnswer !== null) {
    const numCheck = verifyAnswerNumbers(preparedAnswer, context);
    const response = buildValidatedResponse({
      answer: numCheck.ok ? preparedAnswer : REFUSAL_SENTENCE,
      verified: numCheck.ok,
      unmatchedNumbers: numCheck.unmatchedNumbers,
      refused: !numCheck.ok,
      modelUsed: 'context-prepared',
      fallbackUsed: effectiveMode === 'live',
      mode: 'cached' as const,
      checkedAt: FIXTURE_RECORDED_AT,
      ...(effectiveMode === 'live' && !env.hasGemini
        ? { unavailable: true, unavailableReason: 'GEMINI_API_KEY is not set on the server' }
        : {}),
    });
    return NextResponse.json(response, { status: 200 });
  }

  const response = buildValidatedResponse({
    answer: REFUSAL_SENTENCE,
    verified: true,
    unmatchedNumbers: [],
    refused: true,
    modelUsed: 'context-guard',
    fallbackUsed: effectiveMode === 'live',
    mode: 'cached' as const,
    checkedAt: nowIso,
    ...(effectiveMode === 'live' ? { unavailable: true } : {}),
  });
  return NextResponse.json(response, { status: 200 });
}
