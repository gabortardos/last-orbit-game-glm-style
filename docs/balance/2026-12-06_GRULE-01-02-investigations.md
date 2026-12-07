# G-RULE-01 / G-RULE-02 — Gameplay investigations (R1 third owner playtest, 2026-12-06)

Authority: owner directive 2026-12-06 §7 (contract v3 R1-G01/R1-G02). **INVESTIGATION
ONLY — no engine rule, card balance, statistics semantics or approved artwork was
changed.** Both findings require separate owner decisions before implementation.

Deterministic reproduction (committed, rerunnable):

    npx tsx tools/investigations/grule-repro.ts

Recorded output (2026-12-06, engine checkpoint 26fafce):

```
=== G-RULE-01 · Storm enters hands ===
seeds 1..1000 (4 players): 582 games deal a Storm into a STARTING hand (603 storms total)
first repro: seed 1, seat 2, hand=["scan","storm","deflector","override","containment"]
salvage legality check: PLAY salvage(salvageKind='storm') → ok=true
after resolution: Storm in hand = true · hand=["override","storm"]
log types: game_start,turn_start,play,salvage_take

=== G-RULE-02 · self-theft on bounce-back ===
1) Bram plays Boarding Party → target Vesper (hand 3 cards) · stats.steals=0
2) Vesper deflects → back at initiator Bram (D-022 bounce-back), growth=undefined · stats.steals=1
3) everyone stands down → resolution. phase=command
   initiator hand before: ["override"] after: ["override"] (net ownership transfer: 0)
   stats.steals: 1 → 1 (+0) · stats.fizzles: 0 → 0
   log tail: game_start | turn_start | play | deflect | steal from=1 to=1 | steal_card
   UI copy of the steal line: "🪝 Bram steals a random card from Bram!"
```

Live UI evidence: the 2026-12-06 layout probe's own command-phase screenshot
(private, e2e/.evidence/) shows a starting hand containing ☄️ Micrometeoroid Storm
at seat Mercury with the tile timing label "Reaction windows only".

---

## G-RULE-01 — Micrometeoroid Storm appears in hands

### Card text vs. actual behavior

`CARD_INFO.storm` (packages/game-core/src/cards.ts:68): *"Danger — never in your
hand. The instant you DRAW it, jettison 1 card of your choice (itself goes to the
discard pile). An empty hand shrugs it off."* The approved artwork carries the
same text.

### Actual current rule interpretation (code paths)

1. **Starting deal — BUG.** `BASE_DECK` contains 2 storms (cards.ts:23
   `...Array(2).fill('storm')`). `createGame` (engine.ts:67-73) shuffles all 46
   base cards and pushes 4 into each hand with **no storm check** — the on-draw
   guard does not exist on this path. Measured: **582 of 1000 seeded 4-player
   games (58.2%) contain a Storm in a starting hand**; deterministic first repro
   at seed 1, seat 2.
2. **Draw path — CORRECT.** The draw loop (commands.ts:477-486) intercepts storms:
   `storm_hit` → mandatory jettison choice (`storm_discard`) → the storm itself
   goes to the discard pile; an empty hand fizzles it. A storm drawn normally
   never rests in a hand.
3. **Salvage Operation — DERIVATIVE BUG.** Legality (commands.ts:401-404) excludes
   only `rupture`/`containment`, so a storm in the discard pile (put there by any
   jettison resolution) is a legal `salvageKind` and lands **in hand** (repro:
   `salvage_take` → hand `["override","storm"]`).
4. **♂ Salvage Run (faction power) — same filter** (commands.ts:175), same leak.
5. **Theft derivative:** a storm already stuck in a hand (via 1/3/4) can be moved
   by Boarding Party / Requisition / Component-pair steals into other hands.

### Why it matters (game behavior today)

- A starting-hand storm is a **dead card** (`playableInCommand: false`): it
  occupies hand size, can be stolen/forced-discarded (Ion Surge, Tractor Snag) —
  jettisoning it sends it to the discard pile, where it becomes **salvageable**
  again (loop back into hands).
- The intended storm tension (jettison choice on draw) never fires for dealt
  storms; instead players silently start 1 card down in playable terms.
- The UI deepens the confusion: `timingOf('storm')` falls through to
  **"Reaction windows only"** (handModel.ts:28-36) — wrong for a card that
  triggers on draw and (by its own text) never sits in hand.

### Correction options (owner decision required)

- **Option A (recommended) — keep storms out of the deal:** deal the starting
  hands from `BASE_DECK` minus the 2 storms, then insert the storms into the deck
  before the final shuffle (same pattern as ruptures/containments). Storms then
  arrive exclusively through the (already correct) draw path.
- **Option B — resolve at setup:** keep storms in the deal but auto-resolve them
  during setup (storm to discard, replacement card drawn). Same player-visible
  outcome as A; more code, no advantage.
- **Option C — make storms unsalvageable (pair with A or B):** extend the
  `salvage`/`RUST_RUN` legality filters to reject `storm` ("cannot salvage a
  storm") so the discard pile can never leak them back into hands. Required for
  full consistency with "never in your hand" — storms DO legitimately enter the
  discard via storm_discard/storm_fizzle.
- **Option D (copy only) — fix the tile timing label** for storm (e.g. "Triggers
  on draw — never held") independent of the rule fix; low-risk presentation
  correction in `handModel.timingOf`.

### Balance implications

- Card economy: A/B change **no counts** — still 2 storms in 46 base cards; only
  their arrival timing shifts (never at setup, always via draw). Starting hands
  become reliably 4 playable cards (today ~58% of 4p games have one dead card).
- C removes a niche salvage target (a dead card anyway); no competitive value is
  lost — salvaging a storm was always a trap.
- Sim/balance records to re-run after any change: `npm run sim` (16,500-game
  battery) — stormHit/fizzles/steals distributions will shift slightly; record
  in docs/10-balance-findings.md per the balance-log rule.

---

## G-RULE-02 — Boarding Party deflected back at its initiator: self-theft log + metric

### Actual current behavior (code paths)

1. D-022 (2026-10-25, ADOPTED): a Deflector may redirect an attack **back at its
   initiator**; the initiator becomes the current target and may deflect on (but
   may never Override their own action). This is legal and stays legal.
2. `DEFLECT` (commands.ts:78-108) re-targets the pending action and calls
   `skipNoResponders(s)` — when nobody else can respond (the common case: the
   initiator has no second Deflector and cannot Override), **the window resolves
   immediately** (repro step 2→3: `stats.steals` jumps 0→1 right at the deflect).
3. `resolve.ts` `case 'boarding': case 'pair':` (lines 40-56) executes the theft
   **without a `target === initiator` guard**: a uniformly random card leaves the
   initiator's hand and is pushed straight back into the same hand (net
   ownership transfer 0 — the repro spliced and returned the very same
   `override`), then:
   - `stats.steals += 1` — the theft metric increments although nothing was stolen;
   - `addLog('steal', { from: X, to: X })` → the UI renders **"Bram steals a
     random card from Bram!"**;
   - `addLog('steal_card', ..., { only: initiator })` — a private "loot" reveal of
     the player's own card.

### Why it matters

- **Truthfulness:** the public flight log narrates a robbery that did not happen.
- **Metrics:** `stats.steals` feeds the match report/balance stats
  (docs/10-balance-findings.md); self-thefts inflate the theft count with
  zero-transfer events.
- **Privacy:** the private `steal_card` entry reveals information its reader
  already has (harmless, but noisy).

### Proposed clarifications (owner decision required; D-022 stays untouched)

- **Option A (recommended) — resolve as a no-op "redundant heist":** in
  `resolve.ts`, when `pending.target === pending.initiator` for theft reasons
  (`boarding`, `pair`, `requisition`), resolve like a fizzle: no card moves,
  `stats.fizzles += 1` (or a new dedicated `selfThefts` counter if the owner
  wants it visible), a truthful dedicated log entry (e.g.
  `addLog('self_steal_fizzle', ...)` → "the Boarding Party boards its own ship —
  nothing happens."), no `steal`/`steal_card` entries. **Zero card-economy
  change** vs today (today no net transfer happens either) — this option only
  corrects log copy, metrics and private noise.
- **Option B — reporting-only fix:** keep the (pointless) card motion, but emit
  the truthful log + skip `steals++`. Same economy, same truthfulness gain; the
  only argument for it is minimal diff, at the cost of keeping an unobservable
  random reshuffle in the engine.
- **Option C — auto-redirect to another victim:** NOT recommended — changes
  D-022's meaning (bounce-back must remain a clean dodge) and buffs theft chains.

### Balance implications

- Options A/B: **none** — identical card economies; only the flight log, the
  match report metrics and one private log entry change. Deflecting a theft back
  remains a complete dodge (consistent with "theft only moves" — D-018).

---

## Status

Both investigations are complete and reproducible. **No production rule, card,
statistic or artwork was modified in this assignment.** Implementation of any
option above is gated on the owner's decision (record it as a new D-entry in
docs/11-decision-log.md, then implement + `npm run sim` + unit tests).

