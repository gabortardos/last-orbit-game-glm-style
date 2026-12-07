/* V1 deck render smoke test — mounts the real components with real engine state (SSR, no DOM).
   Guards the QA-V-041/QA-V-044 port against runtime exceptions in every table phase. */
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { applyCommand, createGame, matchReport } from '@last-orbit/game-core';
import type { FactionId, MatchReport } from '@last-orbit/game-core';

vi.mock('../SolarScene', () => ({ default: () => null }));
vi.mock('../../audio', () => ({ isMuted: () => true, startAudio: () => {}, toggleMuted: () => true, sfx: () => {}, LOG_SFX: {} }));

import GameView from '../GameView';
import Setup from '../Setup';
import { Ceremony, Modals, ReactionOverlay } from '../Overlays';
import type { ClientGame } from '../../online/types';

const FACTIONS: (FactionId | null)[] = ['kitbash', 'rustborn', 'ringwall', null];
const noop = () => {};

function gameWithAttack() {
  for (let seed = 1; seed < 400; seed++) {
    const g = createGame({ playerCount: 4, playerNames: ['Amara', 'Bram', 'Vesper', 'Cinder'], modules: { sunFury: true, derelicts: true }, seed, factions: FACTIONS });
    const hand = g.players[g.activePlayer].hand;
    const atk = (['ion_surge', 'boarding', 'tractor', 'requisition'] as const).find((c) => hand.includes(c));
    if (atk) return { g, atk };
  }
  throw new Error('no attack seed found');
}

describe('V1 deck (approved design port)', () => {
  it('renders the command deck for the active captain', () => {
    const { g } = gameWithAttack();
    const html = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    for (const s of ['table v1', 'YOUR HAND', 'lo-hand', 'hand-tile', 'End turn · draw', 'lo-consistency logpanel', 'lo-panel-title', 'lo-log-line', 'CAPTAINS', 'Sun Fury', 'Your command', 'lo-hud hudstrip', 'lo-nav-shell']) {
      expect(html).toContain(s);
    }
    // R1-A01: the duplicated sidebar systems panel and the floating corner
    // reference pair are gone (HUD carries the public metrics; header owns the
    // D-023 reference controls; the Sun Fury depth rule lives in the HUD tip).
    expect(html).not.toContain('SYSTEMS');
    expect(html).not.toContain('statgrid');
    expect(html).not.toContain('cornerctl');
    expect(html).toContain('About Sun Fury');
    expect(html).toContain('LO-CAPT-EARTH-AVATAR-V1.webp'); // fleet captain avatar in the rail
    expect(html).toContain('<svg'); // approved glyphs inline
    // Master 036 Stage 2: Hand 18 rail + Inspection 19 replaced the QA-G-013 stand-in
    for (const s of ['Your authorized hand', 'hand-rail', 'hand-foot', 'lo-nav-shell']) {
      expect(html).toContain(s);
    }
    expect(html).not.toContain('handcard'); // the hand stand-in is gone
    expect(html).not.toContain('bigslots'); // the command-view big viewer is gone
    expect(html).not.toContain('seldetail'); // the cramped select-detail is gone
  });

  it('renders the scenario panel for a waiting captain', () => {
    const { g } = gameWithAttack();
    const other = (g.activePlayer + 1) % g.players.length;
    const html = renderToString(
      <GameView game={g} viewer={other} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('STANDBY'); // R1-A05: compact truthful waiting card
    expect(html).toContain('is plotting a course');
    expect(html).not.toContain('bigslot'); // ghost slots removed (QA-V-084)
    expect(html).not.toContain('YOUR HAND'); // hand hidden for the waiting captain
  });

  it('renders the reaction window in the approved frame', () => {
    const { g, atk } = gameWithAttack();
    const target = (g.activePlayer + 1) % g.players.length;
    const res = applyCommand(g, { type: 'PLAY', player: g.activePlayer, cards: [atk], target });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const s = res.state;
    expect(s.phase).toBe('reaction');
    const html = renderToString(
      <ReactionOverlay game={s} dispatch={noop} viewer={target} humans={[0, 1, 2, 3]} />,
    );
    for (const c of ['lo-reaction', 'rx-outcome', 'rx-row', 'Override', 'Let it happen']) {
      expect(html).toContain(c);
    }
  });

  it('renders the ending ceremony for both outcomes (QA-G-013)', () => {
    const { g } = gameWithAttack();
    const report: MatchReport = matchReport(g);
    // Defeat: nobody wins → the muted, non-gold variant
    const defeat = renderToString(<Ceremony game={g} report={report} onNewGame={noop} />);
    for (const s of ['lo-victory vr-defeat', 'vr-tow', 'No flagship came home', 'vr-metric', 'vr-note', 'Export metrics JSON']) {
      expect(defeat).toContain(s);
    }
    // Victory: seat 0 (Kit Bash) wins → full-art result portrait + serif headline
    const win = { ...g, winner: 0 as number | null };
    const victory = renderToString(<Ceremony game={win} report={report} onNewGame={noop} />);
    for (const s of ['vr-portrait', 'vr-identity', 'wins', 'the Grand Solar Rally', 'Match report', 'vr-metric']) {
      expect(victory).toContain(s);
    }
  });

  it('Results 30 Stage 5: viewer-aware Victory/Defeat + authorized public handSizes (QA-V-070)', () => {
    const { g } = gameWithAttack();
    const win = { ...g, winner: 0 as number | null };
    // Sealed online snapshot: hands purged client-side, authorized public handSizes aboard.
    const sealed: ClientGame = {
      ...win,
      players: win.players.map((p) => ({ ...p, hand: [] })),
      handSizes: [4, 2, 3, 1],
    };
    const report = matchReport(sealed);
    // Shared hotseat screen (no viewer) keeps the group Victory celebration and
    // reports the authorized public handSizes — never the fabricated zero.
    const group = renderToString(<Ceremony game={sealed} report={report} onNewGame={noop} />);
    for (const s of ['<td>4</td>', '<td>2</td>', '<td>3</td>', '<td>1</td>', '4 cards']) {
      expect(group).toContain(s);
    }
    expect(group).toContain('LO-ENV-EARTH-BACKGROUND-V1.webp'); // winner homeworld backdrop
    // Known non-winner seat → the Defeat variant: muted tone, tow line, neutral
    // classic-solar plate — and the champion is still the winner.
    const lost = renderToString(<Ceremony game={sealed} report={report} onNewGame={noop} viewer={1} />);
    for (const s of ['lo-victory vr-defeat', '<h1>Defeat</h1>', 'Bram', 'wins the Grand Solar Rally!', 'Tow service dispatched', 'LO-UI-MENU-BG-002.webp']) {
      expect(lost).toContain(s);
    }
    expect(lost).toContain('Amara'); // champion identity stays the winner
    expect(lost).not.toContain('LO-ENV-EARTH-BACKGROUND-V1.webp');
    // The winner's own seat still gets the Victory presentation.
    const own = renderToString(<Ceremony game={sealed} report={report} onNewGame={noop} viewer={0} />);
    expect(own).toContain('wins');
    expect(own).not.toContain('Tow service dispatched');
  });

  it('renders the hero menu and the table setup', () => {
    const hero = renderToString(<Setup onStart={noop} onOnline={noop} />);
    for (const s of ['screen hero v1', 'LO-UI-MENU-BG-002.webp', 'mode primary', 'Solo vs AI', 'Pass-and-play', 'Online', 'PREMIUM CLASSIC / RELEASE 1', 'starfield', 'lo-nav-shell', 'LO-BRAND-METALLIC-WORDMARK-013', 'hero-title']) {
      expect(hero).toContain(s);
    }
  });
});

// ---- Master036 Stage 6 — Lobby 31: the online pre-game surfaces on the lb-* family ----

import { OnlineForm, OnlineLobby, OnlineSpectating, OnlineLost } from '../../online/OnlineApp';
import type { SeatInfo } from '../../online/types';

const ROSTER: SeatInfo[] = [
  { seat: 0, kind: 'human', connected: true, name: 'Amara', faction: 'kitbash' },
  { seat: 1, kind: 'human', connected: false, name: 'Bram', faction: null },
  { seat: 2, kind: 'bot', connected: true, name: 'Vesper', faction: 'ringwall' },
  { seat: 3, kind: 'open', connected: false, name: '', faction: null },
];

const formProps = (hosting: boolean) => ({
  name: 'Amara', onName: noop,
  endpoint: 'ws://localhost:2567', onEndpoint: noop,
  hosting, onHosting: noop,
  joinCode: hosting ? '' : 'ABC123', onJoinCode: noop,
  playerCount: 4, humanSeats: 4, onPlayerCount: noop, onHumanSeats: noop,
  factions: [null, null, null, null] as (FactionId | null)[], onFaction: noop,
  busy: false, error: null,
  onConnect: noop, onExit: noop,
  muted: false, onSound: noop,
});

describe('Master036 Stage 6 — Lobby 31 (online pre-game on the lb-* family)', () => {
  it('form (host): approved shell, brand art, explicit host/join tabs, fleet editor — and no seed or module selector', () => {
    const html = renderToString(<OnlineForm {...formProps(true)} />);
    for (const s of ['lb-shell', 'lb-back', 'LO-UI-MENU-BG-002.webp', 'lb-brand', 'LO-BRAND-11-LOCKUP-HORIZONTAL-LIGHT.svg', 'lb-heading', 'lb-kicker', 'lb-grid', 'lb-panel', 'lb-field', 'lb-tabs', 'aria-pressed="true"', 'Host a table', 'lb-fleet', 'lb-form-actions', 'Open the table', 'lo-btn']) {
      expect(html).toContain(s);
    }
    expect(html).not.toMatch(/seed/i); // D-043: the server owns the galaxy seed — never shown online
    expect(html).not.toContain('module'); // no online module selector either
  });

  it('form (join): join tab pressed, room code field, blank-guard note, no fleet editor', () => {
    const html = renderToString(<OnlineForm {...formProps(false)} />);
    expect(html).toContain('aria-pressed="true"'); // exactly one tab pressed
    expect(html).toContain('Join with a code');
    expect(html).toContain('lo-code');
    expect(html).toContain('a blank code is refused');
    expect(html).not.toContain('lb-fleet');
  });

  it('lobby (host): room code strip, real roster statuses, start locked while pending', () => {
    const idle = renderToString(
      <OnlineLobby roomId="K7Q2" seats={ROSTER} mySeat={0} error={null} starting={false}
        copyState="idle" onCopy={noop} onStart={noop} onLeave={noop} muted={false} onSound={noop} />,
    );
    for (const s of ['lb-code', 'K7Q2', 'Copy code', 'lb-seat', 'data-status="connected"', 'data-status="offline"', 'data-status="bot"', 'data-status="open"', 'Host controls', 'Begin the Rally — empty seats become AI', 'LO-CAPT-EARTH-AVATAR-V1.webp', 'Earth', 'Saturn']) {
      expect(idle).toContain(s);
    }
    expect(idle).not.toContain('disabled'); // idle start is unlocked
    const pending = renderToString(
      <OnlineLobby roomId="K7Q2" seats={ROSTER} mySeat={0} error={null} starting={true}
        copyState="idle" onCopy={noop} onStart={noop} onLeave={noop} muted={false} onSound={noop} />,
    );
    expect(pending).toContain('Beginning the rally…');
    expect(pending).toContain('disabled'); // requestKey rule: locked until completion/rejection
  });

  it('lobby (non-host): waiting note, no host controls; copy failure reports the actual result', () => {
    const html = renderToString(
      <OnlineLobby roomId="K7Q2" seats={ROSTER} mySeat={null} error={null} starting={false}
        copyState="fail" onCopy={noop} onStart={noop} onLeave={noop} muted={false} onSound={noop} />,
    );
    expect(html).toContain('Waiting for the host to begin');
    expect(html).not.toContain('Begin the Rally');
    expect(html).toContain('Copy failed — select it manually'); // GAME reports the actual clipboard result
  });

  it('spectating: roster-only shell with the Derelict-UX note', () => {
    const html = renderToString(<OnlineSpectating seats={ROSTER} onLeave={noop} muted={false} onSound={noop} />);
    for (const s of ['lb-shell', 'Spectating', 'Derelict UX', 'lb-seat']) {
      expect(html).toContain(s);
    }
  });

  it('lost: reconnect offer (busy-locked) + menu exit on the approved shell', () => {
    const idle = renderToString(<OnlineLost busy={false} error={null} onRejoin={noop} onExit={noop} muted={false} onSound={noop} />);
    expect(idle).toContain('Reconnect to my seat');
    expect(idle).toContain('Back to the menu');
    const busy = renderToString(<OnlineLost busy={true} error="server unreachable" onRejoin={noop} onExit={noop} muted={false} onSound={noop} />);
    expect(busy).toContain('Reconnecting…');
    expect(busy).toContain('disabled');
    expect(busy).toContain('lb-error');
  });
});

// ---- R1 — Stable Gameplay Shell (contracts/r1-stable-gameplay-shell.json) ----
// Markup pins for the shell restructure: root facts, persistent command dock,
// mobile workspace tabs, and the waiting variant (hand hidden, dock disabled).

describe('R1 stable gameplay shell (contract gates A01–A08)', () => {
  it('command deck: shell root facts, persistent dock with the End action, workspace tabs', () => {
    const { g } = gameWithAttack();
    const html = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    for (const s of [
      'table v1 lo-controls r1', // shell class on the root
      'data-phase="command"', // phase carried on the root for scoped CSS
      'data-tab="hand"', // mobile tab state on the root (Action default)
      'lo-tabs', // workspace tab nav present in the DOM
      'aria-pressed="true"', // Action tab active
      'lo-dock', // persistent command dock row
      'data-dock="end"', // primary End action hook
      '>End turn · draw</button>', // dock owns the draw-to-end action
      'your command', // dock label replaces the old actionbar copy
      'lo-log-scroll', // log has its own contained scroll box
    ]) {
      expect(html).toContain(s);
    }
    expect(html).not.toContain('actionbar'); // the in-panel actionbar is gone
  });

  it('R1-A04: hand and inspection mount as the replacement-view swap', () => {
    const { g } = gameWithAttack();
    const html = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('lo-swap');
    expect(html).toContain('data-pane="hand"');
    expect(html).toContain('data-pane="inspect"');
    expect(html).toContain('data-show="hand"'); // default: the hand is visible
    expect(html).toMatch(/data-pane="inspect" hidden=""/); // inspect pane starts hidden (SSR boolean attr)
    // both panes stay mounted so rail scroll state survives the round trip
    expect(html).toContain('Your authorized hand');
  });

  it('R1-A05: no unrelated waiting panel during a reaction window', () => {
    const { g, atk } = gameWithAttack();
    const target = (g.activePlayer + 1) % g.players.length;
    const res = applyCommand(g, { type: 'PLAY', player: g.activePlayer, cards: [atk], target });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const html = renderToString(
      <GameView game={res.state} viewer={target} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    // R1-W03 (third owner playtest): the real event renders inside .main — the
    // reaction section sits between the captains rail and the flight log column.
    expect(html).toMatch(/<main class="main">[\s\S]*?<section class="lo-reaction"[\s\S]*?<\/main>/);
    expect(html).toContain('rx-outcome'); // provisional outcome travels with the event
    expect(html).toContain('data-action="HAND"'); // intentional secondary hand access
    // the placeholder the owner's screenshots showed is gone
    expect(html).not.toContain('The active decision is open below.');
    expect(html).not.toContain('is plotting a course'); // the waiting scenario text must not show mid-reaction
    expect(html).not.toContain('STANDBY');
  });

  it('waiting captain: dock disabled, compact standby card, no hand rail', () => {
    const { g } = gameWithAttack();
    const other = (g.activePlayer + 1) % g.players.length;
    const html = renderToString(
      <GameView game={g} viewer={other} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('data-phase="waiting"');
    expect(html).toContain('STANDBY'); // R1-A05: compact truthful waiting card
    expect(html).not.toContain('bigslot'); // ghost slots removed
    expect(html).not.toContain('YOUR HAND'); // hand hidden for the waiting captain
    expect(html).toMatch(/data-dock="end" disabled/); // End action visible but disabled while waiting
  });
});
