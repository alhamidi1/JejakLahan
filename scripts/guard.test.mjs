import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runGuards } from './guard.mjs';

const tempDirs = [];

function makeTempWorkspace() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jejaklahan-guard-'));
  tempDirs.push(dir);

  mkdirSync(path.join(dir, 'app', 'api', 'diag'), { recursive: true });
  mkdirSync(path.join(dir, 'components'), { recursive: true });
  mkdirSync(path.join(dir, 'lib', 'format'), { recursive: true });
  mkdirSync(path.join(dir, 'fixtures'), { recursive: true });

  writeFileSync(
    path.join(dir, 'app', 'page.tsx'),
    'export default function HomePage() { return <main>Screened: no deforestation detected</main>; }\n'
  );
  writeFileSync(
    path.join(dir, 'app', 'api', 'diag', 'route.ts'),
    'export async function GET() { return Response.json({ ok: true, confidence: "high" }); }\n'
  );
  writeFileSync(
    path.join(dir, 'lib', 'format', 'status.ts'),
    'export const STATUS_COLORS = { green: "#166534", yellow: "#854d0e", red: "#991b1b" };\n'
  );
  writeFileSync(
    path.join(dir, 'fixtures', 'alerts.json'),
    JSON.stringify({ rows: [{ d: '2024-03-10', confidence: 'high', ha: 0.12 }] }, null, 2)
  );
  writeFileSync(
    path.join(dir, 'README.md'),
    '# JejakLahan\n\nV1 source archive: jejaklahan.zip\n'
  );

  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('scripts/guard.mjs', () => {
  it('passes on a clean workspace and allows non-numeric GFW confidence strings', () => {
    const dir = makeTempWorkspace();
    const result = runGuards({ rootDir: dir });
    expect(result.ok).toBe(true);
    expect(result.failures).toEqual([]);
  });

  it('fails wording guard when "deforestation-free" appears in app/ or fixtures/', () => {
    const dir = makeTempWorkspace();
    writeFileSync(
      path.join(dir, 'app', 'page.tsx'),
      'export default function HomePage() { return <main>Certified deforestation-free coffee</main>; }\n'
    );

    const appResult = runGuards({ rootDir: dir });
    expect(appResult.ok).toBe(false);
    expect(appResult.failures.some((f) => f.guard === 'wording' && f.file === 'app/page.tsx')).toBe(true);

    const dir2 = makeTempWorkspace();
    writeFileSync(
      path.join(dir2, 'fixtures', 'lots.json'),
      JSON.stringify({ note: 'Deforestation Free lot' })
    );
    const fixtureResult = runGuards({ rootDir: dir2 });
    expect(fixtureResult.ok).toBe(false);
    expect(fixtureResult.failures.some((f) => f.guard === 'wording' && f.file === 'fixtures/lots.json')).toBe(true);
  });

  it('fails confidence guard when numeric "confidence": 0.87 appears in fixtures/ or app/api/', () => {
    const dir = makeTempWorkspace();
    writeFileSync(
      path.join(dir, 'fixtures', 'photo.json'),
      JSON.stringify({ class: 'coffee under shade', confidence: 0.87 })
    );

    const result = runGuards({ rootDir: dir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.guard === 'confidence' && f.file === 'fixtures/photo.json')).toBe(true);

    const dir2 = makeTempWorkspace();
    writeFileSync(
      path.join(dir2, 'app', 'api', 'diag', 'route.ts'),
      'export async function GET() { return Response.json({ confidence: 0.91 }); }\n'
    );
    const apiResult = runGuards({ rootDir: dir2 });
    expect(apiResult.ok).toBe(false);
    expect(apiResult.failures.some((f) => f.guard === 'confidence' && f.file === 'app/api/diag/route.ts')).toBe(true);
  });

  it('fails address guard when jejaklahan.zip is used as a URL in app/ or README.md', () => {
    const dir = makeTempWorkspace();
    writeFileSync(
      path.join(dir, 'app', 'page.tsx'),
      'export default function HomePage() { return <a href="https://jejaklahan.zip/lot">Passport</a>; }\n'
    );

    const result = runGuards({ rootDir: dir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.guard === 'address' && f.file === 'app/page.tsx')).toBe(true);

    const dir2 = makeTempWorkspace();
    writeFileSync(
      path.join(dir2, 'README.md'),
      '# JejakLahan\n\nLive at https://jejaklahan.zip/passport/LOT-DEMO-A\n'
    );
    const readmeResult = runGuards({ rootDir: dir2 });
    expect(readmeResult.ok).toBe(false);
    expect(readmeResult.failures.some((f) => f.guard === 'address' && f.file === 'README.md')).toBe(true);
  });

  it('fails status guard when raw status comparison or colour map appears in app/**/*.tsx or components/**/*.tsx', () => {
    const dir = makeTempWorkspace();
    writeFileSync(
      path.join(dir, 'app', 'page.tsx'),
      'export default function HomePage({ status }: { status: string }) { return <span>{status === \'green\' ? "ok" : "warn"}</span>; }\n'
    );

    const result = runGuards({ rootDir: dir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.guard === 'status' && f.file === 'app/page.tsx')).toBe(true);

    const dir2 = makeTempWorkspace();
    writeFileSync(
      path.join(dir2, 'components', 'Badge.tsx'),
      'const COLORS = { green: "#00ff00", yellow: "#ffff00" };\nexport function Badge() { return <span style={{ color: COLORS.green }} />; }\n'
    );
    const compResult = runGuards({ rootDir: dir2 });
    expect(compResult.ok).toBe(false);
    expect(compResult.failures.some((f) => f.guard === 'status' && f.file === 'components/Badge.tsx')).toBe(true);
  });

  it('checks extraExportText for wording and numeric confidence', () => {
    const dir = makeTempWorkspace();
    const res1 = runGuards({ rootDir: dir, extraExportText: '{"claim":"deforestation-free"}' });
    expect(res1.ok).toBe(false);
    expect(res1.failures.some((f) => f.guard === 'wording' && f.file === '<export>')).toBe(true);

    const res2 = runGuards({ rootDir: dir, extraExportText: '{"confidence": 0.75}' });
    expect(res2.ok).toBe(false);
    expect(res2.failures.some((f) => f.guard === 'confidence' && f.file === '<export>')).toBe(true);
  });
});
