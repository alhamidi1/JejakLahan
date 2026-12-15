-- JejakLahan unified Postgres schema, RLS policies, Realtime & Storage setup.

create extension if not exists pgcrypto;

-- 1. User profiles (role-based workspace authorization)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null check (role in ('exporter', 'cooperative', 'mapper', 'collection_point', 'reviewer')),
  org_name text not null default 'TerraTrace Partner',
  created_at timestamptz not null default now()
);

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- 2. Farms / Cooperatives
create table if not exists public.farms (
  id text primary key,
  name text not null,
  producer_name text not null,
  region text not null,
  country text not null default 'ID',
  crop text not null check (crop in ('coffee', 'cocoa')),
  cooperative_name text not null,
  is_example boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Farmers (UU PDP protected PII: never readable by anon)
create table if not exists public.farmers (
  id text primary key,
  full_name text not null,
  phone text,
  farm_id text references public.farms(id) on delete set null,
  cooperative_name text not null,
  consent_signed boolean not null default false,
  consent_at timestamptz,
  consent_version text not null default 'UU-PDP-v1',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. Plots (polygons / points >= 0 ha)
create table if not exists public.plots (
  id text primary key,
  name text not null,
  farm_id text not null references public.farms(id) on delete cascade,
  farm_name text not null,
  farmer_id text references public.farmers(id) on delete set null,
  crop text not null check (crop in ('coffee', 'cocoa')),
  region text not null,
  area_ha double precision not null check (area_ha > 0),
  planting_year int,
  has_farm_record boolean not null default true,
  yield_cap_kg double precision,
  geometry jsonb not null,
  is_real boolean not null default true,
  is_example boolean not null default false,
  is_visitor_demo boolean not null default false,
  before_image_url text,
  after_image_url text,
  before_date text,
  after_date text,
  mapped_by text,
  created_at timestamptz not null default now()
);

-- 5. Screenings (rule engine verdicts & source citations)
create table if not exists public.screenings (
  id uuid primary key default gen_random_uuid(),
  plot_id text not null references public.plots(id) on delete cascade,
  status text not null check (status in ('green', 'yellow', 'red')),
  headline_sentence text not null,
  hits jsonb not null,
  sources jsonb not null default '[]'::jsonb,
  mode text not null default 'live' check (mode in ('live', 'cached')),
  checked_at timestamptz not null default now()
);
create index if not exists screenings_plot_id_checked_at_idx
  on public.screenings (plot_id, checked_at desc);

-- 6. Export Lots (coffee HS 0901 / cocoa HS 1801)
create table if not exists public.lots (
  id text primary key,
  name text not null,
  buyer_label text not null,
  exporter_name text not null default 'PT Nusantara Origin Exports',
  crop text not null check (crop in ('coffee', 'cocoa')),
  hs_code text not null,
  cooperative_name text not null,
  plot_ids text[] not null default '{}'::text[],
  is_real boolean not null default true,
  is_example boolean not null default false,
  sharia_akad text not null default 'Akad Wakalah & Ijarah (Rp 0 Farmer Fee)',
  created_at timestamptz not null default now()
);

-- 7. Deliveries (collection-point ledger linked to plot & lot)
create table if not exists public.deliveries (
  id text primary key,
  lot_id text not null references public.lots(id) on delete cascade,
  plot_id text not null references public.plots(id) on delete cascade,
  farmer_id text references public.farmers(id) on delete set null,
  kg double precision not null check (kg > 0),
  bean_form text not null default 'green_bean',
  over_yield_cap boolean not null default false,
  recorded_by text,
  is_visitor_demo boolean not null default false,
  delivered_at timestamptz not null default now()
);
create index if not exists deliveries_lot_id_idx on public.deliveries (lot_id, delivered_at desc);

-- 8. Field Photos (Gemini vision check log; never overrides R1/R2)
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  plot_id text not null references public.plots(id) on delete cascade,
  storage_path text,
  ai_class text not null,
  ai_reason text not null,
  visible_evidence text,
  taken_at timestamptz not null default now()
);

-- 9. Human Review Decisions (reviewer queue; R1 red blocked in API & trigger)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  plot_id text not null references public.plots(id) on delete cascade,
  reviewer_name text not null,
  decision text not null check (decision in ('cleared_to_green', 'confirmed_red', 'request_more_evidence')),
  note text not null,
  evidence_ref text,
  created_at timestamptz not null default now()
);
create index if not exists reviews_plot_id_created_at_idx on public.reviews (plot_id, created_at desc);

-- Enable Row Level Security on every table
alter table public.profiles enable row level security;
alter table public.farms enable row level security;
alter table public.farmers enable row level security;
alter table public.plots enable row level security;
alter table public.screenings enable row level security;
alter table public.lots enable row level security;
alter table public.deliveries enable row level security;
alter table public.photos enable row level security;
alter table public.reviews enable row level security;

-- Profiles RLS: user can read own profile
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles
  for select to authenticated
  using (auth.uid() = id);

-- Public read access for proof explorer, maps, and buyer passports (no PII)
drop policy if exists farms_public_read on public.farms;
create policy farms_public_read on public.farms for select to anon, authenticated using (true);

drop policy if exists plots_public_read on public.plots;
create policy plots_public_read on public.plots for select to anon, authenticated using (true);

drop policy if exists screenings_public_read on public.screenings;
create policy screenings_public_read on public.screenings for select to anon, authenticated using (true);

drop policy if exists lots_public_read on public.lots;
create policy lots_public_read on public.lots for select to anon, authenticated using (true);

drop policy if exists deliveries_public_read on public.deliveries;
create policy deliveries_public_read on public.deliveries for select to anon, authenticated using (true);

drop policy if exists photos_public_read on public.photos;
create policy photos_public_read on public.photos for select to anon, authenticated using (true);

drop policy if exists reviews_public_read on public.reviews;
create policy reviews_public_read on public.reviews for select to anon, authenticated using (true);

-- UU PDP PII protection: farmers table strictly authenticated roles only (no anon read/write)
drop policy if exists farmers_auth_read on public.farmers;
create policy farmers_auth_read on public.farmers
  for select to authenticated
  using (public.current_user_role() in ('exporter', 'cooperative', 'mapper', 'collection_point', 'reviewer'));

drop policy if exists farmers_role_insert on public.farmers;
create policy farmers_role_insert on public.farmers
  for insert to authenticated
  with check (public.current_user_role() in ('exporter', 'cooperative', 'mapper'));

-- Role-based write policies
drop policy if exists plots_role_insert on public.plots;
create policy plots_role_insert on public.plots
  for insert to authenticated
  with check (public.current_user_role() in ('exporter', 'cooperative', 'mapper'));

drop policy if exists screenings_role_insert on public.screenings;
create policy screenings_role_insert on public.screenings
  for insert to authenticated
  with check (public.current_user_role() in ('exporter', 'cooperative', 'mapper', 'reviewer'));

drop policy if exists deliveries_role_insert on public.deliveries;
create policy deliveries_role_insert on public.deliveries
  for insert to authenticated
  with check (public.current_user_role() in ('exporter', 'cooperative', 'collection_point'));

drop policy if exists photos_role_insert on public.photos;
create policy photos_role_insert on public.photos
  for insert to authenticated
  with check (public.current_user_role() in ('exporter', 'cooperative', 'mapper', 'reviewer'));

drop policy if exists reviews_role_insert on public.reviews;
create policy reviews_role_insert on public.reviews
  for insert to authenticated
  with check (public.current_user_role() in ('exporter', 'reviewer'));

-- Realtime publication for live phone-to-laptop sync
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plots'
  ) then
    alter publication supabase_realtime add table public.plots;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'screenings'
  ) then
    alter publication supabase_realtime add table public.screenings;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'deliveries'
  ) then
    alter publication supabase_realtime add table public.deliveries;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reviews'
  ) then
    alter publication supabase_realtime add table public.reviews;
  end if;
end $$;

-- Storage bucket for plot photos
insert into storage.buckets (id, name, public)
values ('plot-photos', 'plot-photos', true)
on conflict (id) do nothing;

drop policy if exists plot_photos_public_read on storage.objects;
create policy plot_photos_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'plot-photos');

drop policy if exists plot_photos_auth_upload on storage.objects;
create policy plot_photos_auth_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'plot-photos');
