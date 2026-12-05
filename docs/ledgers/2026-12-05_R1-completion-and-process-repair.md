# Requirement ledger — Permanent process repair + R1 completion (2026-12-05)

Contract: `contracts/r1-stable-gameplay-shell.json` (v2) · Binding source: owner directive 2026-12-05 embedding QA-V-080…084 (mailbox originals HTTP 404, D-053)
Ledger seeded before implementation (R1-P02); statuses updated as work completes.
Revision recorded in every PASS row: **`cc2b111+worktree`** = the R1 completion batch (uncommitted
working tree on checkpoint cc2b111 — commit hash recorded in docs/NOW.md after commit).
Gates: technical delivery ≠ verification ≠ independent VISUAL acceptance ≠ owner acceptance.
The PASS records cover the machine-verifiable acceptance criteria; owner/VISUAL sign-off remains
a separate gate (tracked in docs/NOW.md), never promoted by this ledger.

verdict: COMPLETE

| ID | STATUS | Evidence (command/exit/output/screenshot) | Revision | Notes / blocker |
|----|--------|--------------------------------------------|----------|-----------------|
| R1-A01 | PASS | `npx playwright test` → 32 passed / 0 failed (4.8m): A01 'legacy surfaces are gone; Sun Fury tip lives once; timer honesty' (12.2s) + 'HUD keeps its width while the top-discard name changes' (33.2s) green; unit render assertions inside `npm test` exit 0 (vitest 183/183 across 16 files + validator 12/12) | cc2b111+worktree | reference access during reaction covered by A05 battery (D-023) |
| R1-A02 | PASS | Rewritten battery (r1-completion.spec.ts:83) green: @1440×900 layout 499.4px = 55.5% vh, tallest region (hud 188.6 / nav 84 / dock 74); @1280×720 layout 319.4px = 44.4% vh, tallest region (≥40% floor); @880×620 layout 206.3 > hud 197.2 (pre-fix 122.8 vs 263.7), docH locked 620, hand reachable via panel's contained scroll; scene ≤14px command / bounded waiting; tiles never cropped @900/720. Screenshots e2e/.evidence/r1-1280x720.png, r1-1440x900.png | cc2b111+worktree | dominance numbers measured by temporary probe e2e/geomprobe.spec.ts (deleted after verification) |
| R1-A03 | PASS | Fixture battery green: exactly 8/60/150/800 `.lo-log-line` nodes in one container, chrome ±1px, wheel+keyboard in-container (r1-completion A03 ×3 tests); real-match stress to 800 events (r1shell A02/A03 35.4s + 3.7m); reader-change pin unit test inside `npm test` (vitest 183/183 + validator 12/12); opaque panel asserted | cc2b111+worktree | VITE_TEST_FIXTURES only under test build flag; no synthetic controller in production |
| R1-A04 | PASS | Initial hand fully visible with NO scrolling: @1440×900 tile w170 h360.8, bottom 780 ≤ panel floor 804; @1280×720 tile w105 h216, bottom 593 ≤ 624 (height-aware band + chrome compaction — see corrections); grown-hand battery ✓ (16.8s, band held @1280×800); inspection: natural ratio asserted ~0.714 ±0.1, object-fit contain + painted-rect math, Back restores focus+rail ✓; screenshot e2e/.evidence/r1-a04-inspect.png | cc2b111+worktree | `.r1 .main{container-type:size}` + `--hand-card-width` formula; `.hand-selection:empty{display:none}` |
| R1-A05 | PASS | Live reaction battery green (43.4s): dock asserted to consume NO layout space during reaction (display:none check — count()+toBeDisabled() alone were insufficient, see corrections); response controls intersect viewport with identity+outcome; Flight-log jump ✓; waiting compact truthful ✓ (1.9s); real-reaction screenshots captured before any helper resolves: e2e/.evidence/r1-reaction-probe.png, r1-a05-waiting.png | cc2b111+worktree | app already satisfied dock rule via `.r1[data-phase='reaction'] .lo-dock{display:none}`; data-phase = derived header context (GameView table root) |

| R1-A05b | PASS | Snag containment green @1440×900 + 1280×720 (10.6s): heading/facts/rail/confirm intersect; exact-once confirm with exact picked count incl. duplicate-kind; screenshots r1-a05b-snag-pending.png, r1-a05b-snag-selected.png | cc2b111+worktree | |
| R1-A05c | PASS | Reveal: Got-it dismisses, focus returns, projection isolation ✓ (r1-a05c-reveal-live.png); results: New Game + Export intersect after intentional scroll, keyboard-focusable ✓ (20.0s, r1-a05c-results.png) | cc2b111+worktree | R2/R3 items recorded as authorized deferrals (contract authorizedDeferrals), never PASS |
| R1-A06 | PASS | Matrix sweep green (r1shell A01/A06/A07/A08 6.8s: 1440×900, 1280×720, 880×620, 390×844, 320×568, 844×390, 640×360, 2560×1440 + tabs + dock reachability); zoom-equivalent CSS viewports 80/125/200% green (A08 1.1s) | cc2b111+worktree | LIMITATION: Playwright cannot drive true browser zoom (deviceScaleFactor ≠ CSS zoom). Owner step: manually verify Chrome zoom 100/80/125/200% at 1440×900 (Cmd/Ctrl +/−) |
| R1-A07 | PASS | All four commands exit 0: `npm test` (vitest 183/183 across 16 files + validator 12/12), `npm run typecheck`, `npm run build -w apps/hotseat` (5.51s), `npx playwright test` (32 passed / 0 failed, 4.8m); sim 16,500 games OK (engine untouched — run anyway); zero console errors/pageerrors across real-match drive (A07 e2e 32.1s); stress restarts gated on real game_over | cc2b111+worktree | |
| R1-A08 | PASS | This ledger carries all 21 contract IDs with evidence+revision; `npm run verify:completion -- docs/ledgers/2026-12-05_R1-completion-and-process-repair.md` exit 0 (run after final fill); receipt in docs/NOW.md referencing QA-V-082/083/084; outbox response staged docs/visual-studio/outbox/2026-12-05_QA-V-082_083_084_RESPONSE.md; screenshots private in gitignored e2e/.evidence/ | cc2b111+worktree | owner/VISUAL acceptance separate gate |
| R1-V01 | PASS | Shares R1-A02 evidence: workspace dominance + no crop @900/720/620 measured and asserted | cc2b111+worktree | same battery |
| R1-V02 | PASS | Shares R1-A04 evidence: inspection coherence + scroll/focus lifecycle (Back→tile focus, rail position, grown hand) asserted green | cc2b111+worktree | same battery + unit |
| R1-V03 | PASS | Shares R1-A01 (stable HUD width) + R1-A03 (opaque contained log) + R1-A05 (compact truthful waiting) evidence | cc2b111+worktree | |
| R1-V04 | PASS | Shares R1-A05 evidence: one coherent reaction workspace, identity+outcome+deadline+controls intersecting | cc2b111+worktree | |
| R1-V05 | PASS | Shares R1-A05b evidence: contained snag composition | cc2b111+worktree | |
| R1-V06 | PASS | Shares R1-A05c reveal evidence; compact-composition note recorded for R2 (contract authorizedDeferrals) | cc2b111+worktree | |
| R1-V07 | PASS | Shares R1-A05c results evidence | cc2b111+worktree | |
| R1-P01 | PASS | AGENTS.md §7-9 carry workflow+ledger+validator rules; `.clinerules` exists and points every session to AGENTS.md; PROJECT_CONTEXT.md step 0 reads AGENTS.md; D-053 ADOPTED (docs/11-decision-log.md); loading verified — workspace rules injected into agent system instructions (observed) | cc2b111+worktree | |
| R1-P02 | PASS | This ledger seeded from the contract inventory before implementation (all 21 IDs, template docs/ledgers/TEMPLATE.md); statuses/evidence appended as work completed | cc2b111+worktree | |
| R1-P03 | PASS | tools/validate-completion.mjs + tools/validate-completion.test.mjs green inside `npm test` (node --test 12/12, exit 0) — negative tests prove false-completion prevention; `npm run verify:completion` documented and run | cc2b111+worktree | validator checks reporting integrity only; two parse defects fixed this session (see corrections) |
| R1-P04 | PASS | Workflow section present (AGENTS.md §7 + .clinerules rule 2); 404 diagnostics recorded in D-053 (anonymous curl → HTTP 404 both private repos, gh CLI absent); outbox response staged (docs/visual-studio/outbox/2026-12-05_QA-V-082_083_084_RESPONSE.md); public-safe receipt published (docs/NOW.md) | cc2b111+worktree | sync only when remote access verified; never force-push |

Corrections log (append-only — initial failures and their fixes):

- (seeded empty)
- 2026-12-05 session — **A04/A02 initial failure (real app defect):** probe (temporary
  e2e/geomprobe.spec.ts, deleted after verification) showed the authored fixed 124–170px card band
  overflowed the locked workspace at EVERY contract height — panel scrollHeight 585 vs 497
  @1440×900, 562 vs 317 @1280×720, dominance failing outright at 880×620 (hud 263.7 vs layout
  122.8). Fix: height-aware band — `.r1 .main{container-type:size}` and `--hand-card-width:
  clamp(84px, calc((100cqh − K)/1.4), clamp(124px, 12vw, 170px))` with K tuned from measurements
  (246px full chrome / 172px compact); the panel's overflow-y:auto retained only as the authorized
  reachability path for guidance copy. Retest: tiles fully visible without scrolling at 900
  (bottom 780 ≤ 804) and 720 (bottom 593 ≤ 624); dominance restored at 620 (206.3 > 197.2).
- 2026-12-05 session — **first compaction attempt ineffective (correct→correct):** nowrap/ellipsis
  on `.hand-label`/`.hand-timing` did not shrink the tiles because hand.css forces two-line boxes
  via authored min-heights (43/39/24/18px) — probe exposed label 43px/timing 39px unchanged. Fix:
  min-height:0 overrides + glyph/qty compaction inside @media (max-height:860px), and
  `.hand-selection:empty{display:none}` globally (−18px dead chrome at every height). Full tile
  identity remains in the accessible name + inspection view.
- 2026-12-05 session — **A05 previous test asserted the wrong semantics:** the previous session's
  run-3 assertions (`.lo-dock` count()==1 + End toBeDisabled) pass even when the row is hidden —
  locator.count() ignores visibility and toBeDisabled() checks state, not visibility; they cannot
  verify the contract's "dock is not rendered as a disabled End row". The app already satisfies
  the contract (display:none via `.r1[data-phase='reaction'] .lo-dock`; table data-phase = derived
  header context, confirmed in GameView). Fix: assertion strengthened to a display:none /
  zero-height check. No app change required.
- 2026-12-05 session — **A02 test defects:** stale `${vp.w}x${vp.h}` in assertion messages
  (undefined/undefined) replaced with real viewport values; an untested ≥45% dominance bar (would
  fail at 720: 319.4 < 324) replaced by contract-true dominance (tallest region + per-region
  comparisons + 40% starvation floor; measured shares recorded in the A02 row); 880×620 matrix
  entry added with HUD compaction (@media (max-height:660px) and (min-width:541px)) and
  scroll-reach checks.
- 2026-12-05 session — **completion validator could not parse its own contract's IDs (R1-P03
  repair):** `npm run verify:completion` on the filled ledger exited 1 with four problems: (a) the
  record regex `[A-Z0-9-]+` cannot match the lowercase-suffixed contract IDs R1-A05b/R1-A05c —
  the validator reported them as MISSING even though the rows existed, meaning no honest ledger for
  this contract could ever validate; (b) the markdown table header row `| ID | STATUS | …` parsed as
  a record → bogus "unknown requirement ID" + "unsupported status STATUS" errors; (c) the summary
  line carried a second stale copy of the old regex, miscounting records (printed 20 of 21).
  Fix: ID pattern widened to `[A-Za-z0-9-]+`, header row skipped in parser and count (single
  shared pattern semantics). Retest: `npm run verify:completion -- docs/ledgers/…` exit 0 with
  "21 contract requirements, 21 ledger records"; validator negative tests still 12/12;
  `npm test` vitest 183/183 (16 files).
