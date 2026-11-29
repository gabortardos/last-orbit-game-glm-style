import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, matchReport, visibleLogFor } from '../index';
import type { GameState, LogEntry } from '../types';
import { NOMOD, ok, passAll } from './helpers';

describe('QA-V-068 — per-seat log projection (GIVE card privacy)', () => {
  it('a real GIVE keeps the transferred card private to the two hands it moved between', () => {
    const s0 = createGame({ playerCount: 3, playerNames: ['A', 'B', 'C'], modules: NOMOD, seed: 42 });
    const initiator = s0.activePlayer; // the engine deals the first turn from the seed
    const target = (initiator + 1) % 3;
    const third = 3 - initiator - target;
    let s = s0;
    // Fixture injection: guarantee the initiator holds a Requisition (hands are deck-dealt).
    s.players[initiator].hand.push('requisition');
    s = ok(applyCommand(s, { type: 'PLAY', player: initiator, cards: ['requisition'], target }));
    s = passAll(s); // nobody deflects — the target now owes the give
    const aw = s.awaiting;
    if (aw?.type !== 'give') throw new Error(`expected a give decision, got ${String(aw?.type)}`);
    expect(aw.from).toBe(target);
    const card = s.players[target].hand[0];
    s = ok(applyCommand(s, { type: 'GIVE', player: target, card }));

    const giver = visibleLogFor(s.log, target).find((e) => e.type === 'give');
    const taker = visibleLogFor(s.log, initiator).find((e) => e.type === 'give');
    const bystander = visibleLogFor(s.log, third).find((e) => e.type === 'give');
    const spectator = visibleLogFor(s.log, null).find((e) => e.type === 'give');
    expect(giver?.data?.card).toBe(card); // authorized participant: keeps the identity
    expect(taker?.data?.card).toBe(card); // authorized recipient: keeps the identity
    expect(bystander?.data?.card).toBeUndefined(); // third seat: masked
    expect(spectator?.data?.card).toBeUndefined(); // spectator: masked
    expect(bystander?.data?.from).toBe(target); // the exchange itself stays public
    expect(bystander?.data?.to).toBe(initiator);
  });

  it('own draw keeps its card; other seats are masked; private sight stays private; public-pile cards stay public', () => {
    const entries: LogEntry[] = [
      { turn: 1, type: 'draw', data: { player: 1, card: 'storm', deckLeft: 30 }, visibility: 'public' },
      { turn: 1, type: 'give', data: { from: 2, to: 0, card: 'hull' }, visibility: 'public' },
      // a jettisoned card enters the PUBLIC discard pile — its identity is public knowledge:
      { turn: 1, type: 'storm_discard', data: { player: 2, card: 'wind' }, visibility: 'public' },
      { turn: 1, type: 'scan_seen', data: { player: 2, cards: ['burn'] }, visibility: { only: 2 } },
      { turn: 1, type: 'reinsert', data: { depth: 9 }, visibility: 'hidden' },
    ];
    const me = visibleLogFor(entries, 1); // seat 1 is unrelated to the give
    expect(me.find((e) => e.type === 'draw')?.data?.card).toBe('storm'); // own draw: keep
    expect(me.find((e) => e.type === 'give')?.data?.card).toBeUndefined(); // not a participant: masked
    expect(me.find((e) => e.type === 'storm_discard')?.data?.card).toBe('wind'); // public pile: keep
    expect(me.some((e) => e.type === 'scan_seen')).toBe(false); // another seat's private sight
    const giver = visibleLogFor(entries, 2);
    expect(giver.find((e) => e.type === 'draw')?.data?.card).toBeUndefined();
    expect(giver.find((e) => e.type === 'give')?.data?.card).toBe('hull'); // giver: keep
    expect(giver.some((e) => e.type === 'scan_seen')).toBe(true);
    const taker = visibleLogFor(entries, 0);
    expect(taker.find((e) => e.type === 'give')?.data?.card).toBe('hull'); // recipient: keep
    for (const seat of [0, 1, 2, null]) {
      expect(visibleLogFor(entries, seat).some((e) => e.type === 'reinsert')).toBe(false); // hidden: nobody
    }
  });
});

describe('QA-V-070 — winner hand size on sealed online views', () => {
  // Minimal fixture pinned to the exact regression shape: a sealed per-seat snapshot
  // (every hand emptied by the server projection) plus the public handSizes the server
  // always ships. Only the fields matchReport reads are present.
  const sealed = {
    winner: 0,
    players: [{ id: 0, hand: [] }, { id: 1, hand: [] }, { id: 2, hand: [] }],
    handSizes: [4, 1, 2],
    turnCount: 12,
    sunFury: 2,
    rupturesOutOfGame: 1,
    direction: 1,
    log: [
      { turn: 6, type: 'eliminated', data: { player: 2, handSizes: { 0: 5, 1: 3, 2: 0 } }, visibility: 'public' },
    ],
    stats: {
      maxDebt: 0, flybysPlayed: 0, overrideWindows: 0, overridesPlayed: 0, transmissionsUsed: 0,
      cancelledActions: 0, maxOverrideStack: 0, drawsTotal: 0, reshuffles: 0, steals: 0, fizzles: 0,
      scansPlayed: 0, salvagesPlayed: 0, scrapsPlayed: 0, forcedDiscards: 0, deflections: 0,
      flareSkips: 0, courtFavors: 0, rustRuns: 0, stormShouts: 0, kitBashes: 0, ringWalls: 0,
      axialTilts: 0, deepSights: 0, maxGrowth: 0,
    },
  } as unknown as GameState;

  it('reports the authorized public handSizes, never the fabricated zero of the sealed hand', () => {
    expect(matchReport(sealed).winnerHandSize).toBe(4);
  });

  it('falls back to the real hand on hotseat states (no handSizes field)', () => {
    const hotseat = JSON.parse(JSON.stringify(sealed)) as GameState & { handSizes?: number[] };
    delete hotseat.handSizes;
    hotseat.players[0].hand.push('scan', 'burn'); // the winner's actual final hand
    expect(matchReport(hotseat).winnerHandSize).toBe(2);
  });
});