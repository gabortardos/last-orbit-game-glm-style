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

test('a genuine all-PASS ledger with a COMPLETE verdict validates', () => {
  const ledger = [
    'verdict: COMPLETE',
    row('REQ-1', 'PASS', 'npm test exit 0, e2e/r1shell.png', 'cc2b111bdf'),
    row('REQ-2', 'PASS', 'screenshot evidence/e.png', 'cc2b111bdf'),
    row('REQ-OPT', 'PASS', 'observed', 'cc2b111bdf'),
    row('REQ-DEF', 'AWAITING_EXTERNAL_REVIEW', 'R2 scope per contract §x', 'cc2b111bdf'),
  ].join('\n');
  assert.deepEqual(validateLedger(contract, ledger), []);
});

test('missing requirement inventory prevents COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'PASS', 'evidence', 'cc2b111bdf')].join('\n');
  const errors = validateLedger(contract, ledger);
  assert.ok(errors.some((e) => e.includes('missing ledger record for contract requirement REQ-2')));
});

test('duplicate requirement IDs are rejected', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'PASS', 'e1', 'cc2b111bdf'), row('REQ-1', 'PASS', 'e2', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('duplicate requirement ID')));
});

test('FAILED mandatory requirement prevents COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'FAIL', 'test X failed', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('REQ-1: mandatory requirement is FAIL')));
});

test('NOT_RUN mandatory requirement prevents COMPLETE', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-2', 'NOT_RUN', '', ''), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('REQ-2: mandatory requirement is NOT_RUN')));
});

test('BLOCKED without a named blocker is rejected', () => {
  const ledger = ['verdict: INCOMPLETE', row('REQ-1', 'BLOCKED', 'nothing recorded', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('BLOCKED must name its exact blocker')));
});

test('PASS without evidence or without revision is rejected', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'PASS', '', ''), row('REQ-2', 'PASS', 'evidence', 'short'), row('REQ-OPT', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  const errors = validateLedger(contract, ledger);
  assert.ok(errors.some((e) => e.includes('REQ-1: PASS without recorded evidence')));
  assert.ok(errors.some((e) => e.includes('REQ-2: PASS without a source revision')));
});

test('unsupported status strings are rejected', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'DONE', 'e', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('unsupported status "DONE"')));
});

test('invented requirement IDs are rejected', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-2', 'PASS', 'e', 'cc2b111bdf'), row('REQ-X9', 'PASS', 'e', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.includes('unknown requirement "REQ-X9"')));
});

test('false COMPLETE verdict is caught even when statuses look finished but are not PASS', () => {
  const ledger = ['verdict: COMPLETE', row('REQ-1', 'PASS', 'e', 'cc2b111bdf'), row('REQ-2', 'AWAITING_EXTERNAL_REVIEW', 'visual review pending', 'cc2b111bdf')].join('\n');
  assert.ok(validateLedger(contract, ledger).some((e) => e.startsWith('verdict COMPLETE is inconsistent')));
});

test('authorized-deferral requirements do not block COMPLETE', () => {
  const ledger = [
    'verdict: COMPLETE',
    row('REQ-1', 'PASS', 'evidence', 'cc2b111bdf'),
    row('REQ-2', 'PASS', 'evidence', 'cc2b111bdf'),
    row('REQ-OPT', 'PASS', 'evidence', 'cc2b111bdf'),
    row('REQ-DEF', 'AWAITING_EXTERNAL_REVIEW', 'R2 scope per contract §x', 'cc2b111bdf'),
  ].join('\n');
  assert.deepEqual(validateLedger(contract, ledger), []);
});

test('empty ledger is rejected', () => {
  assert.ok(validateLedger(contract, 'no rows here').some((e) => e.includes('no ledger records found')));
});
