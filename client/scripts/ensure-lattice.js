#!/usr/bin/env node

/**
 * Skip build:lattice in dev when generated lattice and AI-layer outputs are
 * already newer than all source inputs. Production builds and tests still run
 * build:lattice unconditionally.
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIR = path.join(__dirname, '..');
const REPO_ROOT = path.join(CLIENT_DIR, '..');

const OUTPUT_FILES = [
  path.join(CLIENT_DIR, 'src', 'generated', 'codex-lattice.json'),
  path.join(CLIENT_DIR, 'src', 'generated', 'codex-lattice-meta.json'),
  path.join(CLIENT_DIR, 'src', 'generated', 'series.json'),
  path.join(CLIENT_DIR, 'src', 'generated', 'collections.json'),
  path.join(CLIENT_DIR, 'src', 'generated', 'codex-aliases.json'),
  path.join(CLIENT_DIR, 'src', 'generated', 'codex-search-index.json'),
  path.join(CLIENT_DIR, 'src', 'generated', 'glossary-index.json'),
  path.join(CLIENT_DIR, 'public', 'llms.txt'),
  path.join(CLIENT_DIR, 'public', 'llms.json'),
  path.join(CLIENT_DIR, 'public', 'connect.md'),
];

const INPUT_PATHS = [
  path.join(REPO_ROOT, 'data', 'codex-catalog.json'),
  path.join(REPO_ROOT, 'data', 'series.json'),
  path.join(REPO_ROOT, 'data', 'collections.json'),
  path.join(REPO_ROOT, 'data', 'codex-provenance.json'),
  path.join(CLIENT_DIR, 'public', 'md'),
  path.join(CLIENT_DIR, 'src', 'content', 'pages'),
  path.join(CLIENT_DIR, 'scripts'),
  path.join(CLIENT_DIR, 'src', 'lib', 'codex-search.js'),
  path.join(CLIENT_DIR, 'src', 'lib', 'connect-copy.js'),
  path.join(CLIENT_DIR, 'src', 'lib', 'glossary.js'),
  path.join(CLIENT_DIR, 'src', 'lib', 'markdown-export.js'),
];

function newestMtime(target) {
  if (!fs.existsSync(target)) return 0;
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) {
      newest = Math.max(newest, newestMtime(full));
    } else if (entry.isFile()) {
      newest = Math.max(newest, fs.statSync(full).mtimeMs);
    }
  }
  return newest;
}

function isFresh() {
  let oldestOutput = Infinity;
  for (const out of OUTPUT_FILES) {
    if (!fs.existsSync(out)) return false;
    oldestOutput = Math.min(oldestOutput, fs.statSync(out).mtimeMs);
  }
  let newestInput = 0;
  for (const input of INPUT_PATHS) {
    newestInput = Math.max(newestInput, newestMtime(input));
  }
  return oldestOutput >= newestInput;
}

if (isFresh()) {
  console.log('Lattice artifacts up to date — skipping rebuild. (Run "npm run build:lattice" to force.)');
} else {
  execFileSync(process.execPath, [path.join(__dirname, 'build-lattice.js')], {
    cwd: CLIENT_DIR,
    stdio: 'inherit',
  });
  execFileSync(process.execPath, [path.join(__dirname, 'build-ai-layer.js')], {
    cwd: CLIENT_DIR,
    stdio: 'inherit',
  });
}
