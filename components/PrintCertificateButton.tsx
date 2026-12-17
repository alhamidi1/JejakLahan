'use client';

import { useLanguage } from '@/components/LanguageProvider';

export default function PrintCertificateButton() {
  const { lang } = useLanguage();
  return (
    <button
      type="button"
      className="no-print"
      onClick={() => window.print()}
      style={{
        background: 'var(--accent-forest)',
        border: '1px solid var(--accent-forest)',
        color: '#ffffff',
        borderRadius: '999px',
        padding: '0.35rem 0.85rem',
        fontSize: '0.78rem',
        fontWeight: 700,
        cursor: 'pointer',
      }}
    >
      {lang === 'id' ? 'Cetak / Simpan PDF' : 'Print / Save PDF'}
    </button>
  );
}
