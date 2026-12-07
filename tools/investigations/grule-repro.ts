/* ==========================================================================
   G-RULE-01 / G-RULE-02 deterministic reproduction (R1 third owner playtest,
   directive §7 — INVESTIGATION ONLY). No production code path imports this file;
   the engine is untouched. Run:
     npx tsx tools/investigations/grule-repro.ts
   Output recorded in docs/balance/2026-12-06_GRULE-01-02-investigations.md.
   ========================================================================== */
import { applyCommand, createGame, visibleLogFor } from '../../packages/game-core/src/index';
import type { CardKind, GameState } from '../../packages/game-core/src/index';

const pass = 'PASS';
const allPass = (s: GameState): GameState => {
  // Everyone who can respond stands down until the window resolves.
  for (let i = 0; i < 12; i++) {
    let moved = false;
    for (const p of s.players) {
      if (s.phase !== 'reaction') return s;
      const r = applyCommand(s, { type: pass, player: p.id } as never);
      if (r.ok) { s = r.state; moved = true; }
    }
    if (!moved && s.phase !== 'reaction') return s;
  }
  return s;
};

// ---------------------------------------------------------------------------
// G-RULE-01 — Micrometeoroid Storm in starting / salvaged hands
// ---------------------------------------------------------------------------
console.log('=== G-RULE-01 · Storm enters hands ===');
let gamesWithStartingStorm = 0;
let totalStartingStorms = 0;
let firstSeed: number | null = null;
let firstHand: CardKind[] | null = null;
let firstSeat = -1;
for (let seed = 1; seed <= 1000; seed++) {
  const g = createGame({ playerCount: 4, playerNames: ['Amara', 'Bram', 'Vesper', 'Cinder'], modules: {}, seed });
  for (const p of g.players) {
    const storms = p.hand.filter((c) => c === 'storm').length;
    if (storms > 0) {
      totalStartingStorms += storms;
      gamesWithStartingStorm++;
      if (firstSeed === null) { firstSeed = seed; firstHand = [...p.hand]; firstSeat = p.id; }
      break;
    }
  }
}
console.log(`seeds 1..1000 (4 players): ${gamesWithStartingStorm} games deal a Storm into a STARTING hand (${totalStartingStorms} storms total)`);
console.log(`first repro: seed ${firstSeed}, seat ${firstSeat}, hand=${JSON.stringify(firstHand)}`);

// Salvage Operation path: a storm in the discard pile is a legal salvage target.
{
  const g = createGame({ playerCount: 4, modules: {}, seed: 42 });
  const me = g.players[g.activePlayer];
  me.hand = ['salvage', 'override'];
  (g as GameState & { discard: CardKind[] }).discard = ['storm', 'coolant'];
  const r = applyCommand(g, { type: 'PLAY', player: me.id, cards: ['salvage'], salvageKind: 'storm', target: me.id });
  console.log(`salvage legality check: PLAY salvage(salvageKind='storm') → ok=${r.ok}${r.ok ? '' : ` reason=${r.reason}`}`);
  if (r.ok) {
    const done = allPass(r.state);
    const stormInHand = done.players[me.id].hand.includes('storm');
    console.log(`after resolution: Storm in hand = ${stormInHand} · hand=${JSON.stringify(done.players[me.id].hand)}`);
    const log = visibleLogFor(done.log, me.id).map((e) => e.type);
    console.log(`log types: ${log.join(',')}`);
  }
}

// ---------------------------------------------------------------------------
// G-RULE-02 — Boarding Party deflected back at its initiator
// ---------------------------------------------------------------------------
console.log('\n=== G-RULE-02 · self-theft on bounce-back ===');
{
  const g = createGame({ playerCount: 4, playerNames: ['Amara', 'Bram', 'Vesper', 'Cinder'], modules: {}, seed: 7 });
  const init = g.players[g.activePlayer];
  const victim = g.players[(g.activePlayer + 1) % 4];
  // Deterministic setup (investigation-only state shaping): initiator holds a
  // Boarding Party; the current target holds a Deflector and a known hand.
  init.hand = ['boarding', 'override'];
  victim.hand = ['deflector', 'coolant', 'hull'];
  const play = applyCommand(g, { type: 'PLAY', player: init.id, cards: ['boarding'], target: victim.id });
  if (!play.ok) throw new Error(`play rejected: ${play.reason}`);
  console.log(`1) ${init.name} plays Boarding Party → target ${victim.name} (hand ${victim.hand.length} cards) · stats.steals=${play.state.stats.steals}`);
  const deflect = applyCommand(play.state, { type: 'DEFLECT', player: victim.id, target: init.id });
  if (!deflect.ok) throw new Error(`deflect rejected: ${deflect.reason}`);
  console.log(`2) ${victim.name} deflects → back at initiator ${init.name} (D-022 bounce-back), growth=${deflect.state.pending?.growth} · stats.steals=${deflect.state.stats.steals}`);
  const before = defect_state(deflect.state, init.id);
  const done = allPass(deflect.state);
  const after = defect_state(done, init.id);
  console.log(`3) everyone stands down → resolution. phase=${done.phase}`);
  console.log(`   initiator hand before: ${JSON.stringify(before.hand)} after: ${JSON.stringify(after.hand)} (net ownership transfer: ${after.hand.length - before.hand.length})`);
  console.log(`   stats.steals: ${before.steals} → ${after.steals} (+${after.steals - before.steals}) · stats.fizzles: ${before.fizzles} → ${after.fizzles}`);
  const lines = visibleLogFor(done.log, init.id).map((e) => e.type + (e.type === 'steal' ? ` from=${(e.data as Record<string, unknown>).from} to=${(e.data as Record<string, unknown>).to}` : ''));
  console.log(`   log tail: ${lines.slice(-6).join(' | ')}`);
  console.log(`   UI copy of the steal line: "🪝 ${init.name} steals a random card from ${init.name}!"`);
}

function defect_state(s: GameState, seat: number): { hand: CardKind[]; steals: number; fizzles: number } {
  return { hand: [...s.players[seat].hand], steals: s.stats.steals, fizzles: s.stats.fizzles };
}
