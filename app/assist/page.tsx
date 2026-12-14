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
  unavailableReason?: string;
}

const DEFAULT_PREPARED_QUESTIONS: readonly string[] = [
  'How many plots are ready, need a check, or are blocked?',
  'Why is plot P003 blocked?',
  'Why does plot P002 need a check, and what would clear it?',
  "Which shipment can leave, which cannot, and how much of P005's season limit is left?",
  'Can a new field photo prove what the plot looked like in 2020, or clear a blocked plot?',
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
    } catch {
      setError('The assistant did not answer. Try again.');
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
            <p className={styles.eyebrow}>Answers from your own records</p>
            <h1 className={styles.title}>Ask about a plot or a shipment</h1>
          </div>
          <span className={styles.metaBadge}>Demo data</span>
        </div>
        <p className={styles.lead}>
          Ask about any plot or shipment in JejakLahan. Answers come only from the plots,
          shipments and volume limits already in JejakLahan, and every number is checked against
          those records before it is shown, so the assistant cannot make one up. JejakLahan checks
          plots against the EU Deforestation Regulation (EUDR), which applies from 30 December
          2026.
        </p>
      </header>

      <section className={styles.promptsSection} aria-label="Prepared questions">
        <h2 className={styles.sectionTitle}>Try one of these</h2>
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
              <span className={styles.askedLabel}>You asked</span>
              <p className={styles.askedText}>{askedQuestion}</p>
            </div>
          ) : null}

          <div className={styles.answerBodyWrap}>
            <div className={styles.answerBadges}>
              {isVerified && !response.refused ? (
                <span className={styles.verifiedBadge}>
                  <span aria-hidden="true">✓</span>
                  <span>Every number checked against the records</span>
                </span>
              ) : null}
              {response.refused ? (
                <span className={styles.refusedBadge}>
                  <span aria-hidden="true">×</span>
                  <span>This is outside the records, so there is no answer</span>
                </span>
              ) : null}
            </div>

            <p className={styles.answerBody}>{response.answer}</p>

            <footer className={styles.answerFooter}>
              <span className={styles.metaTag}>Demo data</span>
              <span className={styles.metaTag}>
                results: {response.mode === 'cached' ? 'saved demo data' : 'live check'}
              </span>
              <span className={styles.metaTag}>
                {response.modelUsed === 'context-prepared'
                  ? 'Prepared from saved records'
                  : `model: ${response.modelUsed}`}
              </span>
              {response.fallbackUsed ? <span className={styles.metaTag}>fallback</span> : null}
              {response.unavailable ? (
                <span className={styles.metaTag}>model unavailable</span>
              ) : null}
            </footer>
            {response.unavailable && response.unavailableReason ? (
              <p className={styles.unavailableNote} role="status">
                The AI assistant is offline ({response.unavailableReason}), so this answer comes from
                the saved records. Details: /api/diag
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={styles.composerWrap} aria-label="Ask a compliance question">
        <form className={styles.form} onSubmit={handleFormSubmit}>
          <input
            type="text"
            className={styles.input}
            placeholder="Ask about a plot, a shipment, or a volume limit…"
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
