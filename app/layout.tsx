import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import AppHeader from '@/components/AppHeader';
import AssistWidget from '@/components/AssistWidget';
import { LanguageProvider } from '@/components/LanguageProvider';
import { getEnvStatus } from '@/lib/env';
import type { Lang } from '@/lib/i18n/dictionary';
import { getAuthenticatedProfile } from '@/lib/supabase/server';
import './globals.css';
import styles from './layout.module.css';

export const dynamic = 'force-dynamic';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-cormorant',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'JejakLahan — Every Origin Has A Story · Smallholder EUDR Traceability',
  description:
    'Screens Indonesian smallholder coffee and cocoa plots against open satellite data under EUDR and links harvest sales into export-ready GeoJSON and QR lot passports.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FFFFFF',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const env = getEnvStatus();
  const profile = await getAuthenticatedProfile();
  const cookieStore = await cookies();
  const rawLang = cookieStore.get('jl_lang')?.value;
  const initialLang: Lang = rawLang === 'id' ? 'id' : 'en';

  return (
    <html
      lang={initialLang}
      className={`${cormorant.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body>
        <LanguageProvider initialLang={initialLang}>
          <div className={styles.shell}>
            <AppHeader
              env={{
                mode: env.mode,
                missing: env.missing,
                missingSources: env.missingSources,
              }}
              initialProfile={profile}
            />
            <main className={styles.main}>{children}</main>
          </div>
          <AssistWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
