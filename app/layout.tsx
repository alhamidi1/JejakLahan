import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import AppHeader from '@/components/AppHeader';
import { getEnvStatus } from '@/lib/env';
import './globals.css';
import styles from './layout.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'JejakLahan — Smallholder EUDR Screening',
  description:
    'Screens smallholder coffee plots for deforestation risk under EUDR and turns screened plots into lot-level export evidence.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const env = getEnvStatus();

  return (
    <html lang="en">
      <body>
        <div className={styles.shell}>
          <AppHeader
            env={{
              mode: env.mode,
              missing: env.missing,
              missingSources: env.missingSources,
            }}
          />
          <main className={styles.main}>{children}</main>
        </div>
      </body>
    </html>
  );
}
