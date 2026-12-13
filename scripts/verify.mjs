import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const STEPS = [
  { label: 'npx tsc --noEmit', cmd: 'npx', args: ['tsc', '--noEmit'] },
  { label: 'npx vitest run', cmd: 'npx', args: ['vitest', 'run'] },
  { label: 'node scripts/check-docs.mjs', cmd: process.execPath, args: ['scripts/check-docs.mjs'] },
  { label: 'node scripts/check-fixtures.mjs', cmd: process.execPath, args: ['scripts/check-fixtures.mjs'] },
  { label: 'node scripts/check-map.mjs', cmd: process.execPath, args: ['scripts/check-map.mjs'] },
  { label: 'node scripts/check-export.mjs', cmd: process.execPath, args: ['scripts/check-export.mjs'] },
  { label: 'node scripts/guard.mjs', cmd: process.execPath, args: ['scripts/guard.mjs'] },
];

for (let i = 0; i < STEPS.length; i += 1) {
  const step = STEPS[i];
  console.log(`\n[${i + 1}/${STEPS.length}] ${step.label}`);
  const result = spawnSync(step.cmd, step.args, {
    cwd: rootDir,
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`FAIL: ${step.label} could not start (${result.error.message})`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`FAIL: ${step.label} exited with code ${result.status ?? 1}`);
    process.exit(result.status ?? 1);
  }
}

console.log('\nverify ok');
