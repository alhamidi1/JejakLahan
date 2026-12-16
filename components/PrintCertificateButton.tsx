'use client';

export default function PrintCertificateButton() {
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
      Print / Save PDF
    </button>
  );
}
