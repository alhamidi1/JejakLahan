'use client';

import { useEffect, useRef, useState } from 'react';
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

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  verified?: boolean;
  refused?: boolean;
  modelUsed?: string;
  fallbackUsed?: boolean;
  mode?: 'live' | 'cached';
  unavailable?: boolean;
  unavailableReason?: string;
}

const DEFAULT_PREPARED_QUESTIONS_EN: readonly string[] = [
  'Why is plot R01 blocked?',
  'Which export lots are ready vs blocked?',
  'What are the EUDR deadlines and GeoJSON geometry rules?',
  'How many plots are ready, need a check, or are blocked?',
  'Why is plot P003 blocked?',
  'Can a new field photo prove what the plot looked like in 2020, or clear a blocked plot?',
];

const DEFAULT_PREPARED_QUESTIONS_ID: readonly string[] = [
  'Kenapa lahan R01 diblokir dan berapa luas kehilangannya?',
  'Lot ekspor mana saja yang siap vs diblokir otomatis?',
  'Apa batas waktu EUDR, aturan GeoJSON, dan peran e-STDB?',
  'Berapa lahan yang siap ekspor, butuh cek, atau diblokir?',
  'Jelaskan prinsip Akad Syariah & biaya Rp 0 bagi petani',
  'Apakah foto lapangan 2026 bisa menghapus blokir deforestasi tahun 2020?',
];

export default function AssistPage() {
  const { lang } = useLanguage();
  const [preparedEn, setPreparedEn] = useState<readonly string[]>(DEFAULT_PREPARED_QUESTIONS_EN);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPrepared() {
      try {
        const res = await fetch('/api/assist');
        if (!res.ok) return;
        const body = (await res.json()) as { questions?: string[] };
        if (active && Array.isArray(body.questions) && body.questions.length > 0) {
          const merged = Array.from(new Set([...DEFAULT_PREPARED_QUESTIONS_EN.slice(0, 3), ...body.questions]));
          setPreparedEn(merged);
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

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const displayedQuestions = lang === 'id' ? DEFAULT_PREPARED_QUESTIONS_ID : preparedEn;

  async function askQuestion(queryText: string) {
    const trimmed = queryText.trim();
    if (!trimmed || loading) return;

    const historyPayload = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          history: historyPayload,
          currentPath: '/assist',
        }),
      });

      const body = (await res.json().catch(() => null)) as
        | (AssistApiResponse & { error?: string })
        | null;

      if (!res.ok || !body) {
        throw new Error(body?.error ?? `Assistant request failed (HTTP ${res.status})`);
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: body.answer,
        verified: Boolean(body.verified ?? body.verifiedNumbers),
        refused: body.refused,
        modelUsed: body.modelUsed,
        fallbackUsed: body.fallbackUsed,
        mode: body.mode,
        unavailable: body.unavailable,
        unavailableReason: body.unavailableReason,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setError(
        lang === 'id'
          ? 'Asisten tidak menjawab. Silakan coba lagi.'
          : 'The assistant did not answer. Try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion(question);
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerTop}>
          <div>
            <p className={styles.eyebrow}>
              {lang === 'id'
                ? 'ASISTEN EUDR BILINGUAL · MULTI-TURN GEMINI'
                : 'GROUNDED BILINGUAL AI ASSISTANT · MULTI-TURN GEMINI'}
            </p>
            <h1 className={styles.title}>
              {lang === 'id'
                ? 'Tanyakan status lahan, lot, EUDR & batas panen'
                : 'Ask about any plot, lot, EUDR rule, or yield limit'}
            </h1>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.metaBadge}>Number-checked · Live + EUDR Context</span>
            {messages.length > 0 ? (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
              >
                {lang === 'id' ? 'Bersihkan Chat' : 'Clear Chat'}
              </button>
            ) : null}
          </div>
        </div>
        <p className={styles.lead}>
          {lang === 'id'
            ? 'Mendukung percakapan lanjutan dalam Bahasa Indonesia & English berdasarkan data lahan Supabase, lot ekspor, aturan EUDR Pasal 9, e-STDB, UU PDP, dan Akad Syariah.'
            : 'Supports multi-turn conversations in English & Bahasa Indonesia grounded in live Supabase plots, export lots, EUDR Article 9 rules, GeoJSON specs, e-STDB, UU PDP, and Sharia Akad.'}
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
              onClick={() => void askQuestion(item)}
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

      {messages.length > 0 || loading ? (
        <section className={styles.chatThread} aria-label="Conversation" aria-live="polite">
          {messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className={styles.askedBubble}>
                <span className={styles.askedLabel}>You</span>
                <p className={styles.askedText}>{msg.text}</p>
              </div>
            ) : (
              <div key={msg.id} className={styles.answerDoc}>
                <div className={styles.answerBadges}>
                  {msg.verified && !msg.refused ? (
                    <span className={styles.verifiedBadge}>
                      <span aria-hidden="true">✓</span>
                      <span>Every number checked against records</span>
                    </span>
                  ) : null}
                  {msg.refused ? (
                    <span className={styles.refusedBadge}>
                      <span aria-hidden="true">×</span>
                      <span>Outside scope — refused</span>
                    </span>
                  ) : null}
                </div>

                <p className={styles.answerBody}>{msg.text}</p>

                <footer className={styles.answerFooter}>
                  <span className={styles.metaTag}>
                    {msg.mode === 'cached' ? 'Cached records' : 'Live Gemini + verification'}
                  </span>
                  {msg.modelUsed ? (
                    <span className={styles.metaTag}>model: {msg.modelUsed}</span>
                  ) : null}
                  {msg.fallbackUsed ? <span className={styles.metaTag}>fallback</span> : null}
                  {msg.unavailable ? (
                    <span className={styles.metaTag}>model unavailable</span>
                  ) : null}
                </footer>
                {msg.unavailable && msg.unavailableReason ? (
                  <p className={styles.unavailableNote} role="status">
                    Live AI fallback used ({msg.unavailableReason}). Details: /api/diag
                  </p>
                ) : null}
              </div>
            )
          )}
          {loading ? (
            <div className={styles.answerDoc}>
              <p className={styles.answerBody}>
                {lang === 'id' ? 'Memeriksa catatan JejakLahan…' : 'Checking JejakLahan records…'}
              </p>
            </div>
          ) : null}
          <div ref={scrollEndRef} />
        </section>
      ) : null}

      <section className={styles.composerWrap} aria-label="Ask a compliance question">
        <form className={styles.form} onSubmit={handleFormSubmit}>
          <input
            type="text"
            className={styles.input}
            placeholder={
              lang === 'id'
                ? 'Ketik pertanyaan atau tindak lanjut dalam Bahasa Indonesia atau English...'
                : 'Ask a question or follow up in English or Bahasa Indonesia…'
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
            {loading ? 'Checking…' : lang === 'id' ? 'Kirim' : 'Ask'}
          </button>
        </form>
      </section>
    </div>
  );
}
