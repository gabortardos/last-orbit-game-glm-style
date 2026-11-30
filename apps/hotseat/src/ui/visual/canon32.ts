/**
 * Master 036 Stage 7 — Canon 32 archive port (D-051).
 *
 * Verbatim port of `production/canon.js` — the LO_CANON blocks 1+2 (public sheets,
 * civilizations, cards, briefing sections, card groups). Single source of truth for
 * the Reference 32 presentation; canon32 replaces the canon15/16-era inline briefing
 * and civ data that used to live in Briefing.tsx/Codex.tsx. No double-mount (contract).
 *
 * Provenance + integrity: SHA-256 hashes pin the source files (INTEGRATION.md step 10).
 * Card copy is byte-equal to the engine CARD_INFO (verified 2026-11-30, pinned by
 * ui/__tests__/reference.test.tsx — the engine stays authoritative on any divergence).
 * The briefing section markup is trusted static archived text only, never host text.
 */
import type { CardKind, FactionId } from '@last-orbit/game-core';

export interface CanonPara {
  label?: string;
  text: string;
}

export interface CanonSheet {
  id: string;
  title: string;
  paras: CanonPara[];
}

export interface CanonCiv {
  id: string;
  origin: string;
  name: string;
  direction: string;
  hook: string;
}

export interface CanonCard {
  id: CardKind;
  name: string;
  blurb: string;
}

export interface CanonGroup {
  label: string;
  ids: CardKind[];
}

export type CivId = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

export const CANON32 = {
  meta: {
    id: 'canon32',
    version: 'V1 MASTER 036',
    generated: '2026-11-30',
    maintainer: 'LLM3',
    rulebook: 'Rules 13, section 5 — public micro rules text',
    engine: 'Canon Engine 32 (rules.md), CARD_INFO byte-equal check 2026-11-30',
  },
  sheets: [
    {
      id: 'mercury',
      title: 'Metal Heart, Burnt Wings',
      paras: [
        { label: 'The cost of speed:', text: 'Flare Skippers overburn their engines: each extra speed costs one hull point when the race ends.' },
        { label: 'Faction power · Flare Skip:', text: 'Once per game, after any Attack phase, immediately take one bonus draw.' },
        { label: 'How Mercury races:', text: 'Take the risky route. Time the Sun Fury windows. Steal tempo with Slingshot. Your engine is the fastest in the system — until it is not.' },
      ],
    },
    {
      id: 'venus',
      title: 'Diplomacy Is a Loaded Card',
      paras: [
        { label: 'The court in orbit:', text: 'Venus runs on favors, ledgers and well-timed threats. Courtiers never break a deal; they simply write the fine print first.' },
        { label: 'Faction power · Court Favor:', text: 'Once per game, cancel one command card as it is played. It has no effect, and its owner still ends their turn.' },
        { label: 'How Venus races:', text: 'Trade early. Borrow ruthlessly. Requisition is your signature: what you cannot take, you acquire. Everyone owes you by lap two.' },
      ],
    },
    {
      id: 'earth',
      title: 'The Museum That Fights Back',
      paras: [
        { label: 'Salvage with a flag:', text: 'Earth flies older ships rebuilt from derelict hulls. Nothing is new; everything is tested. The Kit Bash doctrine is simple: if the galaxy drops it, it is a part.' },
        { label: 'Faction power · Kit Bash:', text: 'Once per game, install any Component card as if it were in your hand. It stays a Component.' },
        { label: 'How Earth races:', text: 'Hover near wrecks. Salvage with shameless confidence. Kit Bash the card everyone else forgot. Your junkyard claws are a threat.' },
      ],
    },
    {
      id: 'mars',
      title: 'Rust, Respect, Wrenches',
      paras: [
        { label: 'The red pit crew:', text: 'Mars fixes what others scrap. Rustborn hulls bear weld scars like medals — each patch a story with a punchline at someone else\'s expense.' },
        { label: 'Faction power · Field Repair:', text: 'Once per game, repair 1 hull immediately after any Attack phase.' },
        { label: 'How Mars races:', text: 'Trade hull integrity for tempo and patch it back with a grin. Board the rustbucket at your own risk — it bites.' },
      ],
    },
    {
      id: 'jupiter',
      title: 'The Storm Is a Teammate',
      paras: [
        { label: 'Storm-riders:', text: 'Stormkin treat lethal weather as a shortcut. Their flight plans read like dare diaries, and their hulls are painted with lightning warnings.' },
        { label: 'Faction power · Storm Ride:', text: 'Once per game, when a Storm effect targets your ship, add +1 to its scale instead of avoiding it.' },
        { label: 'How Jupiter races:', text: 'Dive into the storm lane. Grow the scale on purpose — then point it at a rival. The thunder is your engine noise.' },
      ],
    },
    {
      id: 'saturn',
      title: 'Borders Are a Load-Bearing Structure',
      paras: [
        { label: 'The ring that ships:', text: 'Ringwall turns every lane change into a legal dispute. Their ships are half customs office, half enforcer — and their paperwork always wins.' },
        { label: 'Faction power · Border Notice:', text: 'Once per game, declare a sector forbidden: attacks that start or end there fail this round.' },
        { label: 'How Saturn races:', text: 'Control space, not ships. Tractor Snag the ambitious. Make piracy bureaucratically exhausting. Detours are your weapon.' },
      ],
    },
    {
      id: 'uranus',
      title: 'Sideways Is Still Forward',
      paras: [
        { label: 'The tilted racers:', text: 'Axial Tilt pilots navigate by moods, seasons and four-year calendars. Their routes look wrong on paper and win on the clock.' },
        { label: 'Faction power · Sideways Slip:', text: 'Once per game, after attacks are declared, secretly relocate to any adjacent sector before damage resolves.' },
        { label: 'How Uranus races:', text: 'Be somewhere else. Flyby and Slip keep you untouchable; a punch you never receive cannot hurt you.' },
      ],
    },
    {
      id: 'neptune',
      title: 'A Whispering Dark',
      paras: [
        { label: 'The far listener:', text: 'Deepsight races at the edge of the map, where signals come back wrong. Their captains speak softly and hear everything twice.' },
        { label: 'Faction power · Deep Sight:', text: 'Once per game, look at the top three cards of the shared deck, then reorder them.' },
        { label: 'How Neptune races:', text: 'Scout what others guess. Scan, peek, predict the draw. The dark whispers — you just answer first.' },
      ],
    },
  ] as CanonSheet[],
  civs: [
    { id: 'mercury', origin: 'Mercury', name: 'Vesper Tarn', direction: 'Chase the sun\'s wake: cheap burns, risky dives.', hook: 'Sun-tanning salons operate right up to the flare line.' },
    { id: 'venus', origin: 'Venus', name: 'Consul Antara Vex', direction: 'Trade favors, borrow tempo, cash in debts.', hook: 'Contract fine print is recited as a party trick.' },
    { id: 'earth', origin: 'Earth', name: 'Milo Reyes', direction: 'Scrap, salvage, bolt on victory.', hook: 'The museum gift shop doubles as a flagship.' },
    { id: 'mars', origin: 'Mars', name: 'Rig Boss Tannok', direction: 'Trade hull for speed; patch it back with a grin.', hook: 'All warranty repairs are honored in duct tape.' },
    { id: 'jupiter', origin: 'Jupiter', name: 'Cyclona Vane', direction: 'Ride the storm; bait others into the lightning.', hook: 'The thunder counts as the starter pistol.' },
    { id: 'saturn', origin: 'Saturn', name: 'Warden Orlo Qin', direction: 'Control space; make piracy bureaucratically exhausting.', hook: 'Speeding tickets are issued as a weapon system.' },
    { id: 'uranus', origin: 'Uranus', name: 'Drift Kaanen', direction: 'Be somewhere else when the punch lands.', hook: 'Sideways parking is the only approved parking.' },
    { id: 'neptune', origin: 'Neptune', name: 'Whisper Nhai', direction: 'Scout what others guess; predict the draw.', hook: 'Answers arrive before the questions are asked.' },
  ] as CanonCiv[],
  cards: [
    { id: 'rupture', name: 'Solar Rupture', blurb: 'Catastrophe — revealed the instant you draw it. Hold a 🛡️ Containment Field → it is auto-spent to contain. Hold none → your flagship is disabled: you are out. Ruptures never enter hands.' },
    { id: 'storm', name: 'Micrometeoroid Storm', blurb: 'Danger — never in your hand. The instant you DRAW it, jettison 1 card of your choice (itself goes to the discard pile). An empty hand shrugs it off.' },
    { id: 'containment', name: 'Containment Field', blurb: 'Your life insurance — never played by choice. It spends itself automatically when you draw a ☀️ Solar Rupture. There are only 6 in the game.' },
    { id: 'override', name: 'Comms Override', blurb: 'Reaction only — play it when another captain acts to jam their comms. Each Override flips the outcome; after everyone has spoken, an ODD number of Overrides cancels the action.' },
    { id: 'deflector', name: 'Deflector', blurb: 'Reaction only — and only for the target of an attack. Play it to send the attack at any other captain instead, with its payload +1 (⚡ discards +1 card; 🧲 lets them keep 1 fewer). Each captain deflects once per chain; one 📡 Override kills the whole chain.' },
    { id: 'flyby', name: 'Forced Flyby', blurb: 'Skim the next captain’s station: your turn ends with no draw, and they owe 2 extra turns PLUS your remaining debt (max 6 total). More draws = more rupture chances — for them.' },
    { id: 'burn', name: 'Emergency Burn', blurb: 'End this turn immediately WITHOUT drawing. The classic way to dodge a ☀️ you know is waiting at the top of the deck.' },
    { id: 'scan', name: 'Deep-Space Scan', blurb: 'Privately view the top 3 cards of the deck, in order. Information is survival — plan your draw, or someone else’s.' },
    { id: 'slingshot', name: 'Gravity Slingshot', blurb: 'Shuffle the entire deck. Wrecks everyone’s scan knowledge and secretly-reinserted Ruptures alike. Chaos tool.' },
    { id: 'requisition', name: 'Emergency Requisition', blurb: 'Demand supplies: the target captain gives you 1 card — but THEY choose which. Generosity is not guaranteed.' },
    { id: 'boarding', name: 'Boarding Party', blurb: 'Grapple and loot: steal 1 RANDOM card from a target captain’s hand. Might be their last 🛡️. They will remember.' },
    { id: 'reversal', name: 'Course Reversal', blurb: 'Flip the direction of play, then end this turn without drawing. (With 2 captains it just works as an Emergency Burn.)' },
    { id: 'salvage', name: 'Salvage Operation', blurb: 'Rummage the discard pile: take any one card into your hand — except ☀️ Ruptures and 🛡️ Containment Fields.' },
    { id: 'ion_surge', name: 'Ion Surge', blurb: 'Overload a rival\'s systems: the target jettisons 1 RANDOM card from their hand — gone to the discard pile, not stolen. ↪️ Deflectors can bounce it onward and make it bigger.' },
    { id: 'tractor', name: 'Tractor Snag', blurb: 'Snag a rival\'s cargo bay: the target discards down to 3 cards — THEY choose which to lose. Pointless against a hand of 3 or fewer. ↪️ Deflectors can bounce it onward and make it bite deeper.' },
    { id: 'wind', name: 'Solar Wind', blurb: 'A friendly gust — the instant you DRAW it, immediately draw 1 extra card. Chains! In your hand it does nothing… but it pads your hand against 🧲 and thieves.' },
    { id: 'coolant', name: 'Coolant Cell', blurb: 'Component. Lone? SCRAP it as your action: discard it to peek at the top card of the deck. Hold TWO matching to siphon: steal 1 random card from a target captain.' },
    { id: 'hull', name: 'Hull Plating', blurb: 'Component. Lone? SCRAP it as your action: discard it to peek at the top card of the deck. Hold TWO matching to siphon: steal 1 random card from a target captain.' },
  ] as CanonCard[],
  sections: [
    'The last flagship flying wins. Reduce the other captains to zero hull, or be ahead when the shared deck runs out — the game ends at the start of a turn if the deck is empty.',
    'On your turn play up to one command card from your hand face up, resolve it, then take the top card of the shared deck. This ends your turn. Drawing is also called refueling: your hull, cargo and shield systems each recharge one box per new card. Rolling attacks before the draw, like Burn or Boarding, attack with your old fuel.',
    'Hitting zero hull ejects you from the race. When a Rupture hits your shield and hull, you may spend one Energy card from your hand to stop one point of hull loss. When Rupture damage hits your hull, that Rupture is <b>secretly reinserted</b> into the deck, and your turn ends. Damage carries over between attacks. Shield charges, hull and cargo are public; your hand stays private.',
    'Attack cards name their possible responders. In turn order, <b>everyone else living may respond</b> once with one legal reaction card. After each response the remaining options are recalculated. The final defender resolves first, then each earlier card in reverse order.',
    'Storm and Rupture effects <b>scale</b> with the shared deck: every four drawn cards this game add one Storm/Rupture outcome point (crew, cargo, hull or shield). Redirect can <b>steal</b>, <b>redirect</b>, and <b>grows</b> with the current scale — stolen cargo is limited by remaining capacity. Reactions that copy or counter scale the same way unless the card says otherwise.',
    'Sun Fury <span data-module="sunFury"></span> and Derelict Stations <span data-module="derelicts"></span> are the optional modules in this table. Their cards are marked in the shared deck and their full rules stay on their panels.',
  ],
  groups: [
    { label: 'Doomsday devices', ids: ['ion_surge', 'tractor', 'rupture'] },
    { label: 'Survival tech', ids: ['storm', 'containment', 'override'] },
    { label: 'Movement & tempo', ids: ['deflector', 'flyby', 'burn', 'scan'] },
    { label: 'Crew & cargo', ids: ['slingshot', 'requisition', 'boarding', 'reversal', 'salvage'] },
    { label: 'Weather systems', ids: ['wind', 'coolant', 'hull'] },
  ] as CanonGroup[],
  source: 'production/canon.js (LO_CANON blocks 1+2, unmodified)',
  sourceHashes: [
    '444e79088bfbc9c39867fe954101c4bf22e528d788777554ab5c406ffb75fd67',
    'b630f39139887170559392dcd3530715ecbc000b17d290763947018b3f88b27d',
  ],
};

/** canon civ id → engine faction id (reference.js:3 `faction` map, presentation binding). */
export const CIV_FACTION: Record<CivId, FactionId> = {
  mercury: 'flareskip',
  venus: 'courtier',
  earth: 'kitbash',
  mars: 'rustborn',
  jupiter: 'stormkin',
  saturn: 'ringwall',
  uranus: 'axialtilt',
  neptune: 'deepsight',
};

/** Setup consumes the canon civ list directly (origin/name/direction/hook lookups). */
export const CIVS = CANON32.civs;

const cardIndex = new Map<string, CanonCard>(CANON32.cards.map((c) => [c.id, c]));
const sheetIndex = new Map<string, CanonSheet>(CANON32.sheets.map((s) => [s.id, s]));

export const canonCard = (id: string): CanonCard | undefined => cardIndex.get(id);
export const canonSheet = (id: string): CanonSheet | undefined => sheetIndex.get(id);
/** Flat card order across the canon groups (reference.js `order`). */
export const cardOrder: CardKind[] = CANON32.groups.flatMap((g) => g.ids);

export type ReferenceView = 'briefing' | 'codex' | 'cards';

/**
 * The four GAME-verified briefing corrections, carried verbatim from
 * `reference.js renderBrief` (reference-contract: GAME review + corrections from
 * actual engine functions). Engine evidence:
 *  1+2 · end-of-turn draw chain — stepDrawChain (game-core commands.ts) starts the
 *        draw from the end-of-turn step and pending bonus draws survive Storm/
 *        Rupture pauses, so the turn continues until the chain completes;
 *  3   · reaction eligibility — only eligible responders are asked (E-13);
 *  4   · Redirect scale — steal/redirect apply to Ion Surge and Tractor Snag and
 *        are capped at 3 (SCALING + commands.ts redirectClamp), so "grows" overclaims.
 */
export function correctedBriefingSection(html: string): string {
  return html
    .replace('This ends your turn.', 'This begins the end-of-turn draw sequence.')
    .replace('into the deck, and your turn ends.', 'into the deck; complete any pending bonus draws before ending your turn.')
    .replace('everyone else living may respond', 'eligible living captains may respond')
    .replace('and <b>grows</b>', 'and may <b>grow</b>');
}

/** The three r-notes appended to Survival / Reactions / Scaling (reference.js renderBrief). */
export const BRIEFING_NOTES: Record<number, string> = {
  2: 'Solar Wind can add another draw; a required Storm or Rupture decision pauses that draw chain until resolved. Some command cards end the turn without drawing.',
  3: 'Containment is automatic; private reinsertion is mandatory. A pending bonus draw may continue before the turn ends.',
  4: 'Only eligible responders need answer. Redirect growth applies to Ion Surge and Tractor Snag, capped at 3; theft does not scale. Faction powers follow their own triggers.',
};

export type ModuleBooleans = { sunFury?: boolean; derelicts?: boolean };

/**
 * Reference.js resolves `[data-module]` spans against the actual table booleans
 * (clean() from reference.js:9: true/false or unknown). The host always supplies
 * real booleans — "unknown" exists only for pre-Setup contexts.
 */
export function applyModuleSpans(html: string, modules: ModuleBooleans | undefined): string {
  return html.replace(/<span data-module="([a-zA-Z]+)"><\/span>/g, (_match, id: string) => {
    const value = modules?.[id as keyof ModuleBooleans];
    const state = value === true ? 'on' : value === false ? 'off' : 'unknown';
    const text = value === true ? 'Enabled' : value === false ? 'Off' : 'Not supplied';
    return `<span class="r-module" data-state="${state}">${text}</span>`;
  });
}