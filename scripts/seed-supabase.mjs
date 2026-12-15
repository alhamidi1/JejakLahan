import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Module = require('node:module');

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function loadTsModule(relPath) {
  const absTarget = path.resolve(ROOT, relPath);
  const origResolveFilename = Module._resolveFilename;
  const origTsHook = require.extensions['.ts'];

  Module._resolveFilename = function (request, parent, ...rest) {
    if (request.startsWith('@/')) {
      const candidate = path.resolve(ROOT, request.slice(2));
      if (existsSync(candidate + '.ts')) return candidate + '.ts';
      if (existsSync(candidate)) return candidate;
    }
    if (request.startsWith('.') && parent?.filename) {
      const candidate = path.resolve(path.dirname(parent.filename), request);
      if (existsSync(candidate + '.ts')) return candidate + '.ts';
    }
    return origResolveFilename.call(this, request, parent, ...rest);
  };

  require.extensions['.ts'] = function (mod, filename) {
    const source = readFileSync(filename, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: filename,
    });
    return mod._compile(outputText, filename);
  };

  try {
    return require(absTarget);
  } finally {
    Module._resolveFilename = origResolveFilename;
    if (origTsHook) require.extensions['.ts'] = origTsHook;
    else delete require.extensions['.ts'];
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const {
  SEED_FARMS,
  SEED_FARMERS,
  SEED_REAL_PLOTS,
  SEED_REAL_SCREENS,
  SEED_REAL_LOTS,
  SEED_REAL_DELIVERIES,
} = loadTsModule('lib/data/seed.ts');

const { DEMO_USERS, getDemoAccountPassword } = loadTsModule('lib/supabase/server.ts');
const demoPassword = getDemoAccountPassword();

async function ensureDemoAuthUsers() {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 100 });
  if (listErr) throw listErr;
  const existingByEmail = new Map(
    (listData?.users ?? []).map((u) => [String(u.email ?? '').toLowerCase(), u])
  );

  for (const [role, info] of Object.entries(DEMO_USERS)) {
    const emailLower = info.email.toLowerCase();
    let userId = existingByEmail.get(emailLower)?.id;

    if (!userId) {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: info.email,
        password: demoPassword,
        email_confirm: true,
        user_metadata: { full_name: info.fullName, role },
      });
      if (createErr) throw createErr;
      userId = created.user.id;
    } else {
      await supabase.auth.admin.updateUserById(userId, {
        password: demoPassword,
        email_confirm: true,
      });
    }

    const { error: profErr } = await supabase.from('profiles').upsert({
      id: userId,
      email: info.email,
      full_name: info.fullName,
      role,
      org_name: info.orgName,
    });
    if (profErr) throw profErr;
  }
  console.log(`Seeded ${Object.keys(DEMO_USERS).length} demo auth users & profiles`);
}

async function seedDomainData() {
  const { error: farmErr } = await supabase.from('farms').upsert(
    SEED_FARMS.map((f) => ({
      id: f.id,
      name: f.name,
      producer_name: f.producerName,
      region: f.region,
      country: f.country,
      crop: f.crop,
      cooperative_name: f.cooperativeName,
      is_example: f.isExample,
    }))
  );
  if (farmErr) throw farmErr;

  const { error: farmerErr } = await supabase.from('farmers').upsert(
    SEED_FARMERS.map((f) => ({
      id: f.id,
      full_name: f.fullName,
      phone: f.phone,
      farm_id: f.farmId,
      cooperative_name: f.cooperativeName,
      consent_signed: f.consentSigned,
      consent_at: f.consentAt,
      consent_version: f.consentVersion,
    }))
  );
  if (farmerErr) throw farmerErr;

  const { error: plotErr } = await supabase.from('plots').upsert(
    SEED_REAL_PLOTS.map((p) => ({
      id: p.id,
      name: p.name,
      farm_id: p.farmId,
      farm_name: p.farmName,
      farmer_id: p.farmerId,
      crop: p.crop,
      region: p.region,
      area_ha: p.areaHa,
      planting_year: p.plantingYear,
      has_farm_record: p.hasFarmRecord,
      yield_cap_kg: p.yieldCapKg,
      geometry: p.geometry,
      is_real: p.isReal,
      is_example: p.isExample,
      is_visitor_demo: false,
      before_image_url: p.beforeImageUrl ?? null,
      after_image_url: p.afterImageUrl ?? null,
      before_date: p.beforeDate ?? null,
      after_date: p.afterDate ?? null,
      mapped_by: p.mappedBy,
    }))
  );
  if (plotErr) throw plotErr;

  // Replace initial screenings cleanly for seeded plots
  const seededPlotIds = SEED_REAL_PLOTS.map((p) => p.id);
  await supabase.from('screenings').delete().in('plot_id', seededPlotIds);

  const { error: screenErr } = await supabase.from('screenings').insert(
    Object.values(SEED_REAL_SCREENS).map((s) => ({
      plot_id: s.plotId,
      status: s.status,
      headline_sentence: s.headlineSentence,
      hits: s.hits,
      sources: Array.from(new Set(s.hits.map((h) => h.source))),
      mode: 'live',
      checked_at: s.checkedAt,
    }))
  );
  if (screenErr) throw screenErr;

  const { error: lotErr } = await supabase.from('lots').upsert(
    SEED_REAL_LOTS.map((l) => ({
      id: l.id,
      name: l.name,
      buyer_label: l.buyerLabel,
      exporter_name: l.exporterName,
      crop: l.crop,
      hs_code: l.hsCode,
      cooperative_name: l.cooperativeName,
      plot_ids: l.plotIds,
      is_real: l.isReal,
      is_example: l.isExample,
      sharia_akad: l.shariaAkad,
    }))
  );
  if (lotErr) throw lotErr;

  const { error: delErr } = await supabase.from('deliveries').upsert(
    SEED_REAL_DELIVERIES.map((d) => ({
      id: d.id,
      lot_id: d.lotId,
      plot_id: d.plotId,
      farmer_id: d.farmerId ?? null,
      kg: d.kg,
      bean_form: d.beanForm,
      over_yield_cap: d.overYieldCap,
      recorded_by: d.recordedBy,
      is_visitor_demo: false,
      delivered_at: d.deliveredAt,
    }))
  );
  if (delErr) throw delErr;

  console.log(
    `Seeded ${SEED_FARMS.length} farms, ${SEED_FARMERS.length} farmers, ${SEED_REAL_PLOTS.length} real plots, ${SEED_REAL_LOTS.length} lots, ${SEED_REAL_DELIVERIES.length} deliveries`
  );
}

await ensureDemoAuthUsers();
await seedDomainData();
console.log('supabase seed complete');
