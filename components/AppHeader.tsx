'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import styles from './AppHeader.module.css';

export interface AppHeaderProps {
  env: {
    mode: string;
    missing: string[];
    missingSources: string[];
  };
}

const NAV_ITEMS = [
  { href: '/', label: 'Overview', matchPrefix: false },
  { href: '/map', label: 'Map', matchPrefix: true },
  { href: '/lots', label: 'Lots', matchPrefix: true },
  { href: '/assist', label: 'Assist', matchPrefix: true },
  { href: '/how', label: 'How it works', matchPrefix: true },
  { href: '/passport/LOT-DEMO-A', label: 'Passport', matchPrefix: '/passport' },
] as const;

function isRouteActive(pathname: string, item: (typeof NAV_ITEMS)[number]): boolean {
  if (typeof item.matchPrefix === 'string') {
    return pathname.startsWith(item.matchPrefix);
  }
  if (!item.matchPrefix) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AppHeader({ env }: AppHeaderProps) {
  const pathname = usePathname() || '/';
  const mobileMenuRef = useRef<HTMLUListElement | null>(null);
  const hasMissing = env.missing.length > 0;
  const isPassportRoute = pathname.startsWith('/passport');

  function closeMobileMenu() {
    const el = mobileMenuRef.current as (HTMLUListElement & { hidePopover?: () => void }) | null;
    if (el && typeof el.hidePopover === 'function') {
      try {
        el.hidePopover();
      } catch {
        // Ignore if already closed.
      }
    }
  }

  if (isPassportRoute) {
    return (
      <header className={styles.passportHeader}>
        <div className={styles.passportInner}>
          <div className={styles.brandGroup}>
            <Link href="/" className={styles.brand}>
              <span className={styles.brandMark} aria-hidden="true">
                JL
              </span>
              <span className={styles.brandWord}>JejakLahan</span>
            </Link>
            <span className={styles.demoTag}>Demo data</span>
          </div>

          <Link href="/" className={styles.passportBackLink}>
            Back to the app &rarr;
          </Link>
        </div>
      </header>
    );
  }

  const statusPillLabel =
    env.mode === 'cached'
      ? 'Demo data · saved results'
      : hasMissing
        ? `Demo data · ${env.mode}`
        : `Live · ${env.mode}`;

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            JL
          </span>
          <span className={styles.brandWord}>JejakLahan</span>
        </Link>

        <nav className={styles.desktopNav} aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = isRouteActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={styles.navLink}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.rightControls}>
          <button
            type="button"
            className={hasMissing ? styles.statusPillWarn : styles.statusPillLive}
            popoverTarget="jl-env-popover"
            aria-label="Inspect data mode and source key status"
          >
            <span
              className={hasMissing ? styles.dotWarn : styles.dotLive}
              aria-hidden="true"
            />
            <span>{statusPillLabel}</span>
          </button>

          <div
            id="jl-env-popover"
            popover="auto"
            className={styles.envPopover}
            role="status"
            aria-live="polite"
          >
            <div className={styles.popoverHeader}>
              <span className={styles.popoverTitle}>Data status</span>
              <span className={styles.demoTag}>Demo data</span>
            </div>
            <p className={styles.popoverLine}>
              {env.mode === 'cached' ? (
                <>
                  <strong>Results:</strong> saved demo data (not a live check)
                </>
              ) : (
                <>
                  <strong>Mode:</strong> <code className={styles.mono}>{env.mode}</code>
                </>
              )}
            </p>
            {hasMissing ? (
              <>
                <p className={styles.popoverLine}>
                  <strong>Missing keys:</strong>{' '}
                  <code className={styles.mono}>{env.missing.join(', ')}</code>
                </p>
                <p className={styles.popoverMuted}>
                  {env.missingSources.join(', ')} unavailable; fixture records and cached screening
                  results remain active. Missing sources are never treated as a pass.
                </p>
              </>
            ) : (
              <p className={styles.popoverMuted}>
                All data sources are set up. Results on this demo come from saved data.
              </p>
            )}
          </div>

          <button
            type="button"
            className={styles.menuButton}
            popoverTarget="jl-mobile-nav"
            aria-controls="jl-mobile-nav"
            aria-label="Open navigation menu"
          >
            <span className={styles.menuIcon} aria-hidden="true">
              &#9776;
            </span>
            <span>Menu</span>
          </button>

          <ul
            ref={mobileMenuRef}
            id="jl-mobile-nav"
            popover="auto"
            className={styles.mobilePopover}
            aria-label="Mobile navigation"
          >
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={styles.mobileNavLink}
                    onClick={closeMobileMenu}
                  >
                    <span>{item.label}</span>
                    {active ? <span className={styles.mobileCurrentTag}>Current</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </header>
  );
}

export default AppHeader;
