'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import styles from './AssistWidget.module.css';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  verified?: boolean;
  refused?: boolean;
  modelUsed?: string;
  mode?: 'live' | 'cached';
  unavailable?: boolean;
  unavailableReason?: string;
}

const STARTER_PROMPTS_EN: readonly string[] = [
  'Why is plot R01 blocked?',
  'Which export lots are ready vs blocked?',
  'What are the EUDR deadlines and GeoJSON rules?',
  'Explain Sharia Akad & Rp 0 farmer fee',
];

const STARTER_PROMPTS_ID: readonly string[] = [
  'Kenapa lahan R01 diblokir?',
  'Lot ekspor mana yang siap vs diblokir?',
  'Apa batas waktu EUDR dan aturan GeoJSON?',
  'Jelaskan aturan R1–R5 dalam Bahasa Indonesia',
];

export default function AssistWidget() {
  const pathname = usePathname();
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages, loading]);

  if (pathname === '/assist') {
    return null;
  }

  const starters = lang === 'id' ? STARTER_PROMPTS_ID : STARTER_PROMPTS_EN;

  async function sendQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    const historyPayload = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const userMsg: ChatTurn = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          history: historyPayload,
          currentPath: pathname || '/',
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        answer?: string;
        verified?: boolean;
        refused?: boolean;
        modelUsed?: string;
        mode?: 'live' | 'cached';
        unavailable?: boolean;
        unavailableReason?: string;
        error?: string;
      } | null;

      if (!res.ok || !body?.answer) {
        throw new Error(body?.error ?? `HTTP ${res.status}`);
      }

      const assistantMsg: ChatTurn = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: body.answer,
        verified: Boolean(body.verified),
        refused: Boolean(body.refused),
        modelUsed: body.modelUsed,
        mode: body.mode,
        unavailable: body.unavailable,
        unavailableReason: body.unavailableReason,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setError(
        lang === 'id'
          ? 'Asisten tidak merespons. Coba lagi sebentar.'
          : 'The assistant could not respond. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendQuestion(input);
  }

  return (
    <div className={`${styles.root} no-print`}>
      {open ? (
        <section
          className={styles.drawer}
          role="dialog"
          aria-label="JejakLahan Assist Chat"
        >
          <header className={styles.drawerHeader}>
            <div className={styles.headerMeta}>
              <strong className={styles.drawerTitle}>JejakLahan Assist</strong>
              <span className={styles.drawerSub}>
                {lang === 'id'
                  ? 'Asisten EUDR & Data Lahan (EN / ID)'
                  : 'Grounded EUDR & Plot AI (EN / ID)'}
              </span>
            </div>
            <div className={styles.headerActions}>
              {messages.length > 0 ? (
                <button
                  type="button"
                  className={styles.clearBtn}
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                >
                  {lang === 'id' ? 'Hapus' : 'Clear'}
                </button>
              ) : null}
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setOpen(false)}
                aria-label="Close JejakLahan Assist"
              >
                &times;
              </button>
            </div>
          </header>

          <div className={styles.messagesScroll} ref={listRef} aria-live="polite">
            <div className={styles.welcomeBox}>
              <p className={styles.welcomeText}>
                {lang === 'id'
                  ? 'Tanyakan status lahan (mis. R01, C-01, P003), lot ekspor, aturan EUDR, GeoJSON, e-STDB, UU PDP, atau Akad Syariah. Percakapan mendukung pertanyaan lanjutan.'
                  : 'Ask about any plot (e.g. R01, C-01, P003), export lots, EUDR rules & deadlines, GeoJSON specs, e-STDB, or Sharia Akad. Follow-up questions keep full context.'}
              </p>
              <div className={styles.starterGrid}>
                {starters.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className={styles.starterChip}
                    disabled={loading}
                    onClick={() => void sendQuestion(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user' ? styles.userBubbleWrap : styles.assistantBubbleWrap
                }
              >
                <div
                  className={
                    msg.role === 'user' ? styles.userBubble : styles.assistantBubble
                  }
                >
                  <p className={styles.bubbleText}>{msg.text}</p>
                  {msg.role === 'assistant' ? (
                    <div className={styles.bubbleFooter}>
                      <span
                        className={
                          msg.refused ? styles.refusedPill : styles.verifiedPill
                        }
                      >
                        {msg.refused
                          ? '× Out of scope'
                          : '✓ Grounded · Numbers checked'}
                      </span>
                      {msg.modelUsed ? (
                        <span className={styles.modelTag}>{msg.modelUsed}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {loading ? (
              <div className={styles.assistantBubbleWrap}>
                <div className={styles.typingBubble}>
                  {lang === 'id' ? 'Memeriksa data JejakLahan…' : 'Checking JejakLahan records…'}
                </div>
              </div>
            ) : null}

            {error ? (
              <div className={styles.errorText} role="alert">
                {error}
              </div>
            ) : null}
          </div>

          <form className={styles.composer} onSubmit={handleSubmit}>
            <input
              type="text"
              className={styles.input}
              placeholder={
                lang === 'id'
                  ? 'Tanya soal lahan, EUDR, atau lanjutkan topik...'
                  : 'Ask a follow-up in EN or ID…'
              }
              aria-label="Ask JejakLahan AI"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
            />
            <button
              type="submit"
              className={styles.sendBtn}
              disabled={loading || !input.trim()}
            >
              {lang === 'id' ? 'Kirim' : 'Send'}
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        className={styles.launcherBtn}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Ask JejakLahan AI"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={styles.launcherIcon}
        >
          <path
            d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H9.8L5 20.5V16H6.5A2.5 2.5 0 0 1 4 13.5v-8Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        <span className={styles.launcherLabel}>
          {open ? (lang === 'id' ? 'Tutup AI' : 'Close AI') : 'Ask JejakLahan AI'}
        </span>
      </button>
    </div>
  );
}
