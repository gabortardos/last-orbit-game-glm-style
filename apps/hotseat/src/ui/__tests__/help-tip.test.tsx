/* Master 036 Stage 4 — Help 28 (QA-V-069) + native-title migration.
   SSR render over real engine states (this repo has no DOM test env): guards the
   dedicated-trigger DOM contract, the typed authorized descriptor map (plain
   text, ≤140/≤650), and the disappearance of native `title` attributes from the
   game surface. Live tip behavior (pin, Escape/outside close, popover state,
   privacy purge) is covered on the production build by e2e/help.spec.ts. */
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { createGame } from '@last-orbit/game-core';
import type { FactionId } from '@last-orbit/game-core';
import { mountHelp } from '../visual/helpRuntime';
import {
  DEEP_SIGHT_HELP, ENDPOINT_HELP, FACTION_POWER_TIP, HELP_LIMITS, REACTION_HELP,
  isValidHelpDescriptor, kitBashHelp, overrideHelp, redirectHelp, salvageRunHelp,
} from '../helpTexts';
import HelpTip from '../Help';
import GameView from '../GameView';
import { FACTION_LABEL } from '../factions';

vi.mock('../SolarScene', () => ({ default: () => null }));
vi.mock('../../audio', () => ({ isMuted: () => true, startAudio: () => {}, toggleMuted: () => true, sfx: () => {}, LOG_SFX: {} }));

const FACTIONS: (FactionId | null)[] = ['kitbash', 'rustborn', 'ringwall'];
const mkGame = () =>
  createGame({ playerCount: 3, playerNames: ['A', 'B', 'C'], modules: { sunFury: true, derelicts: true }, seed: 7, factions: FACTIONS });
const noop = () => {};
/** renderToString splits adjacent text nodes with <!-- --> markers — normalize for text asserts. */
const ssr = (el: ReactElement) => renderToString(el).replace(/<!-- -->/g, '');

const ALL_DESCRIPTORS = [
  ...Object.values(REACTION_HELP),
  ...Object.values(FACTION_POWER_TIP),
  DEEP_SIGHT_HELP,
  ENDPOINT_HELP,
  overrideHelp(true, false),
  overrideHelp(true, true),
  overrideHelp(false, false),
  redirectHelp('Vesta', 'tilt'),
  redirectHelp('Vesta', 'grow'),
  redirectHelp('Vesta', 'plain'),
  salvageRunHelp('salvage'),
  kitBashHelp('coolant'),
];

describe('Master 036 Stage 4 — Help 28 authorized descriptor map', () => {
  it('every migrated descriptor satisfies the Help 28 input contract (plain text, ≤140/≤650)', () => {
    for (const d of ALL_DESCRIPTORS) {
      expect(isValidHelpDescriptor(d), JSON.stringify(d.title)).toBe(true);
      expect(d.title.includes('<') || d.body.includes('<'), JSON.stringify(d.title)).toBe(false);
    }
  });

  it('isValidHelpDescriptor rejects oversize, empty and non-plain-text descriptors', () => {
    expect(isValidHelpDescriptor({ title: 'T', body: 'B' })).toBe(true);
    expect(isValidHelpDescriptor({ title: 'x'.repeat(HELP_LIMITS.title + 1), body: 'B' })).toBe(false);
    expect(isValidHelpDescriptor({ title: 'T', body: 'x'.repeat(HELP_LIMITS.body + 1) })).toBe(false);
    expect(isValidHelpDescriptor({ title: '   ', body: 'B' })).toBe(false);
    expect(isValidHelpDescriptor({ title: 'T', body: '' })).toBe(false);
  });

  it('FACTION_POWER_TIP covers exactly the registered fleet (D-029/D-031)', () => {
    expect(Object.keys(FACTION_POWER_TIP).sort()).toEqual(Object.keys(FACTION_LABEL).sort());
  });

  it('redirect tip copy keeps the per-mode consequence wording (verbatim migration)', () => {
    expect(redirectHelp('Ishani', 'tilt').body).toBe('The attack hits Ishani instead — with NO payload growth (a flat refusal).');
    expect(redirectHelp('Ishani', 'grow').body).toBe('The attack hits Ishani instead and grows by 1.');
    expect(redirectHelp('Ishani', 'plain').body).toBe('The attack hits Ishani instead.');
  });

  it('override tip carries the exact authorized disabled reason', () => {
    expect(overrideHelp(true, false).body).toBe('No Comms Override in hand');
    expect(overrideHelp(true, true).body).toBe('Flip the outcome — cancel it, or restore a cancelled strike.');
    expect(overrideHelp(false, false).body).toBe("Final transmission: even a derelict's last Override counts.");
  });
});

describe('Master 036 Stage 4 — HelpTip trigger DOM contract', () => {
  it('renders a dedicated type=button .lo-help-trigger with an accessible name', () => {
    const html = ssr(<HelpTip title="♄ Saturn — Ringwall" body="Once per match…" label="About ♄ Saturn — Ringwall" />);
    expect(html).toContain('type="button"');
    expect(html).toContain('lo-help-trigger');
    expect(html).toContain('aria-label="About ♄ Saturn — Ringwall"');
    expect(html).not.toContain('title=');
  });

  it('the game surface migrates native titles to dedicated triggers (SSR)', () => {
    const html = ssr(
      <GameView game={mkGame()} viewer={0} humans={[0]} dispatch={noop} error={null} report={null} onNewGame={noop} />,
    );
    expect(html.includes('title="')).toBe(false); // QA-V-074 title migration: zero native titles remain
    const triggers = html.split('lo-help-trigger').length - 1;
    expect(triggers).toBeGreaterThanOrEqual(3); // one dedicated tip per faction-power rail chip
    expect(html).toContain('About 🌍 Earth — Kit Bash'); // heading copy flows through
    expect(html).toContain('About ♂ Mars — Salvage Run');
    expect(html).toContain('About ♄ Saturn — Ringwall');
  });

  it('exports the Help 28 runtime mount (browser behavior covered by e2e)', () => {
    expect(typeof mountHelp).toBe('function');
  });
});
