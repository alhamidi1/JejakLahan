export default function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
      <svg
        width={compact ? 30 : 38}
        height={compact ? 22 : 28}
        viewBox="0 0 64 44"
        fill="none"
        aria-hidden="true"
      >
        {/* Roasted Espresso Coffee Bean (left) + Molecular Links + Warm Gold Cocoa Pod (right) */}
        <ellipse
          cx="18"
          cy="22"
          rx="10"
          ry="13"
          transform="rotate(-18 18 22)"
          stroke="#3B1206"
          strokeWidth="2.2"
          fill="rgba(158, 112, 40, 0.12)"
        />
        <path
          d="M15 11 C19 17, 17 26, 21 32"
          stroke="#3B1206"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <ellipse
          cx="45"
          cy="22"
          rx="11"
          ry="14"
          transform="rotate(20 45 22)"
          stroke="#9E7028"
          strokeWidth="2.2"
          fill="rgba(158, 112, 40, 0.12)"
        />
        <path
          d="M42 10 C45 18, 44 26, 48 33"
          stroke="#9E7028"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="31" cy="11" r="3" fill="#3B1206" />
        <circle cx="32" cy="33" r="3" fill="#B88A3B" stroke="#3B1206" strokeWidth="1.2" />
        <path d="M26 14 L31 11 L37 14" stroke="#3B1206" strokeWidth="1.5" />
        <path d="M25 30 L32 33 L38 30" stroke="#9E7028" strokeWidth="1.5" />
      </svg>
      <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.05 }}>
        <span
          style={{
            fontFamily: 'var(--font-sans)',
            fontWeight: 800,
            letterSpacing: compact ? '0.1em' : '0.14em',
            fontSize: compact ? '0.95rem' : '1.05rem',
            color: '#111111',
            textTransform: 'uppercase',
          }}
        >
          JEJAKLAHAN
        </span>
        {!compact && (
          <span
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '0.58rem',
              fontWeight: 700,
              letterSpacing: '0.14em',
              color: '#9E7028',
              textTransform: 'uppercase',
              marginTop: '2px',
            }}
          >
            DIGITAL FARM TRACEABILITY
          </span>
        )}
      </span>
    </span>
  );
}
