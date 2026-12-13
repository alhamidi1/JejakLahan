import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CODE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.mts',
  '.cjs',
  '.cts',
]);

const TEXT_EXTENSIONS = new Set([
  ...CODE_EXTENSIONS,
  '.json',
  '.geojson',
  '.md',
  '.css',
  '.txt',
]);

const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'coverage']);

const WORDING_REGEX = /deforestation[\s-]free/i;
const CONFIDENCE_REGEX = /(?:"confidence"|'confidence'|\bconfidence)\s*:\s*-?\d+(?:\.\d+)?/i;
const ADDRESS_REGEX = /(?:https?:\/\/|href\s*=\s*["'][^"']*)jejaklahan\.zip|jejaklahan\.zip\//i;
const STATUS_REGEXES = [
  /\bstatus\s*[!=]==?\s*['"](?:green|yellow|red)['"]/,
  /\bcase\s+['"](?:green|yellow|red)['"]\s*:/,
  /\{\s*(?:green|yellow|red)\s*:/,
];

function isTestFile(relPath) {
  const base = path.basename(relPath);
  return (
    /\.test\.[^.]+$/i.test(base) ||
    /\.spec\.[^.]+$/i.test(base)
  );
}

function collectFiles(rootDir, relSubDir, filterFn) {
  const startDir = path.join(rootDir, relSubDir);
  if (!existsSync(startDir)) {
    return [];
  }

  const results = [];
  const stack = [startDir];

  while (stack.length > 0) {
    const current = stack.pop();
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
      if (isTestFile(relPath)) continue;
      if (filterFn(relPath)) {
        results.push({ relPath, fullPath });
      }
    }
  }

  results.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return results;
}

function stripCommentsForWording(relPath, content) {
  const ext = path.extname(relPath).toLowerCase();
  if (!CODE_EXTENSIONS.has(ext)) {
    return content;
  }
  return content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

/**
 * Runs all four JejakLahan verification guards against the target workspace.
 *
 * @param {object} [options]
 * @param {string} [options.rootDir]
 * @param {string} [options.extraExportText]
 * @returns {{ ok: boolean, failures: Array<{ guard: string, file: string, message: string }> }}
 */
export function runGuards({ rootDir = process.cwd(), extraExportText = '' } = {}) {
  const failures = [];

  // 1) wording: scans app/, lib/, components/, fixtures/, plus extraExportText
  for (const dir of ['app', 'lib', 'components', 'fixtures']) {
    const files = collectFiles(rootDir, dir, (rel) =>
      TEXT_EXTENSIONS.has(path.extname(rel).toLowerCase())
    );
    for (const { relPath, fullPath } of files) {
      const raw = readFileSync(fullPath, 'utf8');
      const scanned = stripCommentsForWording(relPath, raw);
      if (WORDING_REGEX.test(scanned)) {
        failures.push({
          guard: 'wording',
          file: relPath,
          message: 'Banned phrase "deforestation-free" detected; use "screened: no deforestation detected" instead.',
        });
      }
    }
  }
  if (extraExportText && WORDING_REGEX.test(extraExportText)) {
    failures.push({
      guard: 'wording',
      file: '<export>',
      message: 'Banned phrase "deforestation-free" detected in export payload.',
    });
  }

  // 2) confidence: scans fixtures/, app/api/, plus extraExportText for numeric confidence fields
  for (const dir of ['fixtures', 'app/api']) {
    const files = collectFiles(rootDir, dir, (rel) =>
      TEXT_EXTENSIONS.has(path.extname(rel).toLowerCase())
    );
    for (const { relPath, fullPath } of files) {
      const content = readFileSync(fullPath, 'utf8');
      if (CONFIDENCE_REGEX.test(content)) {
        failures.push({
          guard: 'confidence',
          file: relPath,
          message: 'Numeric confidence field detected; strip all numeric confidence values before storing or returning payloads.',
        });
      }
    }
  }
  if (extraExportText && CONFIDENCE_REGEX.test(extraExportText)) {
    failures.push({
      guard: 'confidence',
      file: '<export>',
      message: 'Numeric confidence field detected in export payload.',
    });
  }

  // 3) address: scans app/, lib/, components/, fixtures/, README.md for jejaklahan.zip used as a URL
  for (const dir of ['app', 'lib', 'components', 'fixtures']) {
    const files = collectFiles(rootDir, dir, (rel) =>
      TEXT_EXTENSIONS.has(path.extname(rel).toLowerCase())
    );
    for (const { relPath, fullPath } of files) {
      const content = readFileSync(fullPath, 'utf8');
      if (ADDRESS_REGEX.test(content)) {
        failures.push({
          guard: 'address',
          file: relPath,
          message: 'jejaklahan.zip must not be used as a URL; use the HTTPS app origin instead.',
        });
      }
    }
  }
  const readmePath = path.join(rootDir, 'README.md');
  if (existsSync(readmePath) && statSync(readmePath).isFile()) {
    const readmeText = readFileSync(readmePath, 'utf8');
    if (ADDRESS_REGEX.test(readmeText)) {
      failures.push({
        guard: 'address',
        file: 'README.md',
        message: 'jejaklahan.zip must not be used as a URL in README.md.',
      });
    }
  }

  // 4) status: scans app/**/*.tsx and components/**/*.tsx (outside lib/format/status.ts)
  for (const dir of ['app', 'components']) {
    const files = collectFiles(rootDir, dir, (rel) => {
      if (rel === 'lib/format/status.ts') return false;
      return path.extname(rel).toLowerCase() === '.tsx';
    });
    for (const { relPath, fullPath } of files) {
      const content = readFileSync(fullPath, 'utf8');
      const matched = STATUS_REGEXES.some((pattern) => pattern.test(content));
      if (matched) {
        failures.push({
          guard: 'status',
          file: relPath,
          message: 'Raw status enum comparison or colour map detected in UI component; use lib/format/status.ts instead.',
        });
      }
    }
  }

  return {
    ok: failures.length === 0,
    failures,
  };
}

const isCli =
  typeof process.argv[1] === 'string' &&
  process.argv[1].length > 0 &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCli) {
  const result = runGuards({ rootDir: process.cwd() });
  if (!result.ok) {
    for (const failure of result.failures) {
      console.error(`FAIL [${failure.guard}] ${failure.file}: ${failure.message}`);
    }
    process.exit(1);
  }
  console.log('guards ok');
}
