# Requirement ledger — <assignment title> (<date>)

Contract: `contracts/<contract>.json` · Binding source: <owner directive / mailbox IDs>
Implementation revision: <git hash> · Ledger revision history: append-only

verdict: INCOMPLETE

| ID | STATUS | Evidence (command/exit/output/screenshot) | Revision | Notes / blocker |
|----|--------|--------------------------------------------|----------|-----------------|
| <ID> | NOT_RUN | | | |

Rules:
- One row per contract requirement, in contract order. Never remove rows.
- Statuses: NOT_RUN · FAIL · PASS · BLOCKED · AWAITING_EXTERNAL_REVIEW.
- PASS requires concrete evidence (command + exit code, test counts, geometry
  numbers, screenshot path) AND the revision it was produced at.
- AWAITING_EXTERNAL_REVIEW is for review-gated items only (VISUAL/owner) or
  contract-authorized deferrals — never a synonym for PASS.
- A requirement may be deferred only with an explicit authority reference.
- Final step: `npm run verify:completion -- docs/ledgers/<this-file>.md` must
  exit 0 before the assignment is reported complete, and completion still
  requires the separate VISUAL/owner acceptance gates.
