/* Master036 Stage 9 — QA-V-074 pictogram sweep (the final registered stage).
   SSR pins for the site-by-site mapping: rendered ELEMENT pictograms are the
   approved LO-PICTOGRAM-PACK-001 glyphs (import-log #2, D-049 clearance),
   never raw emoji literals. The TEXTUAL layers stay textual by design and are
   deliberately not swept: the engine canon copy (byte-equal canon32 archive),
   help-tip hook copy, the flight-log string markers, planet symbols inside
   power sentences, and comment prose. Glyph ids are compiler-checked
   (keyof GLYPH) — an unmapped id fails typecheck, so these pins guard the
   presentation, not the mapping's existence. */
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { applyCommand, createGame, matchReport } from '@last-orbit/game-core';
import type { CardKind, FactionId, MatchReport } from '@last-orbit/game-core';

vi.mock('../SolarScene', () => ({ default: () => null }));
vi.mock('../../audio', () => ({ isMuted: () => true, startAudio: () => {}, toggleMuted: () => true, sfx: () => {}, LOG_SFX: {} }));

import GameView from '../GameView';
import { Ceremony, Modals } from '../Overlays';
import { OnlineForm, OnlineLobby } from '../../online/OnlineApp';
import type { ClientGame, SeatInfo } from '../../online/types';

const FACTIONS: (FactionId | null)[] = ['kitbash', 'rustborn', 'ringwall', null];
const noop = () => {};

/** Active captain holding a bashable Component (drives the Kit Bash chooser). */
function kitbashWithComponent() {
  for (let seed = 1; seed < 400; seed++) {
    const g = createGame({ playerCount: 4, playerNames: ['Amara', 'Bram', 'Vesper', 'Cinder'], modules: { sunFury: true, derelicts: true }, seed, factions: FACTIONS });
    const hand = g.players[g.activePlayer].hand;
    if (g.activePlayer === 0 && (hand.includes('coolant') || hand.includes('hull'))) return g;
  }
  throw new Error('no kitbash component seed');
}

/** Attack in the mover's hand + Deflector in the target's hand (drives the response row). */
function gameWithDeflectableAttack() {
  for (let seed = 1; seed < 400; seed++) {
    const g = createGame({ playerCount: 4, playerNames: ['Amara', 'Bram', 'Vesper', 'Cinder'], modules: { sunFury: true, derelicts: true }, seed });
    const hand = g.players[g.activePlayer].hand;
    const atk = (['ion_surge', 'boarding', 'tractor', 'requisition'] as const).find((c) => hand.includes(c));
    const target = (g.activePlayer + 1) % g.players.length;
    if (atk && g.players[target].hand.includes('deflector')) return { g, atk };
  }
  throw new Error('no deflectable attack seed');
}

describe('Master036 Stage 9 — QA-V-074 pictogram sweep', () => {
  it('Results 30: the victory headline carries no emoji — the hero glyph is the pictogram; export uses the approved export glyph', () => {
    const { g } = gameWithDeflectableAttack();
    const win = { ...g, winner: 0 as number | null };
    const report: MatchReport = matchReport(win);
    const html = renderToString(<Ceremony game={win} report={report} onNewGame={noop} />);
    expect(html).toContain('wins');
    expect(html).not.toContain('🏆'); // hero .vr-glyph (GLYPH.victory) already leads the plate
    expect(html).toMatch(/class="vr-glyph"[^>]*>\s*<svg/);
    expect(html).toMatch(/icon glyph[\s\S]{0,600}Export metrics JSON/); // ⬇︎ → GLYPH.export
    expect(html).not.toContain('⬇');
  });


  it('Roster debt chip: the ⏱ clock emoji becomes the approved timer glyph next to owed turns', () => {
    const { g } = gameWithDeflectableAttack();
    const mover = g.activePlayer;
    const owed = { ...g, turnsOwed: { ...g.turnsOwed, [mover]: 2 } } as ClientGame;
    const html = renderToString(
      <GameView game={owed} viewer={mover} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('aria-label="turns owed"'); // GLYPH.timer, labelled
    expect(html).not.toContain('⏱');
  });

  it('Reaction window: response buttons lead with the approved faction/action glyphs, not emoji literals', () => {
    const { g, atk } = gameWithDeflectableAttack();
    const target = (g.activePlayer + 1) % g.players.length;
    const res = applyCommand(g, { type: 'PLAY', player: g.activePlayer, cards: [atk] as CardKind[], target });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.phase).toBe('reaction');
    const html = renderToString(<Modals game={res.state} dispatch={noop} report={null} onNewGame={noop} viewer={target} humans={[0, 1, 2, 3]} />);
    expect(html).toMatch(/data-action="DEFLECT"[\s\S]{0,200}icon glyph/); // ↪️ → GLYPH.deflector
    expect(html).toMatch(/icon glyph[\s\S]{0,700}Override — /); // 📡 → GLYPH.network
    expect(html).not.toContain('↪️ Deflect —');
    expect(html).not.toContain('📡 Override');
  });

  it('Table roster + power choosers: no 💤 / 📡-armed text markers; bash buttons show card glyphs, not engine emoji', () => {
    const g = kitbashWithComponent();
    const html = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).not.toContain('💤');
    expect(html).not.toContain('📡 armed');
    expect(html).toMatch(/icon glyph[\s\S]{0,700}(Coolant Cell|Hull Plating)/); // CARD_INFO.emoji → GLYPH[k]
  });

  it('Online lobby (Lobby 31): host/join tabs, back link and seat status chips all use approved glyphs', () => {
    const form = renderToString(
      <OnlineForm
        name="Amara" onName={noop as (v: string) => void}
        endpoint="ws://localhost:2567" onEndpoint={noop as (v: string) => void}
        hosting onHosting={noop as (v: boolean) => void}
        joinCode="" onJoinCode={noop as (v: string) => void}
        playerCount={4} humanSeats={4}
        onPlayerCount={noop as (n: number) => void} onHumanSeats={noop as (n: number) => void}
        factions={FACTIONS} onFaction={noop as (i: number, f: FactionId | null) => void}
        busy={false} error={null}
        onConnect={noop} onExit={noop}
        muted onSound={noop}
      />,
    );
    expect(form).toContain('Host a table');
    expect(form).toMatch(/icon glyph[\s\S]{0,600}Host a table/); // 🏠 → GLYPH.host
    expect(form).toMatch(/icon glyph[\s\S]{0,600}Join with a code/); // 🎫 → GLYPH.join
    expect(form).toMatch(/icon glyph[\s\S]{0,600}Back to local modes/); // ← → GLYPH.back
    expect(form).not.toContain('🏠');
    expect(form).not.toContain('🎫');
    expect(form).not.toContain('←');

    const seats: SeatInfo[] = [
      { seat: 0, name: 'Amara', kind: 'human', connected: true, faction: 'kitbash' },
      { seat: 1, name: 'Vector', kind: 'bot', connected: true, faction: null },
      { seat: 2, name: '', kind: 'open', connected: false, faction: null },
    ];
    const lobby = renderToString(
      <OnlineLobby
        roomId="ABCD" seats={seats} mySeat={0}
        error={null} starting={false}
        copyState="idle" onCopy={noop}
        onStart={noop} onLeave={noop}
        muted onSound={noop}
      />,
    );
    expect(lobby).toMatch(/icon glyph[\s\S]{0,700}connected</); // 🌐 → GLYPH.network
    expect(lobby).toMatch(/icon glyph[\s\S]{0,700} AI</); // 🤖 → GLYPH.bot
    expect(lobby).not.toContain('🌐');
    expect(lobby).not.toContain('🤖');
    expect(lobby).toContain('Copy code'); // textual clipboard feedback stays (Stage 6 contract)
  });
});
