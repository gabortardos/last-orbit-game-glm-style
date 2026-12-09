# WP2 recovery: provisional requirement ledger (2026-12-08)

Binding source: recovered WP2 preflight (QA-V-089, QA-V-103; R1-SA-06..09 references). Original full contract remains unavailable. Fixed seed 508 (21 commands, 12 kinds) and seed 9 routes recovered. This ledger is a bounded recovery checklist, not a replacement for the authoritative contract.
Baseline: 79980df4f8f68725cd7a681e90eb0bfaafe56c22. Nexus AGENTS.md read at 7aa05c46757f1b4d0de838722ee1051d5020fbf8.
verdict: INCOMPLETE

| ID | STATUS | Evidence (command/exit/output/screenshot) | Revision | Notes / blocker |
|----|--------|--------------------------------------------|----------|-----------------|
| WP2-RC-01 | NOT_RUN | Corrected initial exclusive pane to adjacent lane after recovered preflight; browser geometry pending. | | Replace stacked command-phase faction choices with a dedicated workspace; preserve hand and inspection geometry. |
| WP2-RC-02 | NOT_RUN | Candidate SSR assertions authored; execution pending. | | Mars unique legal discard choices; no Rupture or Containment; same RUST_RUN command. |
| WP2-RC-03 | NOT_RUN | Candidate SSR assertions authored; execution pending. | | Earth component and living-target selection; same KIT_BASH command; cancel without spending. |
| WP2-RC-04 | NOT_RUN | Candidate SSR assertions authored; execution pending. | | Neptune private DEEP_SIGHT; preserve reaction/draw powers and public spent flags. |
| WP2-RC-05 | NOT_RUN | Focus and reset implementation authored; browser evidence pending. | | Keyboard, focus, back, phase/seat reset, short and wide viewport real-browser verification. |
| WP2-RC-06 | NOT_RUN | | | Typecheck, unit, build, real browser regression and deterministic replay/engine invariants. |
| WP2-RC-07 | BLOCKED | Original WP2 contract not present in baseline tree; reproduction recovered separately. | 79980df4f8f68725cd7a681e90eb0bfaafe56c22 | Full acceptance cannot be claimed. |
| WP2-RC-08 | AWAITING_EXTERNAL_REVIEW | | | Separate GLM visual and owner acceptance after verification. |

Private screenshots remain outside the public repository. No production merge or deployment authorized by this recovery checklist.

Initial exclusive-pane revision 75d56194 passed CI (185 Vitest, 20 validator, 58 assets, typecheck, build; run 48178681651), but was superseded because the hand must remain available alongside the choices. Do not treat that run as verification of the corrected candidate.

2026-12-09: revision 5e18074339c4eedaa1e8e0f6131c717dd52189e5 CI 48180482843: typecheck, unit suite, build PASS; browser 15/16 PASS (12 WP1, Earth, Neptune, Mars zero/one). Mars seed 508 engine trace verified, browser stopped at GIVE before long picker: test clicked first button (HelpTip) instead of accessible Select one button, leaving confirmation disabled. Corrected test locator, added selection/enable assertions and bounded action timeout. No production changes or assertion removal. Long-picker geometry still NOT_RUN; full acceptance remains INCOMPLETE.

2026-12-09: revision c7a64f70e2a45dcd0a3b4640fb1cfbf8834d8ae2, CI 48382287155: verify PASS; browser 15/16 PASS. Corrected seed-508 route reached all 12 Mars options, with hit-test passes at 1536x830, 1440x900, 1280x720, 880x620, 844x390, 640x360 and 390x844. Remaining 320x568 failed first hand tile center hit before option checks. Candidate narrowly scoped natural document reflow at <=360px when the power lane is open; this is a source-based diagnosis, not a confirmed exact clipping ancestor. Added geometry diagnostics on failure, preserved assertions. No engine changes; final dispatch/close/visual and original contract gates remain open.

2026-12-09 verified checkpoint 2c26ab4d7686b1619c77a6c790b1e084a865d293: GitHub Actions run 48383954860, verify and wp2-browser jobs SUCCESS. Typecheck/build, 185/185 Vitest, 20/20 validator, 58/58 asset integrity, and 16/16 focused real-browser tests (1.2m) passed. Seed 508 21-command deterministic replay and all 12 option hit tests plus first hand tile at all eight viewport sizes, close/focus/hand restoration, legal final salvage, Mars zero/one, Earth cancellation/dispatch and Neptune authorized reveal/seat change passed. WP1 12/12 passed on corrected revision. Narrow reflow fixed observed hit-test failure without weakening assertion. Engine/server/approved assets unchanged. This establishes focused technical verification, not full WP2/R1 acceptance. Remaining: actual private screenshots; comprehensive all-faction/Classic visual and phase coverage, every hand tile/inspection/help reachability, online WP2/actual deadlines and zoom, original contract inventory, independent visual and owner acceptance. Local opt-in WP2_CAPTURE=1 adds screenshots without changing test assertions or production code; do not commit or publish captures. No merge authorization.
