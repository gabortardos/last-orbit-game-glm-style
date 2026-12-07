#!/usr/bin/env node
/**
 * APPROVED ASSET INTEGRITY CHECK (R1-W07, third owner playtest directive §6).
 *
 * Hashes every file under apps/hotseat/public/visual and compares the set
 * against the committed baseline manifest (docs/reference/approved-assets-manifest.json,
 * generated at the approved-artwork checkpoint 26fafce). Any modified, added or
 * missing artwork file fails the check — approved card graphics and the brand
 * lockup may never drift silently.
 *
 * Usage:  node tools/check-assets.mjs [--update]
 *   --update regenerates the manifest (ONLY under an explicit artwork-change
 *   decision — never to silence a failure).
 * Exit codes: 0 = identical, 1 = drift detected, 2 = usage/IO.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = join(ROOT, 'apps/hotseat/public/visual');
const MANIFEST = join(ROOT, 'docs/reference/approved-assets-manifest.json');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const files = walk(ASSETS).sort();
const current = {};
for (const f of files) {
  current[relative(ASSETS, f)] = createHash('sha256').update(readFileSync(f)).digest('hex');
}

if (process.argv.includes('--update')) {
  writeFileSync(MANIFEST, JSON.stringify(current, null, 2) + '\n');
  console.log(`✓ manifest updated — ${Object.keys(current).length} files hashed from ${relative(ROOT, ASSETS)}`);
  process.exit(0);
}

let baseline;
try {
  baseline = JSON.parse(readFileSync(MANIFEST, 'utf8'));
} catch (e) {
  console.error(`✗ cannot read baseline manifest ${MANIFEST}: ${e.message}`);
  process.exit(2);
}

const drift = [];
for (const [file, hash] of Object.entries(current)) {
  if (!(file in baseline)) drift.push(`ADDED   ${file}`);
  else if (baseline[file] !== hash) drift.push(`MODIFIED ${file}`);
}
for (const file of Object.keys(baseline)) {
  if (!(file in current)) drift.push(`MISSING  ${file}`);
}

if (drift.length > 0) {
  for (const d of drift) console.error(`✗ ${d}`);
  console.error(`\nASSET INTEGRITY FAILED — ${drift.length} drift(s) against the approved manifest.`);
  process.exit(1);
}
console.log(`✓ ASSET INTEGRITY OK — ${Object.keys(current).length} approved files identical to the manifest.`);
