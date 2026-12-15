'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ChangeEvent } from 'react';
import BrandLogo from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';
import type { UserRole } from '@/lib/data/seed';
import type { AppMode } from '@/lib/env';
import styles from './AppHeader.module.css';

interface EnvBannerInfo {
  mode: AppMode;
  missing: string[];
  missingSources: string[];
}

export interface HeaderUserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  orgName: string;
}

const ROLE_LABELS: Record<UserRole, { en: string; id: string; home: string }> = {
  exporter: { en: 'Exporter Desk', id: 'Eksportir', home: '/dashboard' },
  cooperative: { en: 'Cooperative / BUMDes', id: 'Koperasi / BUMDes', home: '/dashboard?tab=cooperative' },
  mapper: { en: 'Village Mapper', id: 'Pemeta Lahan', home: '/mapper' },
  collection_point: { en: 'Collection Point', id: 'Titik Kumpul', home: '/collection' },
  reviewer: { en: 'Compliance Reviewer', id: 'Peninjau Kepatuhan', home: '/review' },
};

export default function AppHeader({
  env,
  initialProfile,
}: {
  env: EnvBannerInfo;
  initialProfile: HeaderUserProfile | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, t } = useLanguage();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);

  const isActive = (href: string) => {
    const base = href.split('?')[0];
    if (base === '/') return pathname === '/';
    return pathname === base || pathname.startsWith(`${base}/`);
  };

  const publicLinks = [
    { href: '/', label: t('navOverview') },
    { href: '/explore', label: t('navExplore') },
    { href: '/passport/LOT-KINTAMANI-01', label: t('navPassport') },
    { href: '/how', label: t('navHow') },
    { href: '/assist', label: t('navAssist') },
  ];

  const workspaceLinks = [
    { href: '/dashboard', label: t('navDashboard') },
    { href: '/map', label: t('navMap') },
    { href: '/mapper', label: t('navMapper') },
    { href: '/collection', label: t('navCollection') },
    { href: '/lots', label: t('navLots') },
    { href: '/review', label: t('navReview') },
    { href: '/assist', label: t('navAssist') },
  ];

  const navLinks = initialProfile ? workspaceLinks : publicLinks;

  async function handleRoleSwitch(e: ChangeEvent<HTMLSelectElement>) {
    const nextRole = e.target.value as UserRole;
    if (!nextRole || switchingRole) return;
    setSwitchingRole(true);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      if (res.ok) {
        const target = ROLE_LABELS[nextRole]?.home ?? '/dashboard';
        router.push(target);
        router.refresh();
      }
    } finally {
      setSwitchingRole(false);
    }
  }

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setDrawerOpen(false);
    router.push('/');
    router.refresh();
  }

  const modeBadgeText =
    env.mode === 'live'
      ? lang === 'id'
        ? 'Satelit Langsung'
        : 'Live Satellite'
      : lang === 'id'
      ? 'Cadangan Demo'
      : 'Cached Backup';

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href={initialProfile ? '/dashboard' : '/'} className={styles.brand}>
          <BrandLogo compact />
        </Link>

        <nav className={styles.nav} aria-label="Primary navigation">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navLink} ${isActive(item.href) ? styles.navLinkActive : ''}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={styles.right}>
          <div className={styles.langToggle} role="group" aria-label="Language switch">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`${styles.langBtn} ${lang === 'en' ? styles.langBtnActive : ''}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('id')}
              className={`${styles.langBtn} ${lang === 'id' ? styles.langBtnActive : ''}`}
            >
              ID
            </button>
          </div>

          <span
            className={`${styles.modePill} ${
              env.mode === 'live' ? styles.modeLive : styles.modeCached
            }`}
            title={
              env.missing.length > 0
                ? `Missing keys: ${env.missing.join(', ')}`
                : 'Live satellite & Gemini endpoints ready'
            }
          >
            <span className={styles.modeDot} aria-hidden="true" />
            {modeBadgeText}
          </span>

          {initialProfile ? (
            <div className={styles.roleControls}>
              <select
                aria-label={t('roleSwitcherLabel')}
                className={styles.roleSelect}
                value={initialProfile.role}
                disabled={switchingRole}
                onChange={handleRoleSwitch}
              >
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((roleKey) => (
                  <option key={roleKey} value={roleKey}>
                    {lang === 'id' ? ROLE_LABELS[roleKey].id : ROLE_LABELS[roleKey].en}
                  </option>
                ))}
              </select>
              <button type="button" onClick={handleSignOut} className={styles.signOutBtn}>
                {t('navSignOut')}
              </button>
            </div>
          ) : (
            <Link href="/login" className={styles.ctaBtn}>
              {t('navSignIn')}
            </Link>
          )}

          <button
            type="button"
            className={styles.menuButton}
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setDrawerOpen((prev) => !prev)}
          >
            {drawerOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div id="mobile-nav-drawer" className={styles.mobileDrawer}>
          <nav className={styles.mobileNav} aria-label="Mobile navigation">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`${styles.mobileLink} ${
                  isActive(item.href) ? styles.mobileLinkActive : ''
                }`}
              >
                {item.label}
              </Link>
            ))}

            {initialProfile ? (
              <div className={styles.mobileRoleBox}>
                <label className={styles.mobileRoleLabel}>
                  {t('roleSwitcherLabel')}
                  <select
                    className={styles.mobileRoleSelect}
                    value={initialProfile.role}
                    disabled={switchingRole}
                    onChange={handleRoleSwitch}
                  >
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {lang === 'id' ? ROLE_LABELS[roleKey].id : ROLE_LABELS[roleKey].en}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={styles.mobileActionsRow}>
                  <Link
                    href="/"
                    onClick={() => setDrawerOpen(false)}
                    className={styles.mobileSecondaryBtn}
                  >
                    {t('navOverview')}
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className={styles.mobileSignOutBtn}
                  >
                    {t('navSignOut')}
                  </button>
                </div>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setDrawerOpen(false)}
                className={styles.mobileCtaBtn}
              >
                {t('navSignIn')}
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
