'use client';

import { useEffect, useState } from 'react';
import styles from './assist.module.css';

interface AssistApiResponse {
  answer: string;
  verified?: boolean;
  verifiedNumbers?: boolean;
  unmatchedNumbers?: string[];
  refused: boolean;
  modelUsed: string;
  fallbackUsed: boolean;
  mode: 'live' | 'cached';
  checkedAt: string;
  unavailable?: boolean;
}

const DEFAULT_PREPARED_QUESTIONS: readonly string[] = [
  'How many plots are green, yellow, and red across the screened records?',
  'Why is plot P003 blocked as red?',
  'Why is plot P002 yellow and what is needed to clear it?',
  'Which export lot is ready, which is blocked, and how much yield cap remains on P005?',
  'Can a 2026 field photo prove the 2020 forest baseline or clear a red plot?',
];

export default function AssistPage() {
  const [preparedQuestions, setPreparedQuestions] = useState<readonly string[]>(
    DEFAULT_PREPARED_QUESTIONS
  );
  const [question, setQuestion] = useState('');
  const [askedQuestion, setAskedQuestion] = useState<string | null>(null);
  const [response, setResponse] = useState<AssistApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPrepared() {
      try {
        const res = await fetch('/api/assist');
        if (!res.ok) return;
        const body = (await res.json()) as { questions?: string[] };
        if (active && Array.isArray(body.questions) && body.questions.length > 0) {
          setPreparedQuestions(body.questions);
        }
      } catch {
        // Keep built-in prepared questions if GET /api/assist is unavailable.
      }
    }
    void loadPrepared();
    return () => {
      active = false;
    };
  }, []);

  async function askQuestion(queryText: string) {
    const trimmed = queryText.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setAskedQuestion(trimmed);

    try {
      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed }),
      });

      const body = (await res.json().catch(() => null)) as
        | (AssistApiResponse & { error?: string })
        | null;

      if (!res.ok || !body) {
        throw new Error(body?.error ?? `Assistant request failed (HTTP ${res.status})`);
      }

      setResponse(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant');
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion(question);
  }

  const isVerified = Boolean(response?.verified ?? response?.verifiedNumbers);

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerTop}>
          <div>
            <p className={styles.eyebrow}>Grounded Record Verification</p>
            <h1 className={styles.title}>Compliance Assistant</h1>
          </div>
          <span className={styles.metaBadge}>demo data</span>
        </div>
        <p className={styles.lead}>
          Answers are generated strictly from JejakLahan screening, lot, and yield-cap records.
          Every number in a non-refusal answer is deterministically checked against the screening
          context before display.
        </p>
      </header>

      <section className={styles.promptsSection} aria-label="Prepared questions">
        <h2 className={styles.sectionTitle}>Prepared questions</h2>
        <div className={styles.questionGrid}>
          {preparedQuestions.map((item) => (
            <button
              key={item}
              type="button"
              className={styles.questionBtn}
              disabled={loading}
              onClick={() => {
                setQuestion(item);
                void askQuestion(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {error ? (
        <div className={styles.errorBox} role="alert">
          {error}
        </div>
      ) : null}

      {response ? (
        <section className={styles.answerDoc} aria-label="Assistant answer" aria-live="polite">
          {askedQuestion ? (
            <div className={styles.askedBubble}>
              <span className={styles.askedLabel}>Question</span>
              <p className={styles.askedText}>{askedQuestion}</p>
            </div>
          ) : null}

          <div className={styles.answerBodyWrap}>
            <div className={styles.answerBadges}>
              {isVerified && !response.refused ? (
                <span className={styles.verifiedBadge}>
                  <span aria-hidden="true">✓</span>
                  <span>Numbers verified against screening records</span>
                </span>
              ) : null}
              {response.refused ? (
                <span className={styles.refusedBadge}>
                  <span aria-hidden="true">×</span>
                  <span>Out of scope &mdash; refused</span>
                </span>
              ) : null}
            </div>

            <p className={styles.answerBody}>{response.answer}</p>

            <footer className={styles.answerFooter}>
              <span className={styles.metaTag}>demo data</span>
              <span className={styles.metaTag}>mode: {response.mode}</span>
              <span className={styles.metaTag}>model: {response.modelUsed}</span>
              {response.fallbackUsed ? <span className={styles.metaTag}>fallback</span> : null}
              {response.unavailable ? (
                <span className={styles.metaTag}>model unavailable</span>
              ) : null}
            </footer>
          </div>
        </section>
      ) : null}

      <section className={styles.composerWrap} aria-label="Ask a compliance question">
        <form className={styles.form} onSubmit={handleFormSubmit}>
          <input
            type="text"
            className={styles.input}
            placeholder="Ask about plots, lots, rules R1–R5, or yield caps…"
            aria-label="Compliance question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
          />
          <button
            type="submit"
            className={styles.submitBtn}
            disabled={loading || !question.trim()}
          >
            {loading ? 'Checking…' : 'Ask'}
          </button>
        </form>
      </section>
    </div>
  );
}
