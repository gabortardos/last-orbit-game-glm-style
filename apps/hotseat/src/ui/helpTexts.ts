/**
 * Help 28 authorized descriptor map (Master036 Stage 4, QA-V-069 contract:
 * plain text only, title ≤ 140, body ≤ 650, host-sanitized). Every descriptor
 * carries the exact copy the migrated native `title` attribute had — split
 * into heading + body where the contract's tip shape needs both, engine
 * meaning unchanged. This is the typed contextual map for the QA-V-074 title
 * migration (no blanket replacement: each site below is individually mapped).
 */
import { CARD_INFO } from '@last-orbit/game-core';
import type { CardKind, FactionId } from '@last-orbit/game-core';

export interface HelpDescriptor {
  title: string;
  body: string;
}

/** Help 28 input contract (help-contract.json: titleMax 140, bodyMax 650, plainText). */
export const HELP_LIMITS = { title: 140, body: 650 } as const;

export function isValidHelpDescriptor(d: HelpDescriptor): boolean {
  return (
    typeof d.title === 'string' && typeof d.body === 'string' &&
    d.title.trim().length > 0 && d.body.trim().length > 0 &&
    d.title.length <= HELP_LIMITS.title && d.body.length <= HELP_LIMITS.body
  );
}

/**
 * Rail chips (D-031): the once-per-match power summary each player row used to
 * carry as a native title. Heading = the verbatim "☿ Mercury — Flare Skip"
 * prefix; body = the verbatim remainder.
 */
export const FACTION_POWER_TIP: Record<FactionId, HelpDescriptor> = {
  flareskip: {
    title: '☿ Mercury — Flare Skip',
    body: 'Once per match, when attacked, redirect the attack as if playing ↪️ — no card paid. Spent powers are public.',
  },
  courtier: {
    title: '♀ Venus — Court Favor',
    body: 'Once per match, when a 🤝 Requisition targets you, flip it — the initiator gifts YOU 1 card instead (one 📡 still cancels the exchange). Spent powers are public.',
  },
  rustborn: {
    title: '♂ Mars — Salvage Run',
    body: 'Once per match, during your Command Phase, take any salvageable card from the discard pile for free (never ☀️ Ruptures or 🛡 Containments; one 📡 can cancel it — the run is spent either way). Spent powers are public.',
  },
  stormkin: {
    title: '♃ Jupiter — Storm Shout',
    body: 'Once per match, when you draw a ☄️ Storm, jettison nothing — another captain jettisons 1 card instead. Spent powers are public.',
  },
  kitbash: {
    title: '🌍 Earth — Kit Bash',
    body: 'Once per match, during your Command Phase, play a single ❄️/🛠️ Component as a completed pair — siphon 1 random card from a target (one 📡 cancels it; the victim may ↪️; the bash is spent either way). Spent powers are public.',
  },
  ringwall: {
    title: '♄ Saturn — Ringwall',
    body: 'Once per match, when a theft (🪝 Boarding, 🤝 Requisition or a Component pair) would take a card from you, the theft fizzles — the attacker\'s card is still spent. ⚡/🧲 destruction is not theft: it passes the rings. Spent powers are public.',
  },
  axialtilt: {
    title: '♅ Uranus — Axial Tilt',
    body: 'Once per match, when an attack card or pair targets you, it is re-aimed at another captain with NO payload growth (2-player: it slides back at the attacker). A later ↪️ from the new target grows normally. Spent powers are public.',
  },
  deepsight: {
    title: '♆ Neptune — Deep Sight',
    body: 'Once per match, during your own Command Phase, privately view the top 3 cards of the deck — a 🔭 without spending the card. Counterplay: 🌀 Slingshot shuffles the sight into noise. Spent powers are public.',
  },
};

/** Reaction 23 window: dedicated tips for the power/reaction buttons (verbatim old title copy). */
export const REACTION_HELP = {
  deflect: {
    title: '↪️ Deflect',
    body: 'Send this attack at any other captain instead — its payload grows by 1 (⚡ discards +1 card; 🧲 keeps 1 fewer). Once per captain per chain; a single Override still cancels everything.',
  },
  flareSkip: {
    title: '☿ Flare Skip',
    body: '☿ Mercury faction power (once per match): redirect this attack as if playing ↪️ — paying no card (the payload still grows; chain and 📡 rules apply). After this, you are visibly just fast.',
  },
  courtFavor: {
    title: '♀ Court Favor',
    body: '♀ Venus faction power (once per match): reverse this Requisition — the initiator gifts YOU 1 card instead (no card paid). One 📡 still cancels the whole exchange, and the Favor is spent either way; the initiator may ↪️ the tribute onward.',
  },
  ringWall: {
    title: '♄ Ringwall',
    body: '♄ Saturn faction power (once per match): this theft fizzles — the attacker\'s card is already spent, yours stays. Destruction (⚡/🧲) is not theft: it passes the rings, and that is the counterplay.',
  },
  axialTilt: {
    title: '♅ Axial Tilt',
    body: '♅ Uranus faction power (once per match): the attack slides off — re-aimed at another captain with NO payload growth. Not ☿\'s aggressive redirect: a flat refusal. (Two captains: it slides straight back at the attacker.)',
  },
} as const satisfies Record<string, HelpDescriptor>;

/** Override button tip — state-aware, including the authorized disabled reason (enabledHelpSeparateFromDisabledAction). */
export function overrideHelp(alive: boolean, hasCard: boolean): HelpDescriptor {
  return {
    title: '📡 Comms Override',
    body: alive && !hasCard
      ? 'No Comms Override in hand'
      : alive
        ? 'Flip the outcome — cancel it, or restore a cancelled strike.'
        : "Final transmission: even a derelict's last Override counts.",
  };
}

/** Redirect picker: per-target consequence tip, verbatim old title copy. */
export type RedirectKind = 'tilt' | 'grow' | 'plain';
export function redirectHelp(target: string, kind: RedirectKind): HelpDescriptor {
  return {
    title: 'Redirect target',
    body: `The attack hits ${target} instead${kind === 'tilt' ? ' — with NO payload growth (a flat refusal)' : kind === 'grow' ? ' and grows by 1' : ''}.`,
  };
}

/** D-031 ♂ Mars Salvage Run: per-card option tip (blurb + power sentence, verbatim). */
export function salvageRunHelp(card: CardKind): HelpDescriptor {
  return {
    title: CARD_INFO[card].name,
    body: `${CARD_INFO[card].blurb}\n(Faction power: take this card into your hand for free — opens a reaction window first.)`,
  };
}

/** D-033 🌍 Earth Kit Bash: per-card option tip (blurb + power sentence, verbatim). */
export function kitBashHelp(card: CardKind): HelpDescriptor {
  return {
    title: CARD_INFO[card].name,
    body: `${CARD_INFO[card].blurb}\n(Faction power: play this single Component as a completed matching pair — siphon 1 random card from a chosen captain. One 📡 cancels the siphon; the victim may ↪️ it onward; the power is spent either way.)`,
  };
}

/** D-033 ♆ Neptune Deep Sight: the free top-3 peek button tip (verbatim). */
export const DEEP_SIGHT_HELP: HelpDescriptor = {
  title: '♆ Deep Sight',
  body: 'Faction power: privately view the top 3 cards of the deck, in order — a Deep-Space Scan without spending the card. Only you see them; the deck does not change.',
};

/** Online lobby: dedicated field description for the server address (verbatim). */
export const ENDPOINT_HELP: HelpDescriptor = {
  title: 'Game server address',
  body: 'The Colyseus server address (npm run dev:server → ws://localhost:2567).',
};
