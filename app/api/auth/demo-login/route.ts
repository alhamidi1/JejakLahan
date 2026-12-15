import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSupabaseServerClient,
  DEMO_USERS,
  getDemoAccountPassword,
} from '@/lib/supabase/server';

const DemoLoginSchema = z.object({
  role: z.enum(['exporter', 'cooperative', 'mapper', 'collection_point', 'reviewer']),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = DemoLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Unsupported role selected' }, { status: 400 });
  }

  const role = parsed.data.role;
  const demoUser = DEMO_USERS[role];
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: 'Supabase configuration is missing on the server' },
      { status: 500 }
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: demoUser.email,
    password: getDemoAccountPassword(),
  });

  if (error || !data.user) {
    return NextResponse.json(
      { ok: false, error: error?.message ?? 'Unable to start demo session' },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    user: {
      id: data.user.id,
      email: demoUser.email,
      fullName: demoUser.fullName,
      role,
      orgName: demoUser.orgName,
      homePath: demoUser.homePath,
    },
  });
}
