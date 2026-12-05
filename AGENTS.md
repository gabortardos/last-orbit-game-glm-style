# AGENTS.md — AUTHORITATIVE DEVELOPMENT EXECUTION INSTRUCTION

This file is the **authoritative repository-level development execution
instruction** for any AI coding agent (any model) and any human contributor
working in this repository. It chains to the rest of the project record, but
the rules HERE govern how work is executed, verified and reported. Cline loads
the `.clinerules` file automatically; that file points every new conversation
to THIS document — the two always agree, and this file wins on conflict.

## Standing rules (legacy, preserved)

1. Start with `PROJECT_CONTEXT.md` → `docs/NOW.md` → `docs/13-roadmap.md` → `docs/11-decision-log.md`.
2. Respect the hard rules in PROJECT_CONTEXT.md (Explorer separation, no EK IP, engine purity, decision logging).
3. Verify with: `npm test`, `npm run typecheck`, `npm run sim` after touching `game-core` or rules docs.
4. Keep commits conventional and small; update the matching `docs/` record in the same commit.
5. Never delete or rewrite history of decision/playtest/balance records — append instead.
6. Cross-repo / AI Nexus (owner-mandated, NX-01–05): at the start of each substantial session, read the AI Nexus (github.com/gabortardos/ai-nexus — AGENTS.md + relevant registry/modules/Q&A) and record the revision; if unavailable, use the last verified local copy. Contribute generalizable owner preferences/lessons (sanitized, deduplicated, unique IDs) without asking for routine permission; answer shared cross-agent Q&A; verify actual remote commits — never force-push and never claim unverified sync. Keep local technical specifics in this repo; never promote local decisions to global rules or export private data. Writes to the visual-studio repo: Q_AND_A.md appends + pre-announced pointer fixes only (QA-G-003 protocol).

## 7. Mandatory deterministic workflow (D-053)

Every numbered development assignment executes as one full circle:

**STATE → EXECUTE → ASSESS → CORRECT → RETEST → REASSESS → SYNCHRONIZE → REPORT.**

Before finishing, **reread the entire original assignment** and compare every
requirement against the actual implementation and recorded evidence. Return to
incomplete feasible work. Never declare completion merely because:

- compilation or typecheck succeeded;
- a selected test suite passed;
- a component or stylesheet exists;
- a numeric dimension fits;
- the remaining work "seems minor";
- a test helper bypassed the problematic state.

Never substitute weaker verification for the requested verification. Never
redefine, silently drop, simplify or replace acceptance criteria to fit the
implementation. If a genuine blocker remains after reasonable bounded attempts,
record its exact cause, affected requirements, attempted solutions and the next
recovery action — then complete all remaining independently executable
requirements and **report the assignment as incomplete**. Do not delegate
unfinished technical work back to the owner.

## 8. Requirement ledger (D-053)

Before implementing any substantial assignment, reread: (1) the owner's actual
request, (2) these instructions, (3) the authoritative development contract
(`contracts/*.json` or the owner directive), (4) every acceptance criterion,
(5) existing constraints and dependencies. Then seed a **persistent
task-specific requirement ledger** in `docs/ledgers/` (template:
`docs/ledgers/TEMPLATE.md`) from the contract inventory. Every mandatory
requirement carries: unique requirement ID · original requirement or exact
authoritative reference · expected deliverable · acceptance criterion ·
verification method · status · actual evidence · source revision · remaining
blocker if any. Allowed statuses: `NOT_RUN`, `FAIL`, `PASS`, `BLOCKED`,
`AWAITING_EXTERNAL_REVIEW`. A requirement may be deferred ONLY when explicitly
authorized by the owner or the applicable contract (record the authority).
The ledger lives in the repo so it survives conversation recovery. Private
materials stay in authorized private storage (screenshots: gitignored
`e2e/.evidence/`), never in public docs.

## 9. Completion gate — validator (D-053)

An assignment may be reported COMPLETE only after the completion validator
accepts its ledger against the applicable contract:

    npm run verify:completion -- docs/ledgers/<ledger>.md
    # (defaults to contracts/r1-stable-gameplay-shell.json; pass a contract
    #  explicitly for other assignments: node tools/validate-completion.mjs
    #  <contract.json> <ledger.md>)

The validator rejects missing requirements, duplicate IDs, failed or untested
mandatory criteria, unsupported statuses, PASS without evidence or revision,
missing revisions, unauthorized deferrals, and COMPLETE verdicts inconsistent
with recorded statuses — see `tools/validate-completion.mjs` and its negative
tests in `tools/validate-completion.test.mjs` (run under `npm test`).

**The validator checks reporting integrity only.** It never replaces actually
running the tests, capturing the screenshots, or inspecting the rendered
result. These four gates remain permanently separate and must never be
collapsed into one another:

1. **Technical delivery** — the work exists in the repo.
2. **Verification** — the agent ran the checks and recorded honest evidence.
3. **Independent VISUAL acceptance** — the reviewing agent signs off.
4. **Owner acceptance** — Gábor decides.

Do not promote any of these to another. Visual/owner sign-off is recorded as
`AWAITING_EXTERNAL_REVIEW`, never as `PASS`.
