'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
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

const DEFAULT_PREPARED_QUESTIONS_EN: readonly string[] = [
  'How many plots are ready, need a check, or are blocked?',
  'Why is plot P003 blocked?',
  'Why does plot P002 need a check, and what would clear it?',
  "Which shipment can leave, which cannot, and how much of P005's season limit is left?",
  'Can a new field photo prove what the plot looked like in 2020, or clear a blocked plot?',
];

const DEFAULT_PREPARED_QUESTIONS_ID: readonly string[] = [
  'Berapa lahan yang siap ekspor, butuh cek, atau diblokir?',
  'Mengapa lahan P003 diblokir oleh aturan R1?',
  'Mengapa P002 perlu peninjauan dan bukti apa yang membersihkannya?',
  'Lot mana yang siap diekspor dan berapa sisa kuota panen P005?',
  'Apakah foto lapangan 2026 bisa menghapus blokir deforestasi tahun 2020?',
];

export default function AssistPage() {
  const { lang } = useLanguage();
  const [preparedEn, setPreparedEn] = useState<readonly string[]>(DEFAULT_PREPARED_QUESTIONS_EN);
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
          setPreparedEn(body.questions);
        }
      } catch {
        // Fallback to built-in questions
      }
    }
    void loadPrepared();
    return () => {
      active = false;
    };
  }, []);

  const displayedQuestions = lang === 'id' ? DEFAULT_PREPARED_QUESTIONS_ID : preparedEn;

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
            <p className={styles.eyebrow}>
              {lang === 'id'
                ? 'ASISTEN EUDR BILINGUAL · BERBASIS GEMINI'
                : 'GROUNDED BILINGUAL AI ASSISTANT · GEMINI'}
            </p>
            <h1 className={styles.title}>
              {lang === 'id'
                ? 'Tanyakan status lahan, lot & batas panen'
                : 'Ask about any plot, lot, or yield limit'}
            </h1>
          </div>
          <span className={styles.metaBadge}>Number-checked · Zero hallucination</span>
        </div>
        <p className={styles.lead}>
          {lang === 'id'
            ? 'Jawaban berasal hanya dari catatan lahan dan lot JejakLahan. Setiap angka diverifikasi sebelum ditampilkan, dan pertanyaan di luar data ditolak.'
            : 'Answers are strictly grounded in JejakLahan records. Every number is verified against saved evidence before rendering, and out-of-scope questions are refused.'}
        </p>
      </header>

      <section className={styles.promptsSection} aria-label="Prepared questions">
        <h2 className={styles.sectionTitle}>
          {lang === 'id' ? 'Pertanyaan siap pakai (EN / ID)' : 'Suggested questions (EN / ID)'}
        </h2>
        <div className={styles.questionGrid}>
          {displayedQuestions.map((item) => (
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
                  <span>Every number checked against the records</span>
                </span>
              ) : null}
              {response.refused ? (
                <span className={styles.refusedBadge}>
                  <span aria-hidden="true">×</span>
                  <span>Outside scope — refused</span>
                </span>
              ) : null}
            </div>

            <p className={styles.answerBody}>{response.answer}</p>

            <footer className={styles.answerFooter}>
              <span className={styles.metaTag}>
                {response.mode === 'cached' ? 'Cached records' : 'Live Gemini + verification'}
              </span>
              <span className={styles.metaTag}>model: {response.modelUsed}</span>
              {response.fallbackUsed ? <span className={styles.metaTag}>fallback</span> : null}
              {response.unavailable ? <span className={styles.metaTag}>model unavailable</span> : null}
            </footer>
            {response.unavailable && response.unavailableReason ? (
              <p className={styles.unavailableNote} role="status">
                Live AI fallback used ({response.unavailableReason}). Details: /api/diag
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
            placeholder={
              lang === 'id'
                ? 'Ketik pertanyaan dalam Bahasa Indonesia atau English...'
                : 'Ask a custom question in English or Bahasa Indonesia…'
            }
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
