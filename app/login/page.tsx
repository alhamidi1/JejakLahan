'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import type { UserRole } from '@/lib/data/seed';
import styles from './login.module.css';

interface RoleCardInfo {
  role: UserRole;
  code: string;
  titleEn: string;
  titleId: string;
  device: string;
  descEn: string;
  descId: string;
  target: string;
}

const ROLE_CARDS: RoleCardInfo[] = [
  {
    role: 'exporter',
    code: '01',
    titleEn: 'Exporter Compliance Officer',
    titleId: 'Petugas Kepatuhan Eksportir',
    device: 'Laptop / Tablet',
    descEn: 'Live Realtime map, bulk CSV/GeoJSON upload, EU GeoJSON export & Due Diligence packs.',
    descId: 'Peta Realtime, unggah massal CSV/GeoJSON, ekspor GeoJSON UE & pak uji tuntas.',
    target: '/dashboard',
  },
  {
    role: 'cooperative',
    code: '02',
    titleEn: 'Cooperative / BUMDes Admin',
    titleId: 'Admin Koperasi / BUMDes',
    device: 'Laptop or Phone',
    descEn: 'Manage smallholder farmer registry (UU PDP) and print A4 Farmer ID QR cards.',
    descId: 'Kelola daftar petani (UU PDP) dan cetak kartu QR ID Petani ukuran A4.',
    target: '/dashboard?tab=cooperative',
  },
  {
    role: 'mapper',
    code: '03',
    titleEn: 'Village Field Mapper',
    titleId: 'Pemeta Lahan Desa',
    device: 'Android / iPhone (Field App)',
    descEn: 'Draw polygon or paste 6-decimal GPS, capture farmer UU PDP consent & field photo.',
    descId: 'Gambar poligon atau tempel GPS 6-desimal, persetujuan UU PDP & foto lapangan.',
    target: '/mapper',
  },
  {
    role: 'collection_point',
    code: '04',
    titleEn: 'Collection-Point Operator',
    titleId: 'Operator Titik Kumpul',
    device: 'Mobile Station App',
    descEn: 'Scan/enter Farmer ID, record harvested kg into export lots with live 900 kg/ha yield cap.',
    descId: 'Pindai/ketik ID Petani, catat panen kg ke lot dengan pengawasan batas 900 kg/ha.',
    target: '/collection',
  },
  {
    role: 'reviewer',
    code: '05',
    titleEn: 'Compliance Reviewer',
    titleId: 'Peninjau Kepatuhan',
    device: 'Audit Desk',
    descEn: 'Resolve uncertain yellow plots with evidence logs. Cannot override R1 post-2020 loss.',
    descId: 'Selesaikan lahan kuning dengan bukti. Tidak dapat membatalkan blokir hutan R1.',
    target: '/review',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDemoRole(card: RoleCardInfo) {
    setError(null);
    setLoadingRole(card.role);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: card.role }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Failed to open demo role session');
        return;
      }
      router.push(card.target);
      router.refresh();
    } catch {
      setError('Network error signing into demo role');
    } finally {
      setLoadingRole(null);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; profile?: { role: UserRole } };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Invalid email or password');
        return;
      }
      const match = ROLE_CARDS.find((c) => c.role === json.profile?.role);
      router.push(match?.target ?? '/dashboard');
      router.refresh();
    } catch {
      setError('Network error during sign-in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.headerBlock}>
        <p className={styles.eyebrow}>SUPABASE AUTH &amp; ROW-LEVEL SECURITY</p>
        <h1 className={styles.title}>
          {lang === 'id'
            ? 'Masuk ke Ruang Kerja Peran JejakLahan'
            : 'Enter the JejakLahan Role Workspace'}
        </h1>
        <p className={styles.lead}>
          {lang === 'id'
            ? 'Untuk demo juri di booth, ketuk satu peran di sebelah kanan untuk membuat sesi Supabase Auth sungguhan tanpa mengetik kata sandi.'
            : 'All farmer PII and supply-chain actions sit behind Supabase Auth + RLS. For Grand Final booth judges, tap any role card below for instant 1-tap verified access.'}
        </p>
      </div>

      {error && (
        <div role="alert" className={styles.errorBanner}>
          {error}
        </div>
      )}

      <div className={styles.grid}>
        {/* Left: Instant Judge Role Access */}
        <section className={styles.rolesSection} aria-label="1-Tap Booth Demo Roles">
          <h2 className={styles.sectionTitle}>
            {lang === 'id' ? 'Akses Cepat Demo Juri (1-Ketuk)' : '1-Tap Judge & Partner Role Access'}
          </h2>
          <div className={styles.roleList}>
            {ROLE_CARDS.map((card) => {
              const busy = loadingRole === card.role;
              return (
                <button
                  key={card.role}
                  type="button"
                  disabled={loadingRole !== null || submitting}
                  onClick={() => handleDemoRole(card)}
                  className={styles.roleCard}
                >
                  <div className={styles.roleTop}>
                    <span className={styles.roleCode}>{card.code}</span>
                    <span className={styles.roleDevice}>{card.device}</span>
                  </div>
                  <div className={styles.roleTitle}>
                    {lang === 'id' ? card.titleId : card.titleEn}
                  </div>
                  <p className={styles.roleDesc}>{lang === 'id' ? card.descId : card.descEn}</p>
                  <span className={styles.roleAction}>
                    {busy
                      ? lang === 'id'
                        ? 'Membuka sesi Supabase...'
                        : 'Signing into Supabase...'
                      : lang === 'id'
                      ? 'Masuk sebagai peran ini →'
                      : 'Sign in as this role →'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Standard Partner Email Sign-In */}
        <section className={styles.formCard} aria-label="Partner Email Sign-In">
          <h2 className={styles.sectionTitle}>
            {lang === 'id' ? 'Masuk Akun Mitra Terundang' : 'Invite-Only Partner Sign-In'}
          </h2>
          <p className={styles.formNote}>
            {lang === 'id'
              ? 'Dalam operasional nyata, tidak ada pendaftaran bebas; eksportir dan koperasi hanya mendaftarkan pekerja lapangan yang diizinkan.'
              : 'In production, JejakLahan uses invite-only accounts. Only registered cooperative & exporter team members can write plots or deliveries.'}
          </p>

          <form onSubmit={handleEmailSubmit} className={styles.form}>
            <label className={styles.field}>
              <span>{lang === 'id' ? 'Email Kerja' : 'Partner Email'}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="exporter@jejaklahan.id"
                className={styles.input}
              />
            </label>

            <label className={styles.field}>
              <span>{lang === 'id' ? 'Kata Sandi' : 'Password'}</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className={styles.input}
              />
            </label>

            <button
              type="submit"
              disabled={submitting || loadingRole !== null}
              className={styles.submitBtn}
            >
              {submitting
                ? lang === 'id'
                  ? 'Memverifikasi...'
                  : 'Verifying...'
                : lang === 'id'
                ? 'Masuk ke Ruang Kerja'
                : 'Sign In with Email'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
