/**
 * Completion-validator tests (R1-P03 / D-053). node --test, zero deps.
 * Proves BOTH directions: a genuine all-PASS ledger validates, and every
 * class of dishonest/incomplete ledger FAILS (missing, duplicate, failed,
 * blocked-without-cause, untested, unsupported PASS, missing evidence,
 * missing revision, unauthorized deferral, false COMPLETE verdict).
 * Run: node --test tools/validate-completion.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateLedger } from './validate-completion.mjs';

const contract = {
  contract: 'test-contract',
  version: 1,
  requirements: [
    { id: 'REQ-1', mandatory: true },
    { id: 'REQ-2', mandatory: true },
    { id: 'REQ-OPT', mandatory: false },
    { id: 'REQ-DEF', mandatory: true },
  ],
  authorizedDeferrals: [{ deferredIds: ['REQ-DEF'], target: 'R2', authority: 'contract §x' }],
};

const row = (id, status, evidence, revision, note = '') =>
  `| ${id} | ${status} | ${evidence} | ${revision} | ${note} |`;
/** Every honest ledger pins the inventory it was seeded from (QA-V-085). */
const PIN = 'contract inventory: test-contract v1 — 4 requirements';

const goodRows = () => [
  row('REQ-1', 'PASS', 'npm test exit 0, e2e/r1shell.png', 'cc2b111bdf'),
  row('REQ-2', 'PASS', 'screenshot evidence/e.png', 'cc2b111bdf'),
  row('REQ-OPT', 'PASS', 'observed', 'cc2b111bdf'),
  row('REQ-DEF', 'AWAITING_EXTERNAL_REVIEW', 'R2 scope per contract §x', 'cc2b111bdf'),
];

test('a genuine all-PASS ledger with a COMPLETE verdict validates', () => {
  const ledger = ['verdict: COMPLETE', PIN, ...goodRows()].join('\n');
  assert.deepEqual(validateLedger(contract, ledger), []);
});

test('missing requirement inventory prevents COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', 'evidence', 'cc2b111bdf')].join('\n');
  const errors = validateLedger(contract, ledger);
  assert.ok(errors.some((e) => e.includes('missing ledger record for contract requirement REQ-2')));
});

test('duplicate requirement IDs are rejected', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', 'e1', 'cc2b111bdf'), row('REQ-1', 'PASS', 'e2', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('duplicate requirement ID')));
});

test('duplicate requirement IDs in the CONTRACT itself are rejected', () => {
  const dup = { ...contract, requirements: [...contract.requirements, { id: 'REQ-1', mandatory: true }] };
  const ledger = ['verdict: INCOMPLETE', 'contract inventory: test-contract v1 — 5 requirements', ...goodRows()].join('\n');
  assert.ok(validateLedger(dup, ledger).some((e) => e.includes('duplicate requirement ID in contract: REQ-1')));
});

test('FAILED mandatory requirement prevents COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'FAIL', 'test X failed', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('REQ-1: mandatory requirement is FAIL')));
});

test('NOT_RUN mandatory requirement prevents COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-2', 'NOT_RUN', '', ''), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('REQ-2: mandatory requirement is NOT_RUN')));
});

test('BLOCKED without a named blocker is rejected', () => {
  const ledger = ['verdict: INCOMPLETE', PIN, row('REQ-1', 'BLOCKED', 'nothing recorded', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('BLOCKED must name its exact blocker')));
});

test('PASS without evidence or without a valid revision is rejected', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', '', ''), row('REQ-2', 'PASS', 'evidence', 'short'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  const errors = validateLedger(contract, ledger);
  assert.ok(errors.some((e) => e.includes('REQ-1: PASS without recorded evidence')));
  assert.ok(errors.some((e) => e.includes('REQ-2: PASS without a valid source revision')));
});

test('placeholder evidence cannot support PASS', () => {
  for (const ph of ['TBD', 'N/A', 'pending', '—', '-', '<evidence>', 'see above']) {
    const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', ph, 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
    assert.ok(validateLedger(contract, ledger).some((e) => e.includes('REQ-1: PASS without recorded evidence')), `placeholder "${ph}" must not support PASS`);
  }
});

test('invalid revision identifiers cannot support PASS', () => {
  for (const rev of ['WORKING', 'latest', 'HEAD', 'cc2b11z', '12345', 'uncommitted']) {
    const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', 'evidence', rev), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
    assert.ok(validateLedger(contract, ledger).some((e) => e.includes('REQ-1: PASS without a valid source revision')), `revision "${rev}" must not support PASS`);
  }
});

test('a ledger without an explicit verdict line is rejected', () => {
  const ledger = [PIN, ...goodRows()].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('no explicit verdict line found')));
});

test('an unsupported verdict string is rejected', () => {
  const ledger = ['verdict: DONE', PIN, ...goodRows()].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('unsupported verdict "DONE"')));
});

test('a weakened contract inventory breaks the pinned declaration', () => {
  const ledger = ['verdict: COMPLETE', 'contract inventory: test-contract v1 — 3 requirements', ...goodRows()].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('ledger pins 3 requirements but the contract carries 4')));
  const weakened = { ...contract, requirements: contract.requirements.filter((r) => r.id !== 'REQ-2') };
  const ledger2 = ['verdict: COMPLETE', 'contract inventory: test-contract v1 — 4 requirements', row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf'), row('REQ-DEF', 'AWAITING_EXTERNAL_REVIEW', 'R2 scope per contract §x', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(weakened, ledger2).some((e) => e.includes('ledger pins 4 requirements but the contract carries 3')));
});

test('a ledger without an inventory pin is rejected', () => {
  const ledger = ['verdict: COMPLETE', ...goodRows()].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('no "contract inventory:')));
});

test('a contract version mismatch breaks the pinned declaration', () => {
  const ledger = ['verdict: COMPLETE', 'contract inventory: test-contract v2 — 4 requirements', ...goodRows()].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('ledger pins contract version v2 but the validated contract is v1')));
});

test('unsupported status strings are rejected', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'DONE', 'e', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('unsupported status "DONE"')));
});

test('invented requirement IDs are rejected', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-X9', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('unknown requirement "REQ-X9"')));
});

test('false COMPLETE verdict is caught even when statuses look finished but are not PASS', () => {
  const ledger = ['verdict: COMPLETE', PIN, row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-2', 'AWAITING_EXTERNAL_REVIEW', 'visual review pending', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.startsWith('verdict COMPLETE is inconsistent')));
});

test('authorized-deferral requirements do not block COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', PIN, ...goodRows()].join('\n');
  assert.deepEqual(validateLedger(contract, ledger), []);
});

test('empty ledger is rejected', () => {
  assert.ok(validateLedger(contract, 'no rows here').some((e) => e.includes('no ledger records found')));
});
