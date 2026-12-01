# V1 Master036 integration — GAME port plan and Stage 1 assessment (2026-11-29)

Owner directive: execute the complete V1 visual runtime integration of VISUAL's Final Corrected Master 036 (QA-V-078; visual checkpoint ec33a97). Per D-050 this run = Stage 1 of the staged port, executed to 100% of its own gates, with Stages 2+ registered. Companion records: `docs/11-decision-log.md` **D-051**, `docs/visual-studio/import-log.md` **#6**, `docs/NOW.md` session 26, VISUAL mailbox **QA-G-025**.

## 1. Deterministic receipt (all exact)

| Gate | Result |
|---|---|
| Visual repo checkpoint | ec33a973f403d6a348e194eb69b2d534c9442aa6 = origin/main at read time ✓ |
| Contract | `contracts/final-corrected-master-v1.json` (manifest 0.63-v1-final-corrected-36) ✓ |
| ZIP retrieval | owner's Drive sync (`…/AI/Last Orbit/UI/Card Collection V6 - complete set for joint approval/`) — the `gdown` network fetch is refused (private file); sync copy used ✓ |
| Package hash | SHA-256 `dbcce193…3b0bf7`, 69,523,589 bytes — byte-exact match ✓ |
| Member integrity | 763/763 hashes via package `files.json`, 0 mismatches ✓ |
| Materialization | `materialize.py production` → 315/315 files ✓ |
| GAME base | wiring committed on the contract's gameHead pin 9363308 before the port: `15921b1` (UI+tests), `8b38884` (assets+import-log #5), `0f3b707` (docs incl. D-050) ✓ |

## 2. Stage 1 — actual port (all gates green)

1. **Production CSS completion:** 15 families (hand, inspection, scene, motion, reveal, reaction, rupture, scan, discard, overlays *036-corrected*, help, results, lobby *036-corrected*, reference, consistency) copied verbatim to `apps/hotseat/src/ui/visual/` + `v1-master.css` importing them in the registered order. Audited: zero global selectors. Fixture28 help-contrast CSS **not** imported. (Corrected overlays/lobby CSS activate with their adapters — Stage 2.)
2. **Task-28 brand placement:** `Setup.tsx` hero = Brand013 metallic wordmark PNG (import-log #6, hash-pinned, 2172×724) on the unchanged Menu12 plate; `.hero-title img` sizing rules already matched the menu contract; Brand11 = conditional small-size fallback (header/favicon retained); no corona duplication; three optional 013 originals not imported.
3. **QA-V-068 fixed:** shared `visibleLogFor`/`projectLogEntry` (game-core `engine.ts`) used by `apps/server/src/views.ts` AND hotseat `LogFeed` — GIVE card identity ships only to the two participants; draw masking preserved; discard-pile cards deliberately public.
4. **QA-V-070 fixed:** `metrics.ts` `winnerHandCount` prefers authorized public `handSizes` on sealed views; hotseat fallback to the real hand.
5. **QA-V-072 fixed:** blank-join guards at `OnlineApp.connect` (UI boundary) and `OnlineConn.connect` (protocol boundary, before any room resolution); joiners joinById-only / hosts joinOrCreate-only verified in code.
6. **QA-V-073 verified + adopted:** three display-copy corrections (Codex Mercury counterplay, Codex Mars power, `factions.ts`/`GameView.tsx` Mars blurbs) after engine verification; original CARD_INFO and rules untouched.

**Assessment evidence:** 123/123 tests (117 base + 6 new: real-flow GIVE projection, synthetic projection matrix incl. spectators/hidden/public-pile, sealed-view + hotseat handSize shapes, blank-join boundary ×2), typecheck ×3, build green.

## 3. Stages 2+ — planned port (registered, per INTEGRATION.md safe-port order)

| Stage | Family | Replaces in GAME | Notes |
|---|---|---|---|
| 2 | Hand 18 + Inspection 19 + card-info | the acknowledged hand/stand-in + big-viewer detail console | LOHand/LOInspection contracts; stable React keys, ResizeObserver cleanup |
| 3 | Overlays 27 (+ reaction 23, rupture 24, scan 25, discard 26 pairs) | current reaction/choice modals in `Overlays.tsx` | pending Map / rejected token / event locks; D-023 reference preserved |
| 4 | Help 28 | native `title` migration (44 sites per QA-V-074 inventory) + contextual triggers | never inside action elements; sanitized authorized text only |
| 5 | Results 30 (supersedes Victory 29) | ending ceremony presentation | authoritative minimal summary; sealed-view handSizes (Stage-1 fix feeds this) |
| 6 | Lobby 31 | OnlineApp form/roster/settings presentation | host/join explicit; requestKey locks; D-043 seed rule preserved |
| 7 | Reference 32 + canon | Codex/Briefing presentation layer | canon32 replaces canon15/16; no double-mount |
| 8 | Motion 21 / Reveal 22 / Scene 20 wiring | capability-gated background motion + fail-closed reveal | reduced-motion priority |
| 9 | QA-V-074 semantic sweep | 352 literal pictogram occurrences / 5 dynamic emoji sites / 44 titles | typed contextual map only — no blanket replacement |

Each stage: port → tests + typecheck ×3 + build → desktop/mobile screenshot comparison → commit → next.

## 4. Unresolved / open

- Stages 2–9 above (the runtime component-family ports) — **planned, not yet actual**; the corrected overlays/lobby CSS is present but inert until Stage 2/6 activate their classes.
- `LO_GLYPHS` parity check vs GAME's own 62-glyph registry (QA-V-074 pin `707fb7a5`) — Stage 2/9 input, not yet run this session.
- Owner local check of the new hero wordmark (Stage 1's only visible change).
- The master's own standing gates remain: actual A01–A24, owner/rights/release certification — unaffected by this port.

## 5. Exact checkpoints (this session)

- GAME before port: `93633080961c80690af11341f7c1652064caed04` (origin/main) → base wiring commits `15921b1`, `8b38884`, `0f3b707` → Stage-1 integration commits (this push).
- VISUAL read at `ec33a973f403d6a348e194eb69b2d534c9442aa6`; mailbox reply QA-G-025 pushed as a new append-only commit on top.

## 6. Stage 2 — actual port (append; owner authorization for stages 2–9 recorded 2026-11-29)

**Scope:** Hand 18 + Inspection 19 + card-info presentation (INTEGRATION.md step 5, per the registered table above). Authorization: owner instruction to run Stages 2–9 consecutively — a scoped exception to D-050's one-step-per-run rule; D-050 itself stays in force for future sessions.

**Implemented:**
- `apps/hotseat/src/ui/handModel.ts` — pure view-model builders: `groupHand` (master `groups()` ordering), `timingOf` (byte-matches the master card-info `timing` contract; engine CARD_INFO stays authoritative — one accepted display delta: storm.category engine `catastrophe` wins over master `action`, no surface affected since storms never sit in hands), `commandActions`/`commandPicker` (the approved play set: pair / scrap / salvage / targeted / direct / unplayable, in the master's action-descriptor shape).
- `apps/hotseat/src/ui/Hand.tsx` — Hand 18 adapter over the verbatim `visual/hand.css` family: `section.lo-hand` with `.hand-tools` (count + browse controls + live range readout), `.hand-rail` (role=region, stable keys), one `.hand-tile` per distinct kind (qty badge, face img, glyph, name, timing, selection), `.hand-empty`, `.hand-foot`. Browse/scroll/roving-focus ported 1:1 with ResizeObserver cleanup; SSR renders the static contract.
- `apps/hotseat/src/ui/Inspection.tsx` — Inspection 19 adapter over `visual/inspection.css`: `.inspect-top` (kicker + back), `.inspect-grid` (frame + copy: heading, meta, rules, command options, optional picker, engine-feedback status slot), unauthorized/empty model clears the mount (`:empty` contract).
- `apps/hotseat/src/ui/GameView.tsx` — the QA-G-013 hand stand-in and big-viewer detail console are replaced by the two adapters; every control dispatches the identical engine commands as before (`PLAY` / `END_TURN_DRAW`, same pairing/salvage/target flows, D-031/D-033 flare rows untouched). No stylesheet-only integration: the interfaces, interactions and states are wired.

**Evidence:** typecheck ×3 green; suite 134/134 (was 123 after Stage 1) including new `hand-inspection.test.tsx`: timing parity, `groupHand` grouping, Hand 18 DOM contract (SSR), Inspection 19 DOM contract + empty/unauthorized clears, descriptor→legal-engine-command end-to-end (direct + targeted plays against real `createGame`/`applyCommand` states), GameView SSR smoke (adapters mounted, stand-ins gone, waiting-captain scenario surface unchanged); build green (verified in the stage gate run below).

**Not in this stage (stays registered):** reaction/choice modals remain the current `Overlays.tsx` until Stage 3 — the master's overlay families are still inert CSS; A01–A24 real-browser matrix still pending (owner standing gate).

## 7. Stage 3 — actual port (append; same owner authorization as Stage 2, 2026-11-29)

**Scope:** Overlays 27 + reaction 23 + rupture 24 + scan 25 + discard 26 pairs — the whole overlay surface in `Overlays.tsx`, converted family-by-family against the verbatim master CSS in `apps/hotseat/src/ui/visual/`. Every dispatch, payload and dispatch-mapping is preserved 1:1; presentation only.

**Implemented:**
- **ReactionOverlay** → `section.lo-reaction`: `rx-head`/`rx-event`, `rx-outcome[data-cancelled]`, one `article.rx-row` per respondent with `rx-row-head`/`rx-chip` identity row and `rx-actions` of `lo-btn[data-action][data-seat][data-tone]` (DEFLECT, FLARE_SKIP, COURT_FAVOR, RING_WALL, AXIAL_TILT, OVERRIDE, PASS — identical engine commands as before), redirect `rx-picker`, `rx-public` whose children are `rx-chip`, `rx-hand-host` carrying a read-only `Hand` (new optional `foot` prop on Hand.tsx overrides the `hand-foot` copy for the authorized context), `rx-links` + `scrollToLog` helper.
- **ScanModal** → `lo-scan` sc-*; **ReinsertModal** → `lo-rupture` rp-* (hooks hoisted above the early return); **GiveModal** → `lo-overlays[data-kind=give]` ov-*; **StormModal** → `data-kind=storm_discard` with `ov-shout` targets as provisional selection; **SnagModal** → `section.lo-discard` dc-* (`dc-fact` cells, `dc-card[data-selected]`, `dc-step` −/qty/+ order per discard.css, `OverlayTimer className="dc-timer"`); **ScrapModal/peek** → `data-kind=scrap_seen` `ov-reveal`. All choice modals share the provisional-selection pattern: local `useState` pick + `useEffect` reset keyed on `JSON.stringify(game.awaiting)` + explicit confirm button (selection is not a game action until confirmed).
- **Ceremony** (GameOverModal mount inside Overlays.tsx) → `div.lo-victory[.vr-defeat]` results contract: `vr-back` winner-homeworld backdrop, `vr-brand` (Brand-11 emblem + wordmark assets, same as Header), `vr-hero` glyph/eyebrow/serif headline, defeat `vr-tow`, `vr-stage` with `vr-champion` (authorized `CAPTAIN_PORTRAIT` in `vr-portrait` + `vr-identity`) and `vr-report` (`vr-metrics` dl of `vr-metric` dt/dd, `vr-turns` standings table with `tr[data-defeated]`), `vr-actions` lo-btn primary/quiet, `vr-note`. Metrics computation and JSON export logic unchanged (engine-derived). Recorded as an early adoption of the Results 30 family because the ceremony lives in this file — **Stage 5 scope is thereby reduced to verifying the already-adopted results contract** (plus its sealed-view handSizes note), not silently skipped.
- **LogFeed** → `lo-consistency` family: `lo-panel-title` + `lo-meta` count, `lo-log-line` per entry, `lo-log-emphasis` for ☀️/💥/🏆 lines; the `logpanel` class is kept only as the HUD grid-placement hook.
- **Dead code removal:** `BigCard` (zero importers after Stage 2) and `SoundButton` (zero callers; GameView/Setup nav own the sound toggle) deleted from Overlays.tsx; the audio module itself untouched.
- **visualAssets.ts repair:** `ENV_BACKGROUND` pointed at `LO-ENV-*-BG-V1.webp` files that do not exist — corrected to the actual `LO-ENV-*-BACKGROUND-V1.webp` assets; surfaced by wiring the Ceremony backdrop, previously latent (export was unused).
- **Tests re-anchored** (`v1render.test.tsx`): reaction window asserts `lo-reaction`/`rx-outcome`/`rx-row`; ceremony asserts `lo-victory vr-defeat`, `vr-tow`, `vr-note` (defeat) and `vr-portrait`/`vr-identity` (victory); command deck asserts `lo-consistency logpanel`/`lo-panel-title`/`lo-log-line` instead of the legacy `FLIGHT LOG` header.

**Evidence:** `npm run typecheck` ×3 green; suite **134/134**; `npm run sim` green (16,500 games, balance report unchanged). Gates re-run after every conversion batch; markup audited class-by-class against reaction/overlays/discard/scan/rupture/results/consistency CSS.

**Not in this stage (stays registered):** `TimerBadge`/`CountdownRing` keep their online-only classes — inert in hotseat (`game.timer` is never set; the visible hotseat timers are OverlayTimer/SplitTimer); their family belongs to the online/lobby stage. `CardFace`/`CAPTAIN_AVATAR` usages in GameView/Setup/Codex/Briefing are out of Stage 3 scope (Stage 7 canon/reference). A01–A24 real-browser matrix still pending (owner standing gate).

## 8. Menu repair — QA-V-079 (append; owner-reported regression, 2026-11-30)

**Scope:** repair the broken main menu (owner localhost screenshots: enormous cropped metallic wordmark, inconsistent viewport-width background/header, displaced mode controls; VISUAL QA-V-079) and recover the interrupted integration session. UI-only; engine untouched.

**Recovery:** Stages 2 (`a424529`) + 3 (`98737f6`) were intact locally but unpushed; baseline re-validated (134/134, typecheck ×3, build) before any edit; pushed together with this stage's fix commit.

**Root cause:** the menu root is ONE element (`Setup.tsx` — `className="screen hero v1 lo-controls"`; App.tsx returns Setup directly), while all hero rules in `ui/v1.css` used descendant scopes (`.v1 .hero …`) → zero matches: wordmark at intrinsic 2172×724 (Brand013, import-log #6), `::before` plate dead, controls displaced. Confirmed against the verified Master036 cache (`~/.cache/lo036`; master `menu.css` hero contract: contain, max-height 200px, 135px short-desktop cap).

**Fix:** 9 selectors re-scoped to the same-element `.v1.hero …` (containment block, plate `::before` ×2, responsive h1 ×2, 520px copy contract, mobile/short rules); `.hero-main`/`.hero-copy` descendants kept; `display:block` added to the wordmark img (one deliberate containment adaptation vs the master rules, recorded in-file) to remove the inline-baseline gap.

**New regression harness (`npm run e2e`):** Playwright + system Chrome against the production build (`vite build` → preview): 10 tests asserting rendered geometry — document overflow ≤ viewport, wordmark ≤200px (135px short) + 3:1 aspect + never cropped, header/plate full-width, plate image present on `.v1.hero::before`, 520px copy cap, three in-viewport mode controls — plus interactions (first-visit briefing gate + Esc, sound toggle, Briefing/Civilizations + Esc, keyboard Enter operation, adjacent table-configuration route, header Menu return, mobile pass-and-play, reduced-motion starfield). Screenshots at 320/390/540/880/1440 + 880×620/1440×660 in gitignored `e2e/.evidence/` (private evidence), visually compared against the master menu-review sheet — composition matches. A unit pin (`v1css-scope.test.ts`) keeps the dead-scope pattern out of v1.css.

**Evidence:** 137/137 unit · 10/10 e2e · typecheck ×3 · sim 16,500 · build green (e2e-gated).

**Not in this stage (stays registered):** Stages 4–9 unchanged and next (per-stage gates now include e2e); the formal A01–A24 matrix remains the owner standing gate — this harness is an in-repo subset of it, not a replacement.

## 9. Stage 4 — actual port (append; same owner authorization as Stage 2, 2026-11-30)

**Scope:** Help 28 (QA-V-069) + the native-title migration, per the registered table and INTEGRATION.md steps 2/10 plus the 033 `help-migration-inventory.json` policy (*essential data → visible label/inline hint; optional detail → dedicated info button; obvious labeled navigation → no redundant help; never inside action elements*).

**New imports (import-log #7):** `production/help.js` (member SHA-256 `8d8909ae…296969`, 5,804 bytes) — ported verbatim to `apps/hotseat/src/ui/visual/helpRuntime.ts` (ESM export instead of the `window.LOHelp` global, TS annotations, typed PopoverTip alias; behavior byte-identical: hover/focus show, click pin, Escape + outside close, one active scope, viewport-aware placement with popover-manual + fixed fallback, `setBlocked` privacy purge, MutationObserver auto-detach). `help-contract.json` (`5ccf021a…`) and the 033 inventory (`e62ff0fe…`) read as authority, not shipped. ZIP re-verified byte-exact (`dbcce193…3b0bf7`) before extraction; `help.css` (Stage 1, `a915c20d…`) re-checked byte-identical.

**Implemented:**
- `ui/Help.tsx` — `HelpProvider` (one mounted runtime scope per app, portal body; StrictMode-idempotent register/detach; privacy gate: `blocked` purges registrations and rejects fresh ones) + `HelpTip` (the dedicated `type="button" .lo-help-trigger`; accessible name via `aria-label`; dev-warn on contract-violating copy).
- `ui/helpTexts.ts` — the typed authorized descriptor map: `FACTION_POWER_TIP` ×8 (verbatim heading/body split of the old rail-chip titles), `REACTION_HELP` ×5, `overrideHelp` (state-aware incl. the exact disabled reason), `redirectHelp` (per-target consequence, verbatim), `salvageRunHelp`/`kitBashHelp` (blurb + power sentence, verbatim), `DEEP_SIGHT_HELP`, `ENDPOINT_HELP`; `HELP_LIMITS` + `isValidHelpDescriptor` pin the contract (title ≤140, body ≤650, plain text).
- **Migration map — 27 live sites** (the inventory's 44-site census predates the Stage 1–3 deletions; re-censused 2026-11-30): **12 → dedicated triggers** (Overlays: Deflect/Flare Skip/Court Favor/Ringwall/Axial Tilt + per-target redirect tips + state-aware Override tip; GameView: 8 rail power chips, Salvage Run/Kit Bash option cards, Deep Sight Look; OnlineApp: server-address field description). **15 → dropped as redundant** (equivalent visible/accessible explanation exists: 5 HUD metric titles vs visible values + the furybox note, Kit Bash target row vs its hint, cornerctl Civs/Help nav, seat editor, new galaxy, Host/Join, fleet chips, room code). No blanket replacement — site-by-site per the 033 policy.
- `App.tsx` — `HelpProvider` wraps all three surfaces; `blocked={gateFor !== null}` wires the pass-and-play handoff as the privacy gate (contract: purge private-UI help at handoff).
- `v1.css` — one deliberate containment adaptation, recorded in-file: `.player .ready/.spent` rows `display:flex` + trigger `margin-left:auto` (was `display:block`) to host the 40/44px authorized touch target beside the status text.

**Tests:** `help-tip.test.tsx` (descriptor contract + plain-text pins, fleet coverage = `FACTION_LABEL`, redirect/override verbatim copy, SSR trigger DOM, **game surface renders zero `title=` attributes** with triggers ≥ faction count) → **145/145 unit**; `e2e/help.spec.ts` on the production build (menu zero native titles; live: dedicated trigger pins a `popover=manual` `.lo-help-tip`, `aria-pressed`/`aria-describedby` wiring, `:popover-open` state, Escape and outside-pointerdown close, ≥40px touch target) → **12/12 e2e**.

**Evidence:** typecheck ×3 · 145/145 unit · build green · 12/12 e2e · sim 16,500. Screenshots (gitignored `e2e/.evidence/`): desktop tip open — composition matches the help.css contract (gold-heading tip below-right of the trigger, rail trigger right-aligned in the flex row); mobile 390 — the tip correctly hides when its trigger leaves the viewport (master behavior). 

**Observations (recorded, not Stage 4 defects):** (1) a pre-existing mobile-game artifact — two tall star-field strips at 390px over the scenario/log area (D-038 `motion-far/near.svg` layers; persists with the tip closed) → Stage 8 (Scene 20/Motion 21) scope, flagged for the owner's A-matrix. (2) Reaction-window tip markup is covered by SSR + the shared trigger mechanism; the formal in-browser reaction tip pass belongs to the owner's A01–A24 standing gate.

**Not in this stage (stays registered):** QA-V-074's pictogram/emoji sweep (352 literal sites / 5 dynamic) — Stage 9; its **native-title part is closed by this stage**. Stages 5–9 next: Results 30 verify → Lobby 31 → Reference 32/canon → Motion/Reveal/Scene → QA-V-074 sweep.

## 10. Stage 5 — Results 30 verify (append; same owner authorization, 2026-11-30)

**Scope:** the registered Stage 5 ("Results 30 verify") — the Stage 3 ceremony early adoption reduced this to *verifying the already-adopted results contract* against the authoritative sources, plus its sealed-view handSizes note. No new master bytes shipped this stage.

**Verification performed:**
1. Master036 ZIP re-verified byte-exact from the owner Drive mount (`dbcce193…3b0bf7`); repo `visual/results.css` SHA-256 `b36b102e…d0a00` **===** the `production/results.css` member (byte-identical — zero CSS changes this stage).
2. Authority read (not shipped): `docs/parents/030/results-contract.json` (QA-V-071 review-only, 7,975 B, `1048be57…be13e4`) and the `production/results.js` reference component (6,023 B, `4d51019b…f3dd7e`).
3. Markup audit: the full `vr-*` contract is mounted (backdrop / brand / hero + eyebrow / tow / stage / champion / report + metrics dl / turns table / actions / note; `vr-defeat` variant; forced-colors + reduced-motion CSS all honored); mount-guard confirmed (only at actual `game_over` with an engine-derived report); GAME-owned export + new-game semantics preserved.

**Two binding contract gaps found and repaired:**
- **Standings hand counts (QA-V-070 display half):** the "Final standings" Cards column rendered the raw `p.hand.length` — a fabricated zero for every sealed online seat. Now `handSize(game, id)`: authorized public `handSizes` online, real hands hotseat (identical behavior locally). The engine-side metric (`matchReport().winnerHandSize`) was already correct and stays pinned.
- **Viewer semantics (results-contract: "known winner → Victory, known authorized non-winner → Defeat, shared hotseat uses explicit null, never infer viewer from activePlayer"):** `Ceremony` gains an optional `viewer`, gated **online-only** (`remote`) so the hotseat shared screen keeps the group celebration (hotseat's `viewer` is the pass-and-play active seat — exactly what the contract forbids inferring). Defeat variant per the reference: master-aligned copy (`h1 Defeat`, "*{winner}* wins the Grand Solar Rally!", "*{viewer}* · Tow service dispatched" as narrative flavor), `GLYPH.disabled`, and the **neutral classic-solar plate** (`LO-UI-MENU-BG-002`) replacing the winner-homeworld backdrop — while the champion section always keeps the winner (never the losing captain).

**Recorded, not repaired (stays open):** the neutral null-viewer presentation is unreachable — spectators never reach the results surface yet (docs/17 Derelict UX is the next online step); the 🏆/⬇︎ pictograms in the ceremony are **Stage 9 scope** (QA-V-074 sweep, no blanket replacement); the established "Match report" section label is retained over the reference's "Flight report" (recorded early-adoption copy).

**Tests:** new SSR pin in `v1render.test.tsx` — sealed snapshot (purged hands + public `handSizes`) asserts the standings render 4/2/3/1 (not zeros) and the "4 cards" metric; group/own perspectives stay Victory with the homeworld backdrop; a known non-winner gets `lo-victory vr-defeat`, the Defeat copy, the tow line and the neutral plate, with the champion identity still the winner. **Battery:** typecheck ×3 · **146/146 unit** (was 145) · build green · **12/12 e2e** · sim 16,500 (balance report byte-unchanged).

## 11. Stage 6 — Lobby 31 actual port (append; same owner authorization, 2026-11-30)

**Scope:** the registered Stage 6 — the online pre-game surfaces (form / lobby / spectating / lost / waiting-for-snapshot) move onto the approved Lobby 31 presentation family. Presentation only; the QA-V-072 blank-join boundary, requestKey-style locks, D-043's no-online-seed rule and the real roster status are logic that already existed and stay pinned (boundary test unchanged).

**Verification first:** repo `visual/lobby.css` (`1cfd2d2f…26b`) **byte-identical** to the ZIP's `production/lobby.css` member — and to the `qa/task27/corrections` copy, resolving the "036-corrected" note as production-identical. Authority read (not shipped): `docs/parents/031/lobby-contract.json` (`c0ac5c85…6de310`) + the `production/lobby.js` reference (`72d1ce91…5e644e0f`). lobby.css has been in the cascade since Stage 1 (`v1-master.css:18`); this stage activates its classes. No new master bytes (import-log unchanged).

**Mounted (contract model → exported pure components in `OnlineApp.tsx`):** `lb-shell` / `lb-back`+`lb-bg` (approved menu art LO-UI-MENU-BG-002) / `lb-frame` / `lb-head` with `lb-brand` (Brand11 horizontal lockup) + `lb-nav` (sound + leave) / `lb-heading` kicker+h1 / `lb-grid` with `lb-panel`s. Form = identity fields (`lo-field`) + `lb-tabs` host/join via `aria-pressed` + `lb-fields` counts + `lb-fleet` per-seat selects + `lb-fleet-detail` with `lb-portrait` (Setup's canon `FACTION_POWER` blurbs) + `lb-form-actions`. Lobby = `lb-code` strip (code precedes the roster, per the CSS DOM-order contract) + `lb-seat` roster (`lb-avatar` faction avatars or `lb-neutral` glyph; `lb-status[data-status=connected|offline|bot|open]`) + host `data-tone=primary` start / non-host waiting panel. Spectating, lost and waiting-for-snapshot share the shell; `lb-error` throughout.

**Contract behaviors tightened in the port:**
- **Copy reports the ACTUAL clipboard result** (contract callback semantics): writeText success → "Copied ✓"; rejection (insecure context / denied permission) → "Copy failed — select it manually". The old fire-and-forget copy could report nothing.
- **Start is locked while pending** (requestKey rule): the host start button disables with "Beginning the rally…" until `started` arrives (welcome/seats/started handlers release it; `reject` rotates it; exit resets). The old button could be double-fired.
- **Device settings:** a sound toggle (`aria-pressed` muted, same `startAudio/toggleMuted` as the table header) now sits in `lb-nav` on every pre-game screen — the contract's `preferences.muted` slot.
- **Already conforming, now pinned:** blank join guarded in UI **and** GAME (`net.ts` throws before room resolution; QA-V-072 boundary test unchanged); no seed and no module selector online (D-043) — pinned by `/seed/i` + "module" absence on the form; real roster status only, no fake live status, no ready vote, no post-creation fleet editing.

**Recorded, not repaired:** the reconnect scrim keeps the established M3 opaque presentation (`lb-scrim` reserved for the settings screen when motion/scenic preferences land in Stage 8); the contract's `waiting` screen is represented by the lobby's non-host state (recorded); the full Derelict spectator view remains docs/17 scope; the 🌐/🤖/🏠/🎫 literals on these surfaces join the Stage 9 QA-V-074 sweep inventory.

**Tests:** 6 new SSR pins (`v1render.test.tsx`) — host form (shell/brand/tabs/fleet/actions + seed/module absence), join form (pressed tab, code field, blank-guard note, no fleet editor), host lobby (code strip, all four `data-status` states, idle start unlocked vs pending "Beginning the rally…" + `disabled`), non-host lobby (waiting note, no host controls, copy-failure reporting), spectating shell, lost busy/idle lock. **Battery:** typecheck ×3 · **152/152 unit** (was 146) · build green · **12/12 e2e** · sim 16,500 (balance report byte-unchanged).


## 12. Stage 8 — Scene 20 + Motion 21 + Reveal 22 actual port (append; same owner authorization, 2026-11-30)

**Scope:** the registered Stage 8 — the table moves onto the approved Scene 20 plate (host/art/scrim) with the Motion 21 drift controller and the Reveal 22 scenic-gap authorization; real persisted scene/motion preferences replace any decorative stand-in. Presentation only; engine untouched. (Stage 7 — Reference 32/canon32 — is recorded in `docs/NOW.md` Session 31; no separate section was logged in this file.)

**Verification first:** the pack ZIP matched its contract pins (sceneDependency `536e7a7b…`, motion `40af6513…`); all four runtime assets SHA-256-verified against the pins before copy and re-hashed from the repo copies at import-log #8 time. Controller pins for the port provenance comments (ported, not shipped — Help 28 convention): `production/motion.js` `f325567b…ce1f`, `production/reveal.js` `4301542e…55b8`. The CSS family (scene.css / motion.css / reveal.css) is byte-untouched from Stage 1, activated by `v1-master.css` (the review master PNG stays archive-only).

**Wired:**
- **`ui/SceneBackdrop.tsx` (the adapter):** `.lo-scene-host` wraps the ENTIRE table (it must contain `.lo-hud` for the scene/reveal gap selectors) and carries the authorized facts — `data-privacy` (the pass-and-play handoff wall → opaque scene + suspended drift) and `data-scenic="waiting"|"normal"`. `.lo-scene` is aria-hidden art + drift layers + approved scrim: `<picture>` Scene 20 art (compact `<source>` at ≤760px & ≤1.5dppx), `.lo-motion-far/near/glow`, `.lo-scene-scrim`. The Motion 21 controller is a dataset-driven port (`data-motion` cinematic/economy/static, `data-paused`): reduced-motion or forced-colors forces Static; `document.hidden` or privacy suspends; unmount leaves static + paused (master destroy semantics).
- **`ui/GameView.tsx`:** owns backdrop selection (`prefs.backdrop`) — plate XOR legacy D-038 WebGL `SolarScene`, never stacked (scene-contract: GAME owns selection); derives every Reveal 22 fact from authoritative state (`phase`, `awaiting`, `activePlayer`, `viewer`, `game.timer.seat`, open overlays, host props) into the fail-closed `revealEligible` predicate — any false/absent fact keeps the gaps compact; mounts the persistent `.scene-space` HUD gap (HUD 17 contract — reveal.css owns every height change); `'scene'` header action opens `SceneSettings`; prefs persisted via `ui/scenePrefs.ts` (key `lastorbit-scene`, fail-closed read, contract defaults plate/economy/paused-off/scenic-off).
- **Authorized-fact props (INTEGRATION.md step 6):** `GameView` gained `privacy` / `blocked` / `connected`. App passes `privacy = phase==='command' && gateFor!==null` (handoff wall) and `blocked = reveal!==null`; OnlineApp passes `connected = net==='live'` and `blocked = reveal!==null` (online has no handoff state). The scene layer renders only what it is told — never its own game-state reads.
- **`ui/SceneSettings.tsx`:** native `<dialog class="lo-scenesettings">` (Reference.tsx pattern, D-023 top layer): backdrop plate/legacy chooser (stays live in legacy mode — the way back to the plate), motion tri-state + decorative pause + scenic toggle (disabled while legacy), explicit "the two backdrops never render together" and "game timers keep running" notes. A15 focus return stays the host's job (GameView refocuses the Scene header trigger).

**Recorded, not repaired:** the Scene utility stays visible in legacy mode by design (the only path back to the plate) — pinned in the new tests; scenic gaps default OFF pending owner approval (reveal-contract `recommendedDefault: false`); the pause is decorative only — game timers keep running (A03); the base `.scene-space` height under the plate is Scene 20's approved framing of the solar focal point (scene.css), Reveal 22 only enlarges it.

**Tests:** new `ui/__tests__/scene.test.tsx` (11 SSR pins) — ten-fact predicate fail-closed matrix (false/absent/null all deny); plate host mount pins (art + compact source + drift layers + scrim + HUD gap + `data-view` + settings entry); legacy selection renders the pre-Stage-8 DOM while keeping the way back; the waiting viewer's gap grows only when all ten facts hold and stays compact behind privacy / reveal overlay / offline / report; SceneSettings pressed-state pins; fail-closed prefs load. **Battery:** typecheck (all 3 tsconfigs) · **174/174 unit** (was 165) · build green · **12/12 e2e** on the production build (menu geometry @ 7 viewports, briefing gate + header utilities, pass-and-play → table configuration, reduced-motion stilling — all through the wrapped table). Sim not applicable (engine untouched); the owner's A01–A24 matrix remains the standing acceptance gate.


## 13. Stage 9 — QA-V-074 pictogram/emoji sweep actual port (append; same owner authorization, 2026-11-30)

**Scope:** the final registered stage — the pictogram/emoji sweep, done site-by-site (the master rule: **no blanket replacement**). Rendered *element* pictograms move onto the approved `LO-PICTOGRAM-PACK-001` glyphs; the *textual* layers stay textual by design. UI-only; engine untouched.

**Verification first:** the mapping authority is local — `LO-PICTOGRAM-PACK-001` was already imported and hash-pinned at **import-log #2** (member `glyphs.js`, 62 glyphs, SHA-256 `ba424ec8…90a58f`, 20,784 B → `ui/glyphs.ts`, rendered by `ui/Glyph.tsx` since the early stages; D-049 owner blanket runtime clearance). No new assets this stage → import-log unchanged. The visual-studio remote and AI Nexus were both unreachable again (HTTP 404), so the site inventory was built from this repo: 325 emoji/symbol characters across 22 files (317 in the emoji/arrow ranges, plus `⏱` U+23F1 and `▸` U+25B8 found on widening the scan). VISUAL's registered audit counted 352 literal / 5 dynamic sites in *their* reference build — the two inventories differ by design; ours is the one that matters here.

**The mapping rule (every site judged individually):** a site is swept when it is a rendered ELEMENT pictogram; a site is recorded-not-repaired when the emoji is part of authoritative TEXT. Swept 24 element sites → GLYPH ids (compiler-checked via `keyof GLYPH` — an unmapped id fails typecheck): Overlays — the victory `h1` emoji dropped (the hero `.vr-glyph` above it already carries `GLYPH.victory`), export `⬇︎`→`GLYPH.export`, TimerBadge `⏱`×2→`GLYPH.timer`, the remote/bot/target markers→`GLYPH.network`/`bot`/`target`, the redirect-picker `☿/♅/↪️` variable→`flareskip`/`axialtilt`/`deflector`, all five response buttons (Deflector/Flare Skip/Court Favor/Ringwall/Axial Tilt→their faction/action ids), Override/Final Transmission `📡`→`network`, the Scan/Deep Sight `h1`s, Seal `☀️`→`GLYPH.rupture`, Requisition `🤝`→`requisition`, Storm `☄️`→`storm` (+ Storm Shout `♃`→`stormkin`), Snag `🧲`→`tractor`, Scrap `🔧`→`scrap`; GameView — the `💤` roster marker dropped (`.dead` styling + the explicit 'derelict' status text carry elimination; no approved sleep glyph exists), debt `⏱`→`timer`, `'📡 armed'`→labelled `network`, and the two power-chooser buttons now render `GLYPH[k]` instead of interpolating the engine's `CARD_INFO.emoji` (the repo's "dynamic sites"; the engine emoji DATA itself stays untouched in game-core per the QA-V-073 discipline — the two remaining `.emoji` interpolations live in the flight-log string layer and stay textual with it); OnlineApp — `🏠`/`🎫`→`host`/`join`, `←`→`back`, seat status chips `🌐`/`🤖`→`network`/`bot`, the reconnect-scrim `h3` and the room chip `🌐`→`network`. **Recorded, not repaired:** the byte-equal `canon32.ts` archive (parity-locked), help-tip hook copy (Help 28 descriptors), the flight-log string markers + `LogFeed` emphasis keys (a component-level log renderer would be a rewrite, registered follow-up if the owner wants it), planet symbols inside power sentences (the canon copy convention), the menu `.arrow`/`Begin the Rally →`/`🎲` (the Stage 1 owner-checked Menu12 plate; QA-V-079 geometry pins), `'Copied ✓'` (Stage 6 contract pin), the lobby avatar placeholders `☀`/`AI`/`—` (text placeholders), HandoffGate `🛰️` and the DrawReveal `🤖` note and the `SoundBtn` text pair (no approved glyph exists for those — none was invented).

**CSS:** one app-level block appended to `ui/styles.css` sizing the new glyph slots (chips/hints 14px, modal `h1`s 22px, buttons 16px, roster 12px, baseline `vertical-align`); the verbatim `v1-master.css` families are byte-untouched — the pre-existing `.rx-row-head .glyph`, `.lo-hud .glyph` family rules already cover their slots.

**Tests:** new `ui/__tests__/qa-v074.test.tsx` (5 SSR pins — Ceremony emoji-free headline + export glyph, roster debt/armed/bash-glyph pins, reaction-window button glyphs, OnlineForm/OnlineLobby glyph pins with the textual 'Copy code' pin kept). One e2e hardening: `help.spec.ts` now locates the pinned popover via `:popover-open` — the unscoped `.lo-help-tip` locator was a latent strict-mode flake (whenever a reaction window opens, several *registered* tips coexist legitimately; the sweep adds no tips). **Battery:** typecheck (all 3 tsconfigs) · **179/179 unit** (was 174) · build green · **12/12 e2e** on the production build. Sim not applicable (engine untouched); the owner's A01–A24 matrix remains the standing acceptance gate, and the owner's visual check of the swept surfaces is explicitly pending.


## 14. Release-completeness audit — D-047 step 3 regenerated at completed wiring (append; same owner authorization, 2026-11-30)

**Scope:** with the D-051 staged port complete (Stages 2–9, §5–13), D-047 step 3's release-completeness audit was regenerated at wiring time — exactly as its registration required ("audit pattern: import-log pins + engine CardKind mapping + glyphs.js coverage — regenerate at wiring time"). Read-only verification of the shipped visual set; zero code or asset changes. The audit is a self-contained re-runnable script (editor-written to `/tmp/lo_release_audit.py` per the mailbox mangled-heredoc protocol; regenerate on reboot from this section).

**Ledger — 76 checks, 0 fail, 3 recorded notes:**
- **A — hash gate, all 62 repo-shipped rows.** 60 byte-COPY rows re-hashed from disk and matched their pins exactly. 2 PORT rows (`glyphs.js`→`ui/glyphs.ts`, `help.js`→`visual/helpRuntime.ts`) verified under the "ported, not shipped" semantics: the ORIGINAL member re-verified from its authoritative local source (pack-07 ZIP re-hashed in full — `1861d7ecd72a…844279`, the complete value behind import #4's cited prefix — with member `glyphs.js` exact at `ba424ec8…90a58f`/20,784 B, and its 59 entries proven byte-identical to the shipped module; `help.js` exact at `8d8909ae…5296969`/5,804 B from the Master036 cache), plus NEW shipped-port pins appended to the import-log audit addendum (`glyphs.ts` `dbf66af8…6a35ad`/20,958 B; `helpRuntime.ts` `a135fb92…0917`/9,371 B). The addendum records the port-row semantics append-only — pins above it are untouched.
- **B — wiring coverage.** The 58 files in `public/visual/` equal the approved set exactly (unapproved-on-disk = ∅, missing = ∅); the 18-kind CardKind→V6 mapping and 8-planet faction bindings re-derived from `visualAssets.ts` (compiler-enforced `Record` shapes); all six wired literal assets referenced in components; the production-flip state correct (ReviewFooter still mounted on Setup + GameView — removal happens AT the flip).
- **C — pictograms.** Every shipped module entry defined; every `<Glyph id>`/`GLYPH.x` use defined (typecheck-enforced); 32 distinct literal glyph ids in use after the Stage 9 sweep.
- **D — flip state.** Footer mounted (pre-flip correct) on both surfaces.

**Findings — recorded, none blocking:**
1. **Port-row semantics** (above): the first audit draft naively hash-checked port targets against member pins and *silently skipped 8 rows* through a narrow table parser — the corrected audit checks all 62 rows with explicit copy/port semantics. Lesson recorded: an audit that cannot fail is not checking.
2. **62-vs-59 glyph reconciliation (mailbox QA-G-024 pending; visual repo + AI Nexus unreachable all session):** the pack carries 62 icons; the runtime module ports 59 entries — `sound-off`, `sound-on`, `sun-fury` were never ported. Stage 9's "no approved glyph exists" for the SoundBtn pair was true of the *module*, not the *pack* — owner visual-check item (the glyph+name mitigation stays authoritative at ≤48 px regardless).
3. **Brand11 hero-wordmark SVG:** imported (#5), referenced nowhere — the hero slot uses the Brand013 PNG per the Task-28 contract (import #6); conditional fallback with no exercised slot.

**Verdict:** D-047 step 3 criterion — every visual element present AND approved — **PASS**. Battery at audit time (same tree as the Stage 9 commit): typecheck (all 3 tsconfigs) · 179/179 unit · build green · 12/12 e2e · sim N/A (engine untouched). Remaining release gates per D-048: owner release acceptance (A01–A24 + visual check) → review-footer removal at production flip → owner-PC deploy per `docs/19`.

