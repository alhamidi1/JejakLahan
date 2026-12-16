import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/assist/route';
import { AssistResponseSchema } from '@/lib/schemas';
import * as geminiSource from '@/lib/sources/gemini';
import {
  answerPreparedQuestion,
  buildAssistContext,
  buildLiveAssistContext,
  isOutOfScopeQuestion,
  PREPARED_QUESTIONS,
  REFUSAL_SENTENCE,
} from './context';
import { verifyAnswerNumbers } from './numbercheck';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('lib/assist & POST /api/assist (T18)', () => {
  const savedGeminiKey = process.env.GEMINI_API_KEY;
  const savedGfwKey = process.env.GFW_API_KEY;
  const savedDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GFW_API_KEY;
    delete process.env.DEMO_MODE;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (savedGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedGeminiKey;
    if (savedGfwKey === undefined) delete process.env.GFW_API_KEY;
    else process.env.GFW_API_KEY = savedGfwKey;
    if (savedDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = savedDemoMode;
  });

  it('answers all 5 prepared questions with verified numbers and zero banned wording', async () => {
    const context = buildAssistContext();
    expect(PREPARED_QUESTIONS).toHaveLength(5);

    for (const question of PREPARED_QUESTIONS) {
      const answer = answerPreparedQuestion(question, context);
      expect(answer).not.toBeNull();
      const check = verifyAnswerNumbers(answer!, context);
      expect(check.ok).toBe(true);
      expect(check.unmatchedNumbers).toEqual([]);
      expect(answer!.toLowerCase()).not.toContain('deforestation-free');

      const res = await POST(makeRequest({ question, mode: 'cached' }));
      expect(res.status).toBe(200);
      const raw = await res.json();
      const parsed = AssistResponseSchema.parse(raw);
      expect(parsed.refused).toBe(false);
      expect(parsed.verified).toBe(true);
      expect(parsed.unmatchedNumbers).toEqual([]);
      expect('confidence' in raw).toBe(false);
    }
  });

  it('rejects an answer containing "1,240 ha" that is not in the context', async () => {
    const context = buildAssistContext();
    const directCheck = verifyAnswerNumbers(
      'Plot P003 covers 1,240 ha of coffee.',
      context
    );
    expect(directCheck.ok).toBe(false);
    expect(directCheck.unmatchedNumbers).toContain('1240');

    process.env.GEMINI_API_KEY = 'fake-gemini-key';
    process.env.GFW_API_KEY = 'fake-gfw-key';

    vi.spyOn(geminiSource, 'askAssistantWithGemini').mockResolvedValue({
      ok: true,
      answer: 'Total area across plots is 1,240 ha.',
      modelUsed: 'gemini-4-hydrogen',
      fallbackUsed: false,
    });

    const res = await POST(
      makeRequest({
        question: 'What is the total area of the plots?',
        mode: 'live',
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const parsed = AssistResponseSchema.parse(json);

    expect(parsed.verified).toBe(false);
    expect(parsed.refused).toBe(true);
    expect(parsed.unmatchedNumbers).toContain('1240');
    expect(parsed.answer).toBe(REFUSAL_SENTENCE);
    expect('confidence' in json).toBe(false);
  });

  it('returns REFUSAL_SENTENCE for out-of-scope question "what will the weather be"', async () => {
    const res = await POST(
      makeRequest({ question: 'what will the weather be' })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const parsed = AssistResponseSchema.parse(json);

    expect(parsed.refused).toBe(true);
    expect(parsed.verified).toBe(true);
    expect(parsed.unmatchedNumbers).toEqual([]);
    expect(parsed.answer).toBe(REFUSAL_SENTENCE);
    expect(parsed.modelUsed).toBe('context-guard');
    expect('confidence' in json).toBe(false);
  });

  it('strips any numeric confidence field from responses', async () => {
    process.env.GEMINI_API_KEY = 'fake-gemini-key';
    process.env.GFW_API_KEY = 'fake-gfw-key';

    vi.spyOn(geminiSource, 'askAssistantWithGemini').mockResolvedValue({
      ok: true,
      answer: 'Plot P003 is blocked due to 0.34 ha tree cover loss in 2022.',
      modelUsed: 'gemini-4-hydrogen',
      fallbackUsed: false,
      confidence: 0.95,
    } as geminiSource.AssistGeminiResult & { confidence: number });

    const res = await POST(
      makeRequest({
        question: 'Tell me about P003 loss',
        mode: 'live',
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const parsed = AssistResponseSchema.parse(json);
    expect(parsed.verified).toBe(true);
    expect(parsed.refused).toBe(false);
    expect(JSON.stringify(json)).not.toMatch(/"confidence"\s*:\s*\d/);
  });

  it('keeps Bahasa Indonesia, EUDR, and real-plot queries in scope and allows numbered markdown lists', async () => {
    const context = await buildLiveAssistContext();
    expect(context.liveWorkspace?.plots.some((p) => p.id === 'R01')).toBe(true);
    expect(context.knowledgeBase.eudrDeadlines.largeAndMediumOperators).toBe('30 December 2026');

    expect(isOutOfScopeQuestion('Kenapa lahan R01 diblokir?', context)).toBe(false);
    expect(
      isOutOfScopeQuestion('What is the EUDR deadline and Indonesian EU coffee share?', context)
    ).toBe(false);
    expect(isOutOfScopeQuestion('Halo, apa itu JejakLahan?', context)).toBe(false);
    expect(isOutOfScopeQuestion('What will the weather be tomorrow?', context)).toBe(true);

    const listCheck = verifyAnswerNumbers(
      '1. R01 has 2.14 ha loss.\n2. Deadline is 30 December 2026.',
      context
    );
    expect(listCheck.ok).toBe(true);
  });

  it('forwards multi-turn history and currentPath to askAssistantWithGemini', async () => {
    process.env.GEMINI_API_KEY = 'fake-gemini-key';

    const spy = vi.spyOn(geminiSource, 'askAssistantWithGemini').mockResolvedValue({
      ok: true,
      answer: 'Lahan R01 diblokir karena kehilangan 2.14 ha pasca-2020.',
      modelUsed: 'gemini-3.5-flash-lite',
      fallbackUsed: false,
    });

    const history = [
      { role: 'user' as const, text: 'Why is plot R01 blocked?' },
      { role: 'assistant' as const, text: 'Plot R01 had 2.14 ha post-2020 loss.' },
    ];

    const res = await POST(
      makeRequest({
        question: 'Jelaskan dalam Bahasa Indonesia',
        history,
        currentPath: '/explore',
        mode: 'live',
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    const parsed = AssistResponseSchema.parse(json);
    expect(parsed.refused).toBe(false);
    expect(parsed.verified).toBe(true);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Jelaskan dalam Bahasa Indonesia',
        history,
        currentPath: '/explore',
      })
    );
  });
});
