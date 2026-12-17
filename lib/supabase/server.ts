import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getRoleHomePath, normalizeRole, type ActiveUserRole } from '@/lib/auth/roles';
import type { UserRole } from '@/lib/data/seed';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  orgName: string;
}

export const DEMO_USERS: Record<
  UserRole,
  { email: string; fullName: string; orgName: string; homePath: string; deviceHint: string }
> = {
  exporter: {
    email: 'exporter@jejaklahan.id',
    fullName: 'Raka Pratama (Exporter Compliance)',
    orgName: 'Example Exporter',
    homePath: '/dashboard',
    deviceHint: 'Laptop / Tablet',
  },
  cooperative: {
    email: 'coop@jejaklahan.id',
    fullName: 'Siti Aminah (BUMDes / Cooperative)',
    orgName: 'Example Cooperative',
    homePath: '/cooperative',
    deviceHint: 'Laptop or Phone',
  },
  mapper: {
    email: 'mapper@jejaklahan.id',
    fullName: 'Andi Saputra (Village Mapper)',
    orgName: 'Lampung & Luwu Field Team',
    homePath: '/mapper',
    deviceHint: 'Mobile Field App',
  },
  collection_point: {
    email: 'collection@jejaklahan.id',
    fullName: 'Budi Hartono (Collection Point)',
    orgName: 'Kintamani Buying Station #02',
    homePath: '/collection',
    deviceHint: 'Mobile Station App',
  },
  reviewer: {
    email: 'reviewer@jejaklahan.id',
    fullName: 'Maya Qasimi (Compliance Reviewer)',
    orgName: 'TerraTrace Audit Desk',
    homePath: '/review',
    deviceHint: 'Audit Workstation',
  },
};

export function getDemoAccountPassword(): string {
  return process.env.DEMO_USER_PASSWORD?.trim() || 'TerraTrace#2026!';
}

export function getSupabasePublicConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (typeof window !== 'undefined') {
    throw new Error('Supabase admin client is server-only');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const config = getSupabasePublicConfig();
  if (!config) return null;
  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Ignore cookie writes inside Server Components where headers are read-only.
        }
      },
    },
  });
}

export async function getAuthenticatedProfile(): Promise<UserProfile | null> {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: profileRow } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, org_name')
      .eq('id', user.id)
      .maybeSingle();

    if (profileRow) {
      return {
        id: profileRow.id,
        email: profileRow.email,
        fullName: profileRow.full_name,
        role: profileRow.role as UserRole,
        orgName: profileRow.org_name,
      };
    }

    const demoMatch = Object.entries(DEMO_USERS).find(
      ([, info]) => info.email.toLowerCase() === (user.email ?? '').toLowerCase()
    );
    if (demoMatch) {
      const [role, info] = demoMatch;
      return {
        id: user.id,
        email: info.email,
        fullName: info.fullName,
        role: role as UserRole,
        orgName: info.orgName,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export async function requireRole(
  allowedRoles: ActiveUserRole[]
): Promise<UserProfile & { role: ActiveUserRole }> {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    redirect('/login');
  }
  const normalized = normalizeRole(profile.role);
  if (!allowedRoles.includes(normalized)) {
    redirect(getRoleHomePath(normalized));
  }
  return {
    ...profile,
    role: normalized,
  };
}
