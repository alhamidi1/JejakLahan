'use client';

export default function PrintCertificateButton() {
  return (
    <button
      type="button"
      className="no-print"
      onClick={() => window.print()}
      style={{
        background: 'rgba(216, 179, 132, 0.16)',
        border: '1px solid rgba(216, 179, 132, 0.42)',
        color: '#D8B384',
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
