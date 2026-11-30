/* Master 036 Stage 7 — Reference 32 / canon32 (D-051 single-step port). SSR render
   over real engine data (this repo has no DOM test env). Pins: the archive integrity
   of canon32 (counts, sources, faction binding), the byte-equal CARD_INFO parity
   (the engine stays authoritative — any divergence fails here), the four GAME-verified
   briefing corrections + three r-notes carried verbatim from reference.js renderBrief,
   and the three-view SSR render of the .lo-reference adapter (Setup gate included).
   Live dialog behavior (Escape close, focus return, replay guard) is covered by
   e2e/menu.spec.ts on the production build. */
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { CARD_INFO } from '@last-orbit/game-core';
import type { CardKind } from '@last-orbit/game-core';
import Reference, { isValidReferenceModel } from '../Reference';
import type { ReferenceModel } from '../Reference';
import Setup from '../Setup';
import {
  BRIEFING_NOTES, CIVS, CIV_FACTION, CANON32, applyModuleSpans, canonCard,
  canonSheet, cardOrder, correctedBriefingSection,
} from '../visual/canon32';
import { referenceAsset } from '../visualAssets';
import { FACTION_LABEL } from '../factions';

vi.mock('../SolarScene', () => ({ default: () => null }));
vi.mock('../../audio', () => ({ isMuted: () => true, startAudio: () => {}, toggleMuted: () => true, sfx: () => {}, LOG_SFX: {} }));

const ssr = (el: ReactElement) => renderToString(el).replace(/<!-- -->/g, '');
const MODULES = { sunFury: true, derelicts: false };
const model = (m: Partial<ReferenceModel>): ReferenceModel => ({
  contextKey: m.contextKey ?? 'test-ref-1',
  initialView: m.initialView ?? 'briefing',
  modules: m.modules ?? MODULES,
  civilization: m.civilization,
  card: m.card,
});

describe('Stage 7 — canon32 archive integrity (D-051)', () => {
  it('pins the archive header, counts and hash-locked sources', () => {
    expect(CANON32.meta.id).toBe('canon32');
    expect(CANON32.meta.version).toBe('V1 MASTER 036');
    expect(CANON32.sheets).toHaveLength(8);
    expect(CANON32.civs).toHaveLength(8);
    expect(CANON32.cards).toHaveLength(18);
    expect(CANON32.sections).toHaveLength(6);
    expect(CANON32.groups).toHaveLength(5);
    expect(CANON32.sourceHashes).toHaveLength(2);
    for (const sheet of CANON32.sheets) {
      expect(sheet.paras.length).toBeGreaterThanOrEqual(3);
      expect(sheet.title.length).toBeGreaterThan(0);
    }
  });

  it('exposes the flat card order and lookup helpers over the groups', () => {
    expect(cardOrder).toHaveLength(18);
    expect(new Set(cardOrder).size).toBe(18);
    expect(cardOrder[0]).toBe('ion_surge'); // Doomsday devices lead the deck order
    expect(canonCard('rupture')?.name).toBe('Solar Rupture');
    expect(canonCard('nonexistent')).toBeUndefined();
    expect(canonSheet('venus')?.title).toBe('Diplomacy Is a Loaded Card');
  });

  it('binds every canon civ to a registered engine faction (CIV_FACTION, reference.js:3)', () => {
    expect(Object.keys(CIV_FACTION).sort()).toEqual(['earth', 'jupiter', 'mars', 'mercury', 'neptune', 'saturn', 'uranus', 'venus']);
    expect(new Set(Object.values(CIV_FACTION)).size).toBe(8); // bijective
    expect(new Set(Object.values(CIV_FACTION))).toEqual(new Set(Object.keys(FACTION_LABEL)));
    for (const civ of CIVS) {
      expect(CIV_FACTION[civ.id as keyof typeof CIV_FACTION]).toBeDefined();
      expect(civ.hook.includes('Comedy well:')).toBe(false); // Setup adds the prefix itself
    }
  });

  it('stays byte-equal with the engine CARD_INFO (engine authoritative)', () => {
    for (const id of cardOrder) {
      const canon = canonCard(id);
      expect(canon, `canon32 is missing ${id}`).toBeDefined();
      expect(canon?.name, `name drift on ${id}`).toBe(CARD_INFO[id as CardKind].name);
      expect(canon?.blurb, `blurb drift on ${id}`).toBe(CARD_INFO[id as CardKind].blurb);
    }
  });
});

describe('Stage 7 — briefing copy pins (reference.js renderBrief port)', () => {
  it('carries the four GAME-verified corrections, none of the archive originals', () => {
    const corrected = CANON32.sections.map(correctedBriefingSection);
    expect(corrected[1]).toContain('This begins the end-of-turn draw sequence.');
    expect(corrected[1]).not.toContain('This ends your turn.');
    expect(corrected[2]).toContain('complete any pending bonus draws before ending your turn.');
    expect(corrected[2]).not.toContain('and your turn ends.');
    expect(corrected[3]).toContain('eligible living captains may respond');
    expect(corrected[3]).not.toContain('everyone else living may respond');
    expect(corrected[4]).toContain('and may <b>grow</b>');
    expect(corrected[4]).not.toContain('and <b>grows</b>');
  });

  it('appends the three r-notes to Survival / Reactions / Scaling only', () => {
    expect(Object.keys(BRIEFING_NOTES).map(Number).sort()).toEqual([2, 3, 4]);
    expect(BRIEFING_NOTES[2]).toContain('pauses that draw chain');
    expect(BRIEFING_NOTES[3]).toContain('private reinsertion is mandatory');
    expect(BRIEFING_NOTES[4]).toContain('capped at 3');
  });

  it('resolves [data-module] spans against the actual table booleans', () => {
    expect(applyModuleSpans('<span data-module="sunFury"></span>', { sunFury: true }))
      .toContain('data-state="on"');
    expect(applyModuleSpans('<span data-module="derelicts"></span>', { derelicts: false }))
      .toContain('data-state="off"');
    expect(applyModuleSpans('<span data-module="sunFury"></span>', undefined))
      .toContain('data-state="unknown"');
    expect(applyModuleSpans('no spans here', MODULES)).toBe('no spans here');
  });

  it('validates open models like reference.js update() did', () => {
    expect(isValidReferenceModel(model({}))).toBe(true);
    expect(isValidReferenceModel(null)).toBe(false);
    expect(isValidReferenceModel(model({ contextKey: '' }))).toBe(false);
    expect(isValidReferenceModel({ ...model({}), initialView: 'codex' as never })).toBe(true);
    expect(isValidReferenceModel({ ...model({}), initialView: 'loot' as never })).toBe(false);
  });
});

describe('Stage 7 — Reference 32 adapter SSR renders', () => {
  it('renders closed without a model (the null gate) and never leaks card data', () => {
    const html = ssr(<Reference model={null} onClose={() => {}} />);
    expect(html).toContain('lo-reference');
    expect(html).toContain('data-context=""');
    expect(html).not.toContain('Rupture');
    expect(html).not.toContain('r-briefing');
  });

  it('renders the briefing view with corrections, notes and module spans', () => {
    const html = ssr(<Reference model={model({})} onClose={() => {}} />);
    expect(html).toContain('data-context="test-ref-1"');
    expect(html).toContain('data-view="briefing"');
    expect(html).toContain('This begins the end-of-turn draw sequence.');
    expect(html).toContain('Note — Solar Wind can add another draw');
    expect(html).toContain('data-state="on"'); // sunFury
    expect(html).toContain('data-state="off"'); // derelicts
    expect(html).toContain('Master 036');
  });

  it('renders the codex view with the civ sheet, faction binding and portrait asset', () => {
    const html = ssr(<Reference model={model({ initialView: 'codex', civilization: 'mars' })} assets={referenceAsset} onClose={() => {}} />);
    expect(html).toContain('data-view="codex"');
    expect(html).toContain('data-civ="mars"');
    expect(html).toContain('Rig Boss Tannok');
    expect(html).toContain('rustborn'); // CIV_FACTION binding surfaced in the sheet sub
    expect(html).toContain('LO-CAPT-MARS-PORTRAIT-V1.webp');
    expect(html).toContain('All warranty repairs are honored in duct tape.'); // the mars hook, un-prefixed
  });

  it('renders the card-library view with face asset and deck-order position', () => {
    const html = ssr(<Reference model={model({ initialView: 'cards', card: 'scan' })} assets={referenceAsset} onClose={() => {}} />);
    expect(html).toContain('data-view="cards"');
    expect(html).toContain('data-card="scan"');
    expect(html).toContain('LO-CARD-SCAN-V6.png');
    expect(html).toContain('Deck order · 10 of 18');
    expect(html).toContain('Privately view the top 3 cards of the deck'); // engine-equal copy through SSR
  });

  it('renders through Setup with the first-visit briefing gate (lastorbit-briefed)', () => {
    const html = ssr(<Setup onStart={() => {}} onOnline={() => {}} />);
    expect(html).toContain('lo-reference');
    expect(html).toContain('data-context="setup-ref-gate"'); // the gate opens, no localStorage in SSR
    expect(html).toContain('data-view="briefing"');
    expect(html).toContain('hero-main'); // the menu renders behind the gate dialog
  });
});
