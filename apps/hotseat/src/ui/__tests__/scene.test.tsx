/* Master036 Stage 8 — Scene 20 + Motion 21 + Reveal 22 wiring (QA-V-061).
   SSR pins for the scene host, the fail-closed reveal predicate, the real scene
   settings surface and the backdrop exclusivity (plate XOR legacy — never stacked).
   The battery runs in the node environment (no localStorage), so GameView's initial
   preferences are controlled at the scenePrefs module boundary. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, matchReport } from '@last-orbit/game-core';
import type { MatchReport } from '@last-orbit/game-core';

const prefsOverride = vi.hoisted(() => ({ current: null as import('../scenePrefs').ScenePrefs | null }));
vi.mock('../scenePrefs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../scenePrefs')>();
  return {
    ...actual,
    loadScenePrefs: () => prefsOverride.current ?? actual.loadScenePrefs(),
  };
});
vi.mock('../SolarScene', () => ({ default: () => null }));
vi.mock('../../audio', () => ({ isMuted: () => true, startAudio: () => {}, toggleMuted: () => true, sfx: () => {}, LOG_SFX: {} }));

import GameView from '../GameView';
import SceneBackdrop, { REVEAL_FACTS, revealEligible, type RevealFacts } from '../SceneBackdrop';
import SceneSettings from '../SceneSettings';
import { DEFAULT_SCENE_PREFS, loadScenePrefs } from '../scenePrefs';

const noop = () => {};

afterEach(() => { prefsOverride.current = null; });

function seatedGame() {
  for (let seed = 1; seed < 400; seed++) {
    const g = createGame({ playerCount: 4, playerNames: ['Amara', 'Bram', 'Vesper', 'Cinder'], modules: { sunFury: true, derelicts: true }, seed });
    if (g.players[g.activePlayer].hand.length > 0) return g;
  }
  throw new Error('no seed with a starting hand');
}

describe('Master036 Stage 8 — Reveal 22 predicate (fail-closed)', () => {
  const allTrue = (): RevealFacts => ({
    enabled: true, seated: true, connected: true, otherCaptainCommand: true,
    noPendingAction: true, noRequiredDecision: true, noOverlay: true,
    noPrivateHandoff: true, noLocalAction: true, noOwnDeadline: true,
  });

  it('passes only when all ten facts are literally true', () => {
    expect(revealEligible(allTrue())).toBe(true);
    for (const f of ['enabled', ...REVEAL_FACTS] as const) {
      expect(revealEligible({ ...allTrue(), [f]: false })).toBe(false);
    }
  });

  it('denies null/absent/partial states — any unknown fact denies', () => {
    expect(revealEligible(null)).toBe(false);
    expect(revealEligible(undefined)).toBe(false);
    expect(revealEligible({} as Partial<RevealFacts>)).toBe(false);
    const { noOverlay, ...partial } = allTrue();
    expect(partial).not.toHaveProperty('noOverlay');
    expect(revealEligible(partial)).toBe(false); // one missing fact → deny
    expect(REVEAL_FACTS).toHaveLength(9); // enabled + nine = the contract's ten true flags
  });
});

describe('Master036 Stage 8 — Scene 20 host wiring', () => {
  it('mounts the plate host around the whole table (picture art, drift layers, scrim, HUD gap)', () => {
    const g = seatedGame();
    const html = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    for (const s of [
      'lo-scene-host', 'data-scenic="normal"', 'lo-scene', 'aria-hidden="true"',
      '<picture>', 'LO-GAMEPLAY-SCENE-020.webp', 'LO-GAMEPLAY-SCENE-020-compact.webp',
      'max-resolution: 1.5dppx', // compact art selects at ≤760px & ≤1.5dppx
      'lo-motion-far', 'lo-motion-near', 'lo-motion-glow', 'lo-scene-scrim',
      'data-motion="economy"', // Motion 21 controller default
      'data-paused="false"',
      'scene-space', // the non-interactive HUD gap exists from the first plate frame
      'data-view="command"', // hudstrip mirrors the header context (reveal.css key)
      'data-action="scene"', // real settings entry on the header row
      'lo-scenesettings', // the preferences dialog is part of the table surface (closed)
    ]) {
      expect(html).toContain(s);
    }
    expect(html).not.toContain('class="solar'); // legacy engine is not mounted alongside
  });

  it('legacy backdrop selection renders the pre-Stage-8 DOM (no host, no gap) and keeps the way back', () => {
    prefsOverride.current = { ...DEFAULT_SCENE_PREFS, backdrop: 'legacy' };
    const g = seatedGame();
    const html = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('table v1');
    expect(html).not.toContain('lo-scene-host');
    expect(html).not.toContain('scene-space');
    // the Scene utility stays mounted in legacy mode — it is the only path back to the
    // plate (the dialog keeps the backdrop chooser live, motion controls disabled)
    expect(html).toContain('data-action="scene"');
    expect(html).toContain('lo-scenesettings');
    expect(html).toContain('Living solar system');
  });

  it('grows the HUD gap only while Reveal 22 waits on OTHER captains (ten facts true)', () => {
    prefsOverride.current = { ...DEFAULT_SCENE_PREFS, scenic: true };
    const g = seatedGame();
    const other = (g.activePlayer + 1) % g.players.length;
    const html = renderToString(
      <GameView game={g} viewer={other} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html).toContain('data-view="waiting"');
    expect(html).toContain('data-scenic="waiting"');
    // the active captain's own view stays compact — the gate needs otherCaptainCommand
    const mine = renderToString(
      <GameView game={g} viewer={g.activePlayer} humans={[0, 1, 2, 3]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(mine).toContain('data-scenic="normal"');
  });

  it('keeps the gaps compact while any authorized fact denies (overlay / privacy / offline / report)', () => {
    prefsOverride.current = { ...DEFAULT_SCENE_PREFS, scenic: true };
    const g = seatedGame();
    const other = (g.activePlayer + 1) % g.players.length;
    const base = { game: g, viewer: other, humans: [0, 1, 2, 3], dispatch: noop, error: null as string | null, report: null as MatchReport | null, onNewGame: noop };
    // draw-reveal overlay up (drawer-only) — noOverlay denies
    expect(renderToString(<GameView {...base} blocked />)).toContain('data-scenic="normal"');
    // pass-and-play handoff wall up — noPrivateHandoff denies + drift suspends
    const gated = renderToString(<GameView {...base} privacy />);
    expect(gated).toContain('data-privacy="true"');
    expect(gated).toContain('data-paused="true"');
    expect(gated).toContain('data-scenic="normal"');
    // online link down (reconnect window) — connected denies
    expect(renderToString(<GameView {...base} connected={false} />)).toContain('data-scenic="normal"');
    // results ceremony up — noOverlay denies
    expect(renderToString(<GameView {...base} report={matchReport(g)} />)).toContain('data-scenic="normal"');
    // scenic off (the default) — enabled denies
    prefsOverride.current = null;
    expect(renderToString(<GameView {...base} />)).toContain('data-scenic="normal"');
  });
});

describe('Master036 Stage 8 — Motion 21 + settings surface', () => {
  it('SceneBackdrop renders the authorized facts verbatim (privacy suspends, mode passes through)', () => {
    const html = renderToString(
      <SceneBackdrop privacy scenic={false} mode="cinematic" paused={false}><div>table</div></SceneBackdrop>,
    );
    expect(html).toContain('data-privacy="true"');
    expect(html).toContain('data-motion="cinematic"');
    expect(html).toContain('data-paused="true"'); // privacy suspends the drift
  });

  it('SceneSettings exposes the real controls with pressed states (scenic OFF by default)', () => {
    const html = renderToString(
      <SceneSettings open={false} prefs={DEFAULT_SCENE_PREFS} onChange={noop} onClose={noop} />,
    );
    for (const s of ['lo-scenesettings', 'Scene &amp; motion', 'Cinematic plate', 'Living solar system', 'Cinematic', 'Economy', 'Static', 'Pause background', 'Scenic waiting gaps']) {
      expect(html).toContain(s);
    }
    // backdrop plate + motion economy pressed; pause and scenic unpressed (defaults)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
  });

  it('loadScenePrefs is fail-closed (node env: no storage → contract defaults)', () => {
    expect(loadScenePrefs()).toEqual(DEFAULT_SCENE_PREFS);
    expect(DEFAULT_SCENE_PREFS.scenic).toBe(false); // reveal-contract recommendedDefault
    expect(DEFAULT_SCENE_PREFS.motion).toBe('economy'); // Motion 21 controller default
  });
});