/**
 * Online client unit tests (P4 item 2): the net wrapper's protocol contract
 * (message routing, command wrapping, drop detection) and the view helpers
 * that keep the hotseat UI honest about hidden information.
 */
import { describe, it, expect, vi } from 'vitest';
import { createGame } from '@last-orbit/game-core';
import { OnlineConn, describeNetError, initialEndpointFrom, type RoomLike } from '../net';
import { deckSize, handSize } from '../types';

/** A StubRoom records sends and lets tests fire server messages / leave codes. */
interface StubRoom extends RoomLike {
  sent: [string, unknown][];
  emit(type: string, msg: unknown): void;
  drop(code: number): void;
}

function stubRoom(code = 'R0', reconnectionToken?: string): StubRoom {
  const sent: [string, unknown][] = [];
  const msgs = new Map<string, (m: unknown) => void>();
  const leaves: ((code: number) => void)[] = [];
  return {
    roomId: code,
    reconnectionToken,
    send: (type, message) => { sent.push([type, message]); },
    onMessage: (type, cb) => { msgs.set(type, cb); },
    onLeave: (cb) => { leaves.push(cb); },
    leave: () => { /* recorded via leave() on the conn */ },
    emit: (type, msg) => { msgs.get(type)?.(msg); },
    drop: (code) => { for (const cb of leaves) cb(code); },
    sent,
  };
}

describe('OnlineConn (protocol wiring)', () => {
  it('wraps commands and start requests in the wire format', () => {
    const conn = new OnlineConn();
    const room = stubRoom();
    conn.attach(room);
    conn.sendCommand({ type: 'END_TURN_DRAW', player: 2 });
    conn.startMatch(); // no seed travels — the server deals its own galaxy (D-043)
    expect(room.sent).toEqual([
      ['command', { cmd: { type: 'END_TURN_DRAW', player: 2 } }],
      ['start', {}],
    ]);
  });

  it('routes welcome/seats/state/reject/autopilot to their handlers', () => {
    const conn = new OnlineConn();
    const room = stubRoom();
    const welcome = vi.fn();
    const seats = vi.fn();
    const state = vi.fn();
    const reject = vi.fn();
    const autopilot = vi.fn();
    Object.assign(conn.handlers, { welcome, seats, state, reject, autopilot });
    conn.attach(room);

    room.emit('welcome', { seat: 1, started: false });
    room.emit('seats', { seats: [], started: true });
    room.emit('state', { version: 3 });
    room.emit('reject', { error: 'no live match' });
    room.emit('autopilot', { seat: 0, command: 'PASS' });

    expect(welcome).toHaveBeenCalledWith({ seat: 1, started: false });
    expect(seats).toHaveBeenCalledWith({ seats: [], started: true });
    expect(state).toHaveBeenCalledWith({ version: 3 });
    expect(reject).toHaveBeenCalledWith({ error: 'no live match' });
    expect(autopilot).toHaveBeenCalledWith({ seat: 0, command: 'PASS' });
  });

  it('reports non-consented drops and stops routing after leave()', () => {
    const conn = new OnlineConn();
    const room = stubRoom();
    const dropped = vi.fn();
    const state = vi.fn();
    Object.assign(conn.handlers, { dropped, state });
    conn.attach(room);

    room.drop(1006); // abnormal closure → we were cut off
    expect(dropped).toHaveBeenCalledTimes(1);

    conn.leave();
    room.emit('state', { version: 9 }); // stale events from the dead room
    room.drop(1001);
    expect(state).not.toHaveBeenCalled();
    expect(dropped).toHaveBeenCalledTimes(1);
  });
});

describe('describeNetError (connection failures)', () => {
  it('translates browser fetch failures into the server-not-running hint', () => {
    for (const msg of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
      const out = describeNetError(new TypeError(msg), 'ws://localhost:2567');
      expect(out).toContain('ws://localhost:2567');
      expect(out).toContain('npm run dev:server');
    }
  });

  it('passes server-side refusals through untouched', () => {
    const refusal = 'matchmake failed: room "ABCD" not found';
    expect(describeNetError(new Error(refusal), 'ws://localhost:2567')).toBe(refusal);
  });
});

describe('initialEndpointFrom (share-link server bootstrap)', () => {
  it('a ?server= URL param wins and asks to be remembered', () => {
    const boot = initialEndpointFrom('?server=wss%3A%2F%2Fplay.lastorbit.example', 'ws://old:2567', 'ws://localhost:2567');
    expect(boot).toEqual({ endpoint: 'wss://play.lastorbit.example', remember: true });
  });

  it('without a param the remembered address is used (and not re-stored)', () => {
    const boot = initialEndpointFrom('', 'wss://play.lastorbit.example', 'ws://localhost:2567');
    expect(boot).toEqual({ endpoint: 'wss://play.lastorbit.example', remember: false });
  });

  it('nothing set → the local dev default', () => {
    expect(initialEndpointFrom('', null, 'ws://localhost:2567')).toEqual({
      endpoint: 'ws://localhost:2567',
      remember: false,
    });
  });
});

describe('view helpers (hidden information)', () => {
  const g = createGame({ playerCount: 2, modules: { sunFury: false, derelicts: false }, seed: 7 });

  it('falls back to real hands/deck for a local GameState', () => {
    expect(handSize(g, 0)).toBe(g.players[0].hand.length);
    expect(deckSize(g)).toBe(g.deck.length);
  });

  it('reads handSizes/deckSize for an online snapshot (other hands are [])', () => {
    const online = {
      ...g,
      players: g.players.map((p, i) => (i === 1 ? { ...p, hand: [] } : p)),
      handSizes: g.players.map((p) => p.hand.length),
      deck: [],
      deckSize: g.deck.length,
      seat: 0,
      version: 1,
    };
    expect(online.players[1].hand).toEqual([]); // sealed on the wire
    expect(handSize(online, 1)).toBe(g.players[1].hand.length); // …but sized
    expect(deckSize(online)).toBe(g.deck.length);
  });
});

describe('QA-V-072 — explicit join routing at the GAME boundary', () => {
  it('a blank room code is refused before any room resolution (never degrades to host creation)', async () => {
    const conn = new OnlineConn();
    await expect(conn.connect({ endpoint: 'ws://localhost:2567', name: 'A', roomCode: '   ' }))
      .rejects.toThrow(/empty room code/i);
  });

  it('a present room code still routes to joinById (the guard only fires on blanks)', async () => {
    const conn = new OnlineConn();
    // Unreachable endpoint on purpose: the failure must be a network failure,
    // NOT the QA-V-072 boundary error — proving the code reached the join path.
    const err = await conn
      .connect({ endpoint: 'ws://127.0.0.1:1', name: 'A', roomCode: 'ABCD' })
      .then(() => { throw new Error('connect should not resolve against a dead endpoint'); }, (e: unknown) => e);
    expect(String((err as Error)?.message ?? err)).not.toMatch(/empty room code/i);
  });
});