import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getEnvStatus } from '@/lib/env';
import './globals.css';
import styles from './layout.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'JejakLahan — Smallholder EUDR Screening',
  description:
    'Screens smallholder coffee plots for deforestation risk under EUDR and produces lot-level evidence trails.',
};

const NAV_ITEMS = [
  { href: '/', label: 'Overview' },
  { href: '/map', label: 'Map' },
  { href: '/lots', label: 'Lots' },
  { href: '/assist', label: 'Assist' },
  { href: '/how', label: 'How it works' },
  { href: '/passport/LOT-DEMO-A', label: 'Passport' },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  const env = getEnvStatus();
  const hasMissing = env.missing.length > 0;

  return (
    <html lang="en">
      <body>
        <div className={styles.shell}>
          <div
            className={hasMissing ? styles.banner : styles.bannerLive}
            role="status"
            aria-live="polite"
          >
            <div className={styles.bannerInner}>
              <span className={styles.badge}>mode: {env.mode}</span>
              <span className={styles.badge}>demo data</span>
              {hasMissing ? (
                <span>
                  Missing source keys ({env.missing.join(', ')}):{' '}
                  {env.missingSources.join(', ')} unavailable; running in cached mode.
                </span>
              ) : (
                <span>
                  All screening source keys configured ({env.mode} mode).
                </span>
              )}
            </div>
          </div>

          <header className={styles.header}>
            <div className={styles.headerInner}>
              <Link href="/" className={styles.brand}>
                JejakLahan
              </Link>
              <nav className={styles.nav} aria-label="Primary navigation">
                {NAV_ITEMS.map((item) => (
                  <Link key={item.href} href={item.href} className={styles.navLink}>
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          </header>

          <main className={styles.main}>{children}</main>
        </div>
      </body>
    </html>
  );
}
