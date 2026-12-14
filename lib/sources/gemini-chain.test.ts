import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  askAssistantWithGemini,
  classifyGeminiFailure,
  GEMINI_FALLBACK_MODEL,
  GEMINI_PRIMARY_MODEL,
  GEMINI_SAFETY_MODEL,
  getModelChain,
  probeGemini,
  resetGeminiModelMemoryForTests,
} from './gemini';

type Behaviour = Record<string, { error?: { status?: number; message: string }; text?: string }>;

function fakeClient(behaviour: Behaviour) {
  const calls: string[] = [];
  const client = {
    interactions: {
      create: vi.fn(async ({ model }: { model: string }) => {
        calls.push(model);
        const b = behaviour[model] ?? { text: 'ok' };
        if (b.error) {
          const err = new Error(b.error.message) as Error & { status?: number };
          err.status = b.error.status;
          throw err;
        }
        return { output_text: b.text };
      }),
    },
  } as unknown as GoogleGenAI;
  return { client, calls };
}

const saved = { m: process.env.GEMINI_MODEL, f: process.env.GEMINI_FALLBACK_MODEL };
afterEach(() => {
  resetGeminiModelMemoryForTests();
  if (saved.m === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = saved.m;
  if (saved.f === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = saved.f;
});

describe('Gemini model chain', () => {
  it('defaults to 3.5-flash-lite, then 3.1-flash-lite, then the safety model', () => {
    delete process.env.GEMINI_MODEL;
    delete process.env.GEMINI_FALLBACK_MODEL;
    expect(getModelChain()).toEqual([GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL, GEMINI_SAFETY_MODEL]);
  });

  it('lets the server env override the first two models without duplicates', () => {
    process.env.GEMINI_MODEL = GEMINI_SAFETY_MODEL;
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.8-flash';
    expect(getModelChain()).toEqual([GEMINI_SAFETY_MODEL, 'gemini-3.8-flash']);
  });

  it('classifies failures into actionable reasons', () => {
    expect(classifyGeminiFailure(Object.assign(new Error('API key not valid'), { status: 400 }))).toBe('auth');
    expect(classifyGeminiFailure(Object.assign(new Error('denied'), { status: 403 }))).toBe('auth');
    expect(classifyGeminiFailure(new Error('RESOURCE_EXHAUSTED: quota exceeded, limit: 0'))).toBe('quota');
    expect(classifyGeminiFailure(new Error('This model models/x is no longer available to new users'))).toBe('model_unavailable');
    expect(classifyGeminiFailure(Object.assign(new Error('nope'), { status: 404 }))).toBe('model_unavailable');
    expect(
      classifyGeminiFailure(
        Object.assign(new Error('service_unavailable: experiencing high demand'), { status: 503 })
      )
    ).toBe('model_unavailable');
    expect(classifyGeminiFailure(new Error('request timed out'))).toBe('timeout');
    expect(classifyGeminiFailure(new Error('Unable to make request: TypeError: fetch failed'))).toBe('network');
  });
});

describe('Gemini fallback behaviour', () => {
  const context = { plots: [{ id: 'P003', status: 'red' }] };

  it('skips a model that is unavailable on the key and answers with the next one', async () => {
    const { client, calls } = fakeClient({
      [GEMINI_PRIMARY_MODEL]: { error: { status: 404, message: 'not found' } },
      [GEMINI_FALLBACK_MODEL]: { text: 'P003 is blocked.' },
    });
    const res = await askAssistantWithGemini({ question: 'Why is P003 blocked?', context, client });
    expect(res.ok).toBe(true);
    expect(res.modelUsed).toBe(GEMINI_FALLBACK_MODEL);
    expect(res.fallbackUsed).toBe(true);
    expect(calls).toEqual([GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]);
  });

  it('stops at the first model when the key itself is rejected, and says why', async () => {
    const { client, calls } = fakeClient({
      [GEMINI_PRIMARY_MODEL]: { error: { status: 403, message: 'PERMISSION_DENIED' } },
    });
    const res = await askAssistantWithGemini({ question: 'Why is P003 blocked?', context, client });
    expect(res.ok).toBe(false);
    expect(res.failure).toBe('auth');
    expect(res.message).toMatch(/key was rejected/);
    expect(calls).toEqual([GEMINI_PRIMARY_MODEL]);
  });

  it('remembers the model that worked and tries it first next time', async () => {
    const { client, calls } = fakeClient({
      [GEMINI_PRIMARY_MODEL]: { error: { status: 429, message: 'RESOURCE_EXHAUSTED' } },
      [GEMINI_FALLBACK_MODEL]: { error: { status: 404, message: 'not found' } },
      [GEMINI_SAFETY_MODEL]: { text: 'ok' },
    });
    await askAssistantWithGemini({ question: 'q', context, client });
    calls.length = 0;
    await askAssistantWithGemini({ question: 'q', context, client });
    expect(calls[0]).toBe(GEMINI_SAFETY_MODEL);
  });

  it('probeGemini reports every attempt when no model answers', async () => {
    const { client } = fakeClient({
      [GEMINI_PRIMARY_MODEL]: { error: { status: 429, message: 'quota exceeded' } },
      [GEMINI_FALLBACK_MODEL]: { error: { status: 429, message: 'quota exceeded' } },
      [GEMINI_SAFETY_MODEL]: { error: { status: 429, message: 'quota exceeded' } },
    });
    const res = await probeGemini(client);
    expect(res.ok).toBe(false);
    expect(res.failure).toBe('quota');
    expect(res.attempts.map((a) => a.model)).toEqual([GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL, GEMINI_SAFETY_MODEL]);
  });
});
