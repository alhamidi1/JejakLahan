import type { UserRole } from '@/lib/data/seed';

export const ACTIVE_ROLES = ['exporter', 'cooperative', 'mapper'] as const;

export type ActiveUserRole = (typeof ACTIVE_ROLES)[number];

export interface RoleNavLink {
  href: string;
  labelEn: string;
  labelId: string;
}

export interface RoleConfigEntry {
  home: string;
  labelEn: string;
  labelId: string;
  navLinks: RoleNavLink[];
}

export const ROLE_CONFIG: Record<ActiveUserRole, RoleConfigEntry> = {
  exporter: {
    home: '/dashboard',
    labelEn: 'Exporter Desk',
    labelId: 'Meja Eksportir',
    navLinks: [
      { href: '/dashboard', labelEn: 'Exporter Desk', labelId: 'Meja Eksportir' },
      { href: '/lots', labelEn: 'Export Lots', labelId: 'Lot Ekspor' },
      { href: '/review', labelEn: 'Compliance Review', labelId: 'Tinjau Kepatuhan' },
    ],
  },
  cooperative: {
    home: '/cooperative',
    labelEn: 'Cooperative / BUMDes',
    labelId: 'Koperasi / BUMDes',
    navLinks: [
      { href: '/cooperative', labelEn: 'Cooperative Hub', labelId: 'Pusat Koperasi' },
      { href: '/collection', labelEn: 'Harvest Collection', labelId: 'Titik Kumpul' },
      { href: '/dashboard/cards', labelEn: 'Farmer QR Cards', labelId: 'Kartu QR Petani' },
    ],
  },
  mapper: {
    home: '/mapper',
    labelEn: 'Village Mapper',
    labelId: 'Pemeta Lahan',
    navLinks: [{ href: '/mapper', labelEn: 'Field Mapper', labelId: 'Pemeta Lahan' }],
  },
};

export function normalizeRole(role: UserRole | string | null | undefined): ActiveUserRole {
  switch (role) {
    case 'cooperative':
    case 'collection_point':
      return 'cooperative';
    case 'mapper':
      return 'mapper';
    case 'exporter':
    case 'reviewer':
    default:
      return 'exporter';
  }
}

export function getRoleHomePath(role: UserRole | string | null | undefined): string {
  return ROLE_CONFIG[normalizeRole(role)].home;
}
