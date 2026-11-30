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
import { Ceremony, Modals } from '../Overlays';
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
    for (const s of ['table v1', 'YOUR HAND', 'lo-hand', 'hand-tile', 'End turn · draw', 'lo-consistency logpanel', 'lo-panel-title', 'lo-log-line', 'CAPTAINS', 'SYSTEMS', 'Sun Fury', 'Your command', 'lo-hud hudstrip', 'lo-nav-shell']) {
      expect(html).toContain(s);
    }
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
    expect(html).toContain('SCENARIO');
    expect(html).toContain('is plotting a course');
    expect(html).toContain('bigcard detail scenario'); // QA-G-013: the waiting scenario is a big card
    expect(html).not.toContain('YOUR HAND');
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
      <Modals game={s} dispatch={noop} report={null} onNewGame={noop} viewer={target} humans={[0, 1, 2, 3]} />,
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
