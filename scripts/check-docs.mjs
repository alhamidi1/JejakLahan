import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MAX_AGENTS_BYTES = 6144;
const REQUIRED_DOCS = [
  'docs/build/01-product.md',
  'docs/build/02-tasks.md',
  'docs/build/03-rules.md',
  'docs/build/04-sources.md',
  'docs/build/05-fixtures.md',
  'docs/build/07-unknowns.md',
  'docs/build/08-verify.md',
  'docs/build/09-cuts.md',
  'docs/build/10-gotchas.md',
  'docs/build/11-open-inputs.md',
];

const failures = [];

const agentsPath = path.join(rootDir, 'AGENTS.md');
if (!existsSync(agentsPath)) {
  failures.push('AGENTS.md is missing');
} else {
  const sizeBytes = statSync(agentsPath).size;
  if (sizeBytes === 0) {
    failures.push('AGENTS.md is empty');
  }
  if (sizeBytes > MAX_AGENTS_BYTES) {
    failures.push(`AGENTS.md is ${sizeBytes} bytes (limit ${MAX_AGENTS_BYTES} bytes)`);
  }

  const agentsText = readFileSync(agentsPath, 'utf8');
  const backtickMatches = agentsText.matchAll(/`([^`]+)`/g);
  const checkedPaths = new Set();
  for (const match of backtickMatches) {
    const token = match[1].trim();
    if (
      token !== '.env.local' &&
      ((token.includes('/') && !token.includes(' ')) ||
        token === 'package.json' ||
        token === '.env.example')
    ) {
      if (checkedPaths.has(token)) continue;
      checkedPaths.add(token);
      if (!existsSync(path.join(rootDir, token))) {
        failures.push(`Path referenced in AGENTS.md does not exist: ${token}`);
      }
    }
  }
}

for (const relPath of REQUIRED_DOCS) {
  const fullPath = path.join(rootDir, relPath);
  if (!existsSync(fullPath)) {
    failures.push(`Required doc missing: ${relPath}`);
    continue;
  }
  const content = readFileSync(fullPath, 'utf8').trim();
  if (content.length === 0) {
    failures.push(`Required doc is empty: ${relPath}`);
  }
}

if (failures.length > 0) {
  for (const msg of failures) {
    console.error(`FAIL: ${msg}`);
  }
  process.exit(1);
}

console.log('docs ok');
