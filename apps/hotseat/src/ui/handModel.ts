/* Master 036 Stage 2 — Hand 18 + Inspection 19 view models (docs/INTEGRATION.md step 5).
   Presentation-only builders over authorized engine state. No rules live here: every
   descriptor these builders produce is routed back through the engine's own commands
   (PLAY / END_TURN_DRAW) by the GameView adapter. Display strings byte-match the
   master's hand.js/card-info.js contract; engine CARD_INFO stays authoritative
   (one accepted display delta: storm.category — engine 'catastrophe' wins over the
   master's 'action'; a storm can never appear in a hand, so no surface is affected). */
import { CARD_INFO } from '@last-orbit/game-core';
import type { CardKind } from '@last-orbit/game-core';
import { CARD_FACE } from './visualAssets';

/** Approved card accent colors by category (master hand.js/inspection.js accent tables). */
export const HAND_ACCENT: Record<string, string> = { catastrophe: '#e9a160', survival: '#71d8d1', action: '#a3c4e6', component: '#c5d5df' };
export const CATEGORY_LABEL: Record<string, string> = { catastrophe: 'Catastrophe', survival: 'Survival', action: 'Action', component: 'Component' };

/** Engine kind → master accent category (continuity with the approved V1 deck port). */
export const CATEGORY: Record<CardKind, string> = {
  rupture: 'catastrophe', containment: 'survival', coolant: 'component', hull: 'component',
  storm: 'action', wind: 'action', override: 'action', deflector: 'action', flyby: 'action', burn: 'action', scan: 'action',
  slingshot: 'action', requisition: 'action', boarding: 'action', ion_surge: 'action', tractor: 'action', reversal: 'action', salvage: 'action',
};

/** Cards that need a target captain (the rest play directly or open their own picker). */
export const TARGETED: CardKind[] = ['boarding', 'requisition', 'ion_surge', 'tractor'];

/** Timing display strings — byte-identical to the master card-info.js `timing` fields
 *  (the engine deliberately ships no timing copy; this is its authorized presentation). */
export function timingOf(k: CardKind): string {
  const i = CARD_INFO[k];
  if (!i.playableInCommand) {
    if (k === 'containment') return 'Auto-used when you draw a ☀️';
    if (k === 'wind') return 'Bonus draw already happened';
    if (k === 'deflector') return 'Reaction only — when you are attacked';
    return 'Reaction windows only';
  }
  return i.pairable ? 'Command phase · pairable' : 'Command phase';
}

/** One Hand 18 tile per distinct kind, ordered by first occurrence (master hand.js groups()). */
export interface HandTile {
  id: CardKind;
  name: string;
  count: number;
  timing: string;
  src: string;
  category: string;
}

export function groupHand(hand: CardKind[]): HandTile[] {
  const m = new Map<CardKind, number>();
  for (const c of hand) m.set(c, (m.get(c) ?? 0) + 1);
  return [...m.entries()].map(([id, count]) => ({
    id,
    count,
    name: CARD_INFO[id].name,
    timing: timingOf(id),
    src: CARD_FACE[id],
    category: CATEGORY[id],
  }));
}

/** Inspection 19 command-option descriptors — the exact play set the previous
 *  approved deck offered (pair / scrap / salvage / targeted / direct), expressed
 *  in the master's action-descriptor shape. */
export interface InspectAction { id: string; label: string; primary?: boolean; disabled?: boolean; }
export interface InspectPicker { title: string; options: { id: string; label: string }[]; }

export function commandActions(sel: CardKind, countInHand: number, salvageableCount: number): InspectAction[] {
  const info = CARD_INFO[sel];
  const primary = { primary: true } as const;
  if (!info.playableInCommand) return [{ id: 'unplayable', label: timingOf(sel), disabled: true }];
  if (info.pairable && countInHand >= 2) {
    return [
      { id: 'pair', label: 'Play matching pair · steal', ...primary },
      { id: 'scrap', label: 'Scrap one · peek' },
    ];
  }
  if (info.pairable) return [{ id: 'scrap', label: 'Scrap one · peek at the deck', ...primary }];
  if (sel === 'salvage') return [{ id: 'salvage-open', label: 'Salvage from the discard →', ...primary, disabled: salvageableCount === 0 }];
  if (TARGETED.includes(sel)) return [{ id: 'target-open', label: 'Play · choose a target →', ...primary }];
  return [{ id: 'play', label: `Play ${info.name}`, ...primary }];
}

/** The Inspection 19 picker model for an open chooser: discard salvage (public pile,
 *  per D-023) or a target captain (public hand sizes only). */
export function commandPicker(
  choosing: CardKind[] | null,
  opts: { salvageOptions: CardKind[]; targets: { id: number; name: string; handCount: number }[] },
): InspectPicker | null {
  if (!choosing) return null;
  if (choosing.length === 1 && choosing[0] === 'salvage') {
    return { title: 'Salvage from discard:', options: opts.salvageOptions.map((k) => ({ id: k, label: CARD_INFO[k].name })) };
  }
  if (choosing.length === 2 || TARGETED.includes(choosing[0])) {
    return { title: 'Choose target:', options: opts.targets.map((p) => ({ id: String(p.id), label: `${p.name} (${p.handCount})` })) };
  }
  return null;
}
