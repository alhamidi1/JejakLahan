// Deterministic numeric verification for assistant replies (T18).

// Matches standalone numeric literals (optionally comma-grouped, optionally decimal),
// excluding numbers embedded inside alphanumeric IDs or dotted version strings (e.g. P003, R1, v1.13).
const NUMBER_TOKEN_RE = /(?<![A-Za-z0-9.])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;

function normalizeNumberToken(raw: string): string {
  const withoutCommas = raw.replace(/,/g, '');
  const numeric = Number(withoutCommas);
  if (Number.isFinite(numeric) && withoutCommas.length <= 15) {
    return String(numeric);
  }
  return withoutCommas;
}

function collectNumbersFromString(text: string): string[] {
  const matches = text.match(NUMBER_TOKEN_RE);
  if (!matches) {
    return [];
  }
  return matches.map(normalizeNumberToken);
}

export function extractContextNumbers(context: unknown): Set<string> {
  const found = new Set<string>();

  const walk = (value: unknown) => {
    if (typeof value === 'number') {
      if (Number.isFinite(value)) {
        found.add(String(value));
        if (value < 0) {
          found.add(String(Math.abs(value)));
        }
      }
      return;
    }

    if (typeof value === 'string') {
      for (const num of collectNumbersFromString(value)) {
        found.add(num);
      }
      return;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        walk(item);
      }
      return;
    }

    if (value !== null && typeof value === 'object') {
      for (const entry of Object.values(value as Record<string, unknown>)) {
        walk(entry);
      }
    }
  };

  walk(context);
  return found;
}

export function extractAnswerNumbers(answer: string): string[] {
  // Strip leading markdown ordered-list prefixes (e.g. "1. ", "2. ") at start of lines so
  // formatted checklists never trigger false number mismatches.
  const withoutListOrdinals = answer.replace(/^\s*\d+\.\s+/gm, '');
  return collectNumbersFromString(withoutListOrdinals);
}

export interface NumberVerificationResult {
  ok: boolean;
  unmatchedNumbers: string[];
}

export function verifyAnswerNumbers(
  answer: string,
  context: unknown
): NumberVerificationResult {
  const allowed = extractContextNumbers(context);
  const answerNumbers = extractAnswerNumbers(answer);
  const unmatchedSet = new Set<string>();

  for (const num of answerNumbers) {
    if (!allowed.has(num)) {
      unmatchedSet.add(num);
    }
  }

  const unmatchedNumbers = Array.from(unmatchedSet);
  return {
    ok: unmatchedNumbers.length === 0,
    unmatchedNumbers,
  };
}
