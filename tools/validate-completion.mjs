#!/usr/bin/env node
/**
 * COMPLETION VALIDATOR — D-053 (R1-P03, owner directive 2026-12-05 part A §5).
 *
 * Checks REPORTING INTEGRITY only: compares a contract's mandatory requirement
 * inventory against a ledger's evidence records and refuses a COMPLETE verdict
 * unless every mandatory requirement genuinely supports it. It does NOT replace
 * actually running tests, taking screenshots or inspecting rendered results.
 *
 * Usage:   node tools/validate-completion.mjs <contract.json> <ledger.md>
 *          npm run verify:completion -- docs/ledgers/<ledger>.md
 * Exit codes: 0 = verdict supported; 1 = validation failure; 2 = usage/IO.
 */
import { readFileSync } from 'node:fs';

const STATUSES = ['NOT_RUN', 'FAIL', 'PASS', 'BLOCKED', 'AWAITING_EXTERNAL_REVIEW'];
const VERDICTS = ['COMPLETE', 'INCOMPLETE'];
/** Git commit hashes (short 7+ or full 40) are the only valid PASS revisions. */
const REVISION_RE = /^[0-9a-f]{7,40}$/;
/** Placeholder evidence can never support PASS (QA-V-085: "missing or placeholder
 * evidence cannot support PASS"). Matched against the whole trimmed cell. */
const PLACEHOLDER_RE = /^(?:-|—|–|tbd|todo|fixme|n\/?a|none|pending|placeholder|coming soon|\.{3,}|<{1,2}[^>]*>{1,2}|\(?see above\)?|\(?same as above\)?|rev\.?\s*\?)$/i;

export function validateLedger(contract, ledgerText) {
  const errors = [];
  const contractIds = contract.requirements.map((r) => r.id);
  // ---- contract-side integrity: duplicate requirement IDs may not silently pass
  const contractSeen = new Set();
  for (const id of contractIds) {
    if (contractSeen.has(id)) errors.push(`duplicate requirement ID in contract: ${id} — a weakened/duplicated inventory is invalid`);
    contractSeen.add(id);
  }
  const contractById = new Map(contract.requirements.map((r) => [r.id, r]));

  // ---- parse ledger records: "| <ID> | <STATUS> | <evidence> | <revision> | <notes> |"
  const records = [];
  const seen = new Set();
  for (const raw of ledgerText.split('\n')) {
    const m = raw.match(/^\|\s*([A-Za-z0-9-]+)\s*\|\s*([A-Z_]+)\s*\|\s*([^|]*)\|\s*([^|]*)\|/);
    if (!m) continue;
    const id = m[1].trim();
    const status = m[2].trim();
    if (id === 'ID' && status === 'STATUS') continue; // markdown table header row, not a record
    const evidence = m[3].trim();
    const revision = m[4].trim();
    if (seen.has(id)) errors.push(`duplicate requirement ID in ledger: ${id}`);
    seen.add(id);
    if (!contractById.has(id)) errors.push(`ledger records unknown requirement "${id}" — inventing or renaming requirements is forbidden`);
    if (!STATUSES.includes(status)) errors.push(`${id}: unsupported status "${status}" (allowed: ${STATUSES.join(', ')})`);
    records.push({ id, status, evidence, revision, raw });
  }
  if (records.length === 0) errors.push('no ledger records found (expected "| ID | STATUS | evidence | revision | …" rows)');

  // ---- inventory completeness: every contract requirement must appear
  for (const id of contractIds) {
    if (!seen.has(id)) errors.push(`missing ledger record for contract requirement ${id} — requirements may never be silently dropped`);
  }

  // ---- authorized deferrals only those the contract lists by deferredIds
  const deferredIds = new Set();
  for (const d of contract.authorizedDeferrals ?? []) {
    for (const id of d.deferredIds ?? []) deferredIds.add(id);
  }

  // ---- per-record integrity
  for (const r of records) {
    const spec = contractById.get(r.id);
    if (!spec) continue;
    const mandatory = spec.mandatory !== false;
    if (mandatory && ['NOT_RUN', 'FAIL'].includes(r.status)) {
      errors.push(`${r.id}: mandatory requirement is ${r.status} — cannot stand in a completed ledger`);
    }
    if (r.status === 'PASS') {
      if (r.evidence.length < 3 || PLACEHOLDER_RE.test(r.evidence.replace(/`/g, '').trim())) {
        errors.push(`${r.id}: PASS without recorded evidence (command/output/screenshot reference) — placeholder evidence cannot support PASS`);
      }
      if (!REVISION_RE.test(r.revision)) {
        errors.push(`${r.id}: PASS without a valid source revision (7–40 hex-digit git commit hash required)`);
      }
    }
    if (r.status === 'BLOCKED' && !/blocker|blocked by/i.test(r.raw)) {
      errors.push(`${r.id}: BLOCKED must name its exact blocker and the next recovery action`);
    }
    if (r.status === 'AWAITING_EXTERNAL_REVIEW' && !deferredIds.has(r.id) && !/R[23]|deferred|awaiting (owner|visual)/i.test(r.raw)) {
      errors.push(`${r.id}: AWAITING_EXTERNAL_REVIEW must cite its authorizing deferral/review (R2/R3 scope or named reviewer)`);
    }
  }

  // ---- explicit verdict required (QA-V-085): a ledger without an explicit,
  // valid verdict line cannot pass validation at all.
  const verdictMatch = ledgerText.match(/^\s*verdict:\s*(\S+)/mi);
  if (!verdictMatch) {
    errors.push('no explicit verdict line found (expected "verdict: COMPLETE" or "verdict: INCOMPLETE") — an explicit valid completion verdict is required');
  } else if (!VERDICTS.includes(verdictMatch[1].toUpperCase())) {
    errors.push(`unsupported verdict "${verdictMatch[1]}" (allowed: ${VERDICTS.join(', ')})`);
  } else {
    const verdict = verdictMatch[1].toUpperCase();
    const openProblems = records.filter((r) => {
      const spec = contractById.get(r.id);
      if (!spec || spec.mandatory === false) return false;
      return !['PASS'].includes(r.status) && !deferredIds.has(r.id);
    });
    if (verdict === 'COMPLETE' && openProblems.length > 0) {
      errors.push(`verdict COMPLETE is inconsistent with recorded statuses: ${openProblems.map((r) => `${r.id}=${r.status}`).join(', ')}`);
    }
  }

  // ---- authoritative inventory pin (QA-V-085): the ledger must declare the
  // contract inventory it was built from, and it must MATCH the actual contract —
  // weakening the contract (dropping/renaming requirements, downgrading its
  // version) breaks the declaration instead of silently passing.
  const invMatch = ledgerText.match(/^\s*contract inventory:\s*(\S+)\s+v(\d+)\s+[—–-]\s*(\d+)\s+requirements/mi);
  if (!invMatch) {
    errors.push('no "contract inventory: <name> v<n> — <count> requirements" declaration found — the authoritative inventory must be pinned so it cannot be silently weakened');
  } else {
    const [, name, version, count] = invMatch;
    if (name !== contract.contract) errors.push(`ledger pins contract "${name}" but the validated contract is "${contract.contract}"`);
    if (Number(version) !== Number(contract.version)) errors.push(`ledger pins contract version v${version} but the validated contract is v${contract.version} — version downgrade/upgrade is a weakened inventory until the ledger is re-seeded`);
    if (Number(count) !== contract.requirements.length) errors.push(`ledger pins ${count} requirements but the contract carries ${contract.requirements.length} — the authoritative inventory may not be silently weakened`);
  }
  return errors;
}

// ---- CLI (only when executed directly; importing modules must not exit) ----
const invokedDirectly = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (invokedDirectly) {
  runCli();
}
function runCli() {
  const [contractPath, ledgerPath] = process.argv.slice(2);
  if (!contractPath || !ledgerPath) {
    console.error('usage: node tools/validate-completion.mjs <contract.json> <ledger.md>');
    process.exit(2);
  }
  let contract, ledgerText;
  try {
    contract = JSON.parse(readFileSync(contractPath, 'utf8'));
    ledgerText = readFileSync(ledgerPath, 'utf8');
  } catch (e) {
    console.error(`✗ cannot read inputs: ${e.message}`);
    process.exit(2);
  }
  const errors = validateLedger(contract, ledgerText);
  if (errors.length > 0) {
    for (const e of errors) console.error(`✗ ${e}`);
    console.error(`\nVALIDATION FAILED — ${errors.length} problem(s). The ledger does NOT support its verdict.`);
    process.exit(1);
  }
  const verdict = ledgerText.match(/^\s*verdict:\s*(\S+)/im)?.[1] ?? '(none declared)';
  const n = ledgerText
    .split('\n')
    .filter((l) => {
      const m = l.match(/^\|\s*([A-Za-z0-9-]+)\s*\|\s*([A-Z_]+)\s*\|/);
      return m !== null && !(m[1] === 'ID' && m[2] === 'STATUS');
    })
    .length;
  console.log(`✓ VALIDATION PASSED — ${contract.requirements.length} contract requirements, ${n} ledger records, verdict: ${verdict}`);
  console.log('  Reporting integrity supported. This checks the LEDGER only — actual testing, visual');
  console.log('  inspection and independent VISUAL/owner acceptance remain separate gates.');
}
