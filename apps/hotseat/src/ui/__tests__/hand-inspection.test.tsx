/* Master 036 Stage 2 — Hand 18 + Inspection 19 adapters (docs/INTEGRATION.md step 5).
   SSR render over real engine states (this repo has no DOM test env): guards the DOM
   contract of the verbatim hand/inspection CSS families, the pure view-model builders,
   and the timing display parity with the master's card-info contract. */
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { applyCommand, CARD_INFO, createGame } from '@last-orbit/game-core';
import type { CardKind, FactionId } from '@last-orbit/game-core';
import type { ReactElement } from 'react';
import Hand from '../Hand';
import Inspection from '../Inspection';
import { commandActions, commandPicker, groupHand, timingOf, TARGETED } from '../handModel';
import { CARD_FACE } from '../visualAssets';

vi.mock('../SolarScene', () => ({ default: () => null }));
vi.mock('../../audio', () => ({ isMuted: () => true, startAudio: () => {}, toggleMuted: () => true, sfx: () => {}, LOG_SFX: {} }));
import GameView from '../GameView';

const noop = () => {};
const FACTIONS: (FactionId | null)[] = ['kitbash', 'rustborn', 'ringwall'];
const mkGame = (seed: number, playerCount = 3) =>
  createGame({ playerCount, playerNames: ['A', 'B', 'C'].slice(0, playerCount), modules: { sunFury: true, derelicts: true }, seed, factions: FACTIONS });
/** renderToString splits adjacent text nodes with <!-- --> markers — normalize for text asserts. */
const ssr = (el: ReactElement) => renderToString(el).replace(/<!-- -->/g, '');

describe('Master 036 Stage 2 — hand/inspection presentation parity', () => {
  it('timing strings byte-match the Master036 card-info contract', () => {
    expect(timingOf('rupture')).toBe('Reaction windows only');
    expect(timingOf('storm')).toBe('Reaction windows only');
    expect(timingOf('override')).toBe('Reaction windows only');
    expect(timingOf('containment')).toBe('Auto-used when you draw a ☀️');
    expect(timingOf('deflector')).toBe('Reaction only — when you are attacked');
    expect(timingOf('wind')).toBe('Bonus draw already happened');
    expect(timingOf('flyby')).toBe('Command phase');
    expect(timingOf('burn')).toBe('Command phase');
    expect(timingOf('scan')).toBe('Command phase');
    expect(timingOf('salvage')).toBe('Command phase');
    expect(timingOf('coolant')).toBe('Command phase · pairable');
    expect(timingOf('hull')).toBe('Command phase · pairable');
  });

  it('groups the authorized hand into distinct tiles with counts (master groups())', () => {
    const tiles = groupHand(['coolant', 'boarding', 'coolant', 'coolant'] as CardKind[]);
    expect(tiles.map((t) => [t.id, t.count])).toEqual([['coolant', 3], ['boarding', 1]]);
    expect(tiles[0]).toMatchObject({
      name: CARD_INFO.coolant.name,
      src: CARD_FACE.coolant,
      timing: 'Command phase · pairable',
      category: 'component',
    });
  });
});

describe('Master 036 Stage 2 — Hand 18 DOM contract', () => {
  it('renders the lo-hand rail: grouped tiles, selection, qty badge, glyphs, browse controls', () => {
    const html = ssr(<Hand hand={['coolant', 'coolant', 'boarding'] as CardKind[]} selected="coolant" />);
    expect(html).toContain('class="lo-hand"');
    expect(html).toContain('aria-label="Your authorized hand"');
    expect(html).toContain('3 cards · 2 distinct types');
    expect(html).toContain('data-browse="prev"');
    expect(html).toContain('aria-label="Browse previous cards"');
    expect(html).toContain('aria-label="Browse next cards"');
    expect(html).toContain('hand-rail');
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Scrollable card hand"');
    expect(html).toContain('data-card-id="coolant"');
    expect(html).toContain('data-card-id="boarding"');
    expect(html).toContain('aria-pressed="true"'); // the selected tile
    expect(html).toContain('aria-pressed="false"'); // the rest
    expect(html).toContain('data-single="false"'); // coolant ×2 badge
    expect(html).toContain('×2');
    expect(html).toContain('1 card'); // boarding single badge
    expect(html).toContain('Coolant Cell');
    expect(html).toContain('Boarding Party');
    expect(html).toContain('Command phase · pairable');
    expect(html).toContain('aria-label="Boarding Party, 1 card, Command phase"'); // boarding timing
    expect(html).toContain('hand-selection'); expect(html).toContain('Selected');
    expect(html).toContain('<svg'); // inline LO_GLYPHS pictogram
    expect(html).toContain('--card-accent:#c5d5df');
    expect(html).toContain('Matching Components in pairs steal'); // master hand-foot copy
  });

  it('renders the master empty-hand and unauthorized contracts', () => {
    const empty = ssr(<Hand hand={[]} />);
    expect(empty).toContain('Your hand is empty.');
    expect(empty).toContain('0 / 0');
    expect(ssr(<Hand hand={['coolant'] as CardKind[]} authorized={false} />)).toBe('');
  });
});

describe('Master 036 Stage 2 — Inspection 19 DOM contract', () => {
  const card = {
    id: 'coolant' as CardKind,
    name: CARD_INFO.coolant.name,
    category: 'component',
    blurb: CARD_INFO.coolant.blurb,
    src: CARD_FACE.coolant,
    timing: timingOf('coolant'),
  };

  it('renders the lo-inspection console: face, rules, command options, picker, status', () => {
    const html = ssr(
      <Inspection
        card={card}
        count={2}
        actions={[{ id: 'pair', label: 'Play matching pair · steal', primary: true }, { id: 'scrap', label: 'Scrap one · peek' }]}
        picker={{ title: 'Choose target:', options: [{ id: '1', label: 'Bram (5)' }] }}
        status="That command is not legal right now"
      />,
    );
    for (const s of [
      'lo-inspection',
      'Selected card / inspection',
      'Back to hand',
      'inspect-frame',
      'Coolant Cell card face',
      'inspect-copy',
      'Component', // inspect-type label
      '<h3>Coolant Cell ×2</h3>',
      '2 copies in hand',
      'Command phase · pairable',
      'Card rules',
      CARD_INFO.coolant.blurb,
      'Command options',
      'Play matching pair · steal',
      'data-tone="primary"',
      'Scrap one · peek',
      'inspect-status',
      'That command is not legal right now',
      'inspect-picker',
      'Choose target:',
      'Bram (5)',
      'data-inspect-cancel',
      'Cancel',
    ]) expect(html).toContain(s);
    expect(html).toContain('<svg'); // inline LO_GLYPHS pictogram
    expect(html).toContain('--inspect-accent:#c5d5df');
  });

  it('clears on unauthorized/empty models and renders the empty-picker contract', () => {
    expect(ssr(<Inspection authorized={false} card={card} count={2} />)).toBe('');
    expect(ssr(<Inspection card={null} count={0} />)).toBe('');
    const empty = ssr(
      <Inspection
        card={card}
        count={1}
        actions={[{ id: 'x', label: 'Not playable', disabled: true }]}
        picker={{ title: 'Salvage from discard:', options: [] }}
      />,
    );
    expect(empty).toContain('disabled=""');
    expect(empty).toContain('No options available.');
    expect(empty).toContain('Salvage from discard:');
  });
});

describe('Master 036 Stage 2 — command descriptors map onto legal engine commands', () => {
  it('mirrors the approved play set (pair / scrap / salvage / targeted / direct / unplayable)', () => {
    expect(commandActions('coolant', 1, 3)).toEqual([{ id: 'scrap', label: 'Scrap one · peek at the deck', primary: true }]);
    expect(commandActions('coolant', 2, 3)).toEqual([
      { id: 'pair', label: 'Play matching pair · steal', primary: true },
      { id: 'scrap', label: 'Scrap one · peek' },
    ]);
    expect(commandActions('salvage', 1, 0)).toEqual([{ id: 'salvage-open', label: 'Salvage from the discard →', primary: true, disabled: true }]);
    expect(commandActions('salvage', 1, 2)).toEqual([{ id: 'salvage-open', label: 'Salvage from the discard →', primary: true, disabled: false }]);
    for (const k of TARGETED) expect(commandActions(k, 1, 0)[0]).toMatchObject({ id: 'target-open', primary: true });
    expect(commandActions('burn', 1, 0)).toEqual([{ id: 'play', label: 'Play Emergency Burn', primary: true }]);
    expect(commandActions('rupture', 1, 0)).toEqual([{ id: 'unplayable', label: 'Reaction windows only', disabled: true }]);
    expect(commandActions('containment', 1, 0)).toEqual([{ id: 'unplayable', label: 'Auto-used when you draw a ☀️', disabled: true }]);
  });

  it('picker models cover the discard-salvage and target-chooser flows', () => {
    expect(commandPicker(null, { salvageOptions: [], targets: [] })).toBeNull();
    expect(commandPicker(['coolant'], { salvageOptions: [], targets: [] })).toBeNull(); // not a chooser state
    expect(commandPicker(['salvage'], { salvageOptions: ['boarding', 'burn'], targets: [] })).toEqual({
      title: 'Salvage from discard:',
      options: [{ id: 'boarding', label: 'Boarding Party' }, { id: 'burn', label: 'Emergency Burn' }],
    });
    expect(commandPicker(['tractor'], { salvageOptions: [], targets: [{ id: 2, name: 'Vesper', handCount: 4 }] })).toEqual({
      title: 'Choose target:',
      options: [{ id: '2', label: 'Vesper (4)' }],
    });
    expect(commandPicker(['hull', 'hull'], { salvageOptions: [], targets: [{ id: 1, name: 'B', handCount: 3 }] })).toEqual({
      title: 'Choose target:',
      options: [{ id: '1', label: 'B (3)' }],
    });
  });

  it('descriptor ids drive legal engine PLAY commands end-to-end (direct + targeted)', () => {
    let direct: { seed: number; kind: CardKind; active: number } | null = null;
    let targeted: { seed: number; kind: CardKind; active: number } | null = null;
    for (let seed = 1; seed < 400 && (!direct || !targeted); seed++) {
      const g = mkGame(seed);
      const hand = g.players[g.activePlayer].hand;
      if (!direct) {
        const k = hand.find((c) => CARD_INFO[c].playableInCommand && !CARD_INFO[c].pairable && !TARGETED.includes(c) && c !== 'salvage');
        if (k) direct = { seed, kind: k, active: g.activePlayer };
      }
      if (!targeted) {
        const k = hand.find((c) => TARGETED.includes(c));
        if (k) targeted = { seed, kind: k, active: g.activePlayer };
      }
    }
    expect(direct).toBeTruthy();
    expect(targeted).toBeTruthy();
    // 'play' descriptor → dispatch PLAY [kind] (adapter onAction id 'play')
    const gd = mkGame(direct!.seed);
    const resDirect = applyCommand(gd, { type: 'PLAY', player: direct!.active, cards: [direct!.kind] });
    expect(resDirect.ok).toBe(true);
    // 'target-open' descriptor → picker → dispatch PLAY [kind] target
    const gt = mkGame(targeted!.seed);
    const resTarget = applyCommand(gt, { type: 'PLAY', player: targeted!.active, cards: [targeted!.kind], target: (targeted!.active + 1) % 3 });
    expect(resTarget.ok).toBe(true);
    // and the targeted play really opens the engine's reaction window — the picker
    // hands control to the same flow the master's overlays own (Stage 3's input).
    if (resTarget.ok) expect(['reaction', 'choice', 'game_over']).toContain(resTarget.state.phase);
  });
});

describe('Master 036 Stage 2 — GameView mounts the adapters (SSR smoke)', () => {
  it('command deck renders the Hand 18 rail and no longer the stand-in viewer', () => {
    const g = mkGame(11);
    const html = ssr(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('lo-hand');
    expect(html).toContain('Your authorized hand');
    expect(html).toContain('hand-foot');
    expect(html).not.toContain('handcard'); // QA-G-013 hand stand-in is gone
    expect(html).not.toContain('COMMAND VIEW'); // the big viewer row is gone
    expect(html).not.toContain('bigslots'); // in the command view (the waiting scenario still uses its own)
    expect(html).toContain('End turn · draw'); // dock action unchanged
  });

  it('waiting captain still renders the scenario panel (unchanged surface)', () => {
    const g = mkGame(11);
    const other = (g.activePlayer + 1) % 3;
    const html = ssr(
      <GameView game={g} viewer={other} humans={[0, 1, 2]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('STANDBY'); // R1-A05: compact truthful waiting card
    expect(html).toContain('waitcard');
    expect(html).not.toContain('Your authorized hand');
  });
});
