import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from 'react';
import { CARD_INFO } from '@last-orbit/game-core';
import type { CardKind, Command, FactionId, MatchReport } from '@last-orbit/game-core';

/** D-038 rung 1 — the living solar system behind the table (lazy chunk, pure UI). */
const SolarScene = lazy(() => import('./SolarScene'));
import { deckSize, handSize } from '../online/types';
import type { ClientGame } from '../online/types';
import { isMuted, startAudio, toggleMuted } from '../audio';
import { LogFeed, Modals, ReactionOverlay, TimerBadge } from './Overlays';
import ReviewFooter from './ReviewFooter';
import Glyph from './Glyph';
import Reference, { type ReferenceModel } from './Reference';
import type { ReferenceView } from './visual/canon32';
import GameHeader, { type HeaderContext } from './Header';
import Hand from './Hand';
import Inspection from './Inspection';
import { commandActions, commandPicker, CATEGORY, timingOf } from './handModel';
import { CARD_FACE, CARD_BACK, CAPTAIN_AVATAR, referenceAsset } from './visualAssets';
import { FACTION_POWER } from './factions';
import HelpTip from './Help'; // Master036 Stage 4: Help 28 dedicated tips (QA-V-069 contract)
import { DEEP_SIGHT_HELP, FACTION_POWER_TIP, kitBashHelp, salvageRunHelp } from './helpTexts';
import SceneBackdrop, { revealEligible } from './SceneBackdrop'; // Master036 Stage 8: Scene 20 + Motion 21 + Reveal 22 (QA-V-061)
import SceneSettings from './SceneSettings';
import { loadScenePrefs, saveScenePrefs, type ScenePrefs } from './scenePrefs';

/* D-031 chip tips moved to the Help 28 authorized descriptor map (helpTexts.FACTION_POWER_TIP, Stage 4). */

const asStyle = (vars: Record<string, string>) => vars as CSSProperties;

/** D-031: every civilization's once-per-match power is a public chip at the table (Pillar 4). */
const FACTION_CHIP: Record<FactionId, { label: string; title: string }> = {
  flareskip: {
    label: '☿ Flare Skip',
    title: '☿ Mercury — Flare Skip: once per match, when attacked, redirect the attack as if playing ↪️ — no card paid. Spent powers are public.',
  },
  courtier: {
    label: '♀ Court Favor',
    title: '♀ Venus — Court Favor: once per match, when a 🤝 Requisition targets you, flip it — the initiator gifts YOU 1 card instead (one 📡 still cancels the exchange). Spent powers are public.',
  },
  rustborn: {
    label: '♂ Salvage Run',
    title: '♂ Mars — Salvage Run: once per match, during your Command Phase, take any salvageable card from the discard pile for free (never ☀️ Ruptures or 🛡 Containments; one 📡 can cancel it — the run is spent either way). Spent powers are public.',
  },
  stormkin: {
    label: '♃ Storm Shout',
    title: '♃ Jupiter — Storm Shout: once per match, when you draw a ☄️ Storm, jettison nothing — another captain jettisons 1 card instead. Spent powers are public.',
  },
  kitbash: {
    label: '🌍 Kit Bash',
    title: '🌍 Earth — Kit Bash: once per match, during your Command Phase, play a single ❄️/🛠️ Component as a completed pair — siphon 1 random card from a target (one 📡 cancels it; the victim may ↪️; the bash is spent either way). Spent powers are public.',
  },
  ringwall: {
    label: '♄ Ringwall',
    title: '♄ Saturn — Ringwall: once per match, when a theft (🪝 Boarding, 🤝 Requisition or a Component pair) would take a card from you, the theft fizzles — the attacker\'s card is still spent. ⚡/🧲 destruction is not theft: it passes the rings. Spent powers are public.',
  },
  axialtilt: {
    label: '♅ Axial Tilt',
    title: '♅ Uranus — Axial Tilt: once per match, when an attack card or pair targets you, it is re-aimed at another captain with NO payload growth (2-player: it slides back at the attacker). A later ↪️ from the new target grows normally. Spent powers are public.',
  },
  deepsight: {
    label: '♆ Deep Sight',
    title: '♆ Neptune — Deep Sight: once per match, during your own Command Phase, privately view the top 3 cards of the deck — a 🔭 without spending the card. Counterplay: 🌀 Slingshot shuffles the sight into noise. Spent powers are public.',
  },
};

/** WP2 recovery: presentation eligibility only. The existing engine is still
 * the sole authority for commands, outcomes, spending and private projection. */
type CommandPower = 'rustborn' | 'kitbash' | 'deepsight';
const salvageableDiscard = (game: ClientGame) =>
  [...new Set(game.discard.filter(c => c !== 'rupture' && c !== 'containment'))];

export function activeCommandPower(game: ClientGame, viewer: number): CommandPower | null {
  const me = game.players[viewer];
  if (!me?.alive || me.factionPowerUsed || game.phase !== 'command' || game.activePlayer !== viewer) return null;
  if (me.faction === 'rustborn' && salvageableDiscard(game).length > 0) return 'rustborn';
  if (me.faction === 'kitbash' && (me.hand.includes('coolant') || me.hand.includes('hull'))
      && game.players.some(p => p.alive && p.id !== viewer)) return 'kitbash';
  if (me.faction === 'deepsight') return 'deepsight';
  return null;
}

interface PowerPickerProps {
  game: ClientGame;
  viewer: number;
  bashKind: CardKind | null;
  setBashKind: (card: CardKind | null) => void;
  dispatch: (cmd: Command) => void;
}

/** Adjacent command-power lane: the hand remains available while choosing.
 * Help controls remain siblings of actions. No deck/private information is read. */
export function CommandPowerPicker({ game, viewer, bashKind, setBashKind, dispatch }: PowerPickerProps) {
  const power = activeCommandPower(game, viewer);
  const me = game.players[viewer];
  const component = power === 'kitbash' && (bashKind === 'coolant' || bashKind === 'hull')
    && me.hand.includes(bashKind) ? bashKind : null;
  const root = useRef<HTMLDivElement | null>(null);
  const previousComponent = useRef<CardKind | null>(null);
  useEffect(() => {
    if (component) {
      const options = root.current?.querySelector<HTMLElement>('.lo-power-options');
      if (options) options.scrollTop = 0;
      root.current?.querySelector<HTMLElement>('[data-power-target]')?.focus({ preventScroll: true });
    }
    else if (previousComponent.current) root.current?.querySelector<HTMLElement>(
      '[data-power-option="' + previousComponent.current + '"]'
    )?.focus();
    previousComponent.current = component;
  }, [component]);
  if (!power) return null;
  const name = FACTION_POWER[power].name;
  return (
    <div ref={root} className="lo-power-workspace" data-power-kind={power}>
      <div className="lo-power-intro">
        <h2><Glyph id={power} label="" /> {name}</h2>
        <p>{FACTION_POWER[power].blurb} Once per match.</p>
      </div>
      <div className="chooser lo-power-options" role="region" aria-label={name + ' options'} tabIndex={0}>
        {power === 'rustborn' && salvageableDiscard(game).map(k => {
          const tip = salvageRunHelp(k);
          return (
            <div className="lo-power-option" key={k}>
              <button type="button" className="mini lo-btn flarebtn" data-power-option={k}
                onClick={() => dispatch({ type: 'RUST_RUN', player: viewer, card: k })}>
                <Glyph id={k} label="" /> {CARD_INFO[k].name}
              </button>
              <HelpTip title={tip.title} body={tip.body} label={'About ' + tip.title} />
            </div>
          );
        })}
        {power === 'kitbash' && !component && (['coolant', 'hull'] as const).filter(k => me.hand.includes(k)).map(k => {
          const tip = kitBashHelp(k);
          return (
            <div className="lo-power-option" key={k}>
              <button type="button" className="mini lo-btn flarebtn" data-power-option={k}
                onClick={() => setBashKind(k)}>
                <Glyph id={k} label="" /> {CARD_INFO[k].name}
              </button>
              <HelpTip title={tip.title} body={tip.body} label={'About ' + tip.title} />
            </div>
          );
        })}
        {power === 'kitbash' && component && (
          <>
            <span className="hint">Siphon from a captain using {CARD_INFO[component].name}:</span>
            {game.players.filter(p => p.alive && p.id !== me.id).map(p => (
              <button type="button" key={p.id} className="mini lo-btn flarebtn" data-power-target={p.id}
                onClick={() => dispatch({ type: 'KIT_BASH', player: viewer, card: component, target: p.id })}>
                {p.name} ({handSize(game, p.id)})
              </button>
            ))}
            <button type="button" className="lo-btn" data-tone="quiet" onClick={() => setBashKind(null)}>Cancel target selection</button>
          </>
        )}
        {power === 'deepsight' && (
          <div className="lo-power-option">
            <button type="button" className="mini lo-btn flarebtn" data-power-option="look"
              onClick={() => dispatch({ type: 'DEEP_SIGHT', player: viewer })}>
              <Glyph id="deepsight" label="" /> Look
            </button>
            <HelpTip title={DEEP_SIGHT_HELP.title} body={DEEP_SIGHT_HELP.body} label={'About ' + DEEP_SIGHT_HELP.title} />
          </div>
        )}
      </div>
    </div>
  );
}

interface Props {
  game: ClientGame; // local GameState OR an online per-seat snapshot (same layout)
  viewer: number; // whose eyes we render through (solo vs AI: always the human's seat)
  humans: number[]; // human-controlled seats; the others are AI captains (online: just us)
  remote?: boolean; // online match: the other captains sit at their own screens
  /** Master036 Stage 8 authorized presentation facts (INTEGRATION.md step 6):
      privacy — the pass-and-play handoff wall is up (scene opaque, drift suspended);
      blocked — a drawer-only overlay (draw reveal) covers the table;
      connected — the online link is alive (hotseat omits it: always connected). */
  privacy?: boolean;
  blocked?: boolean;
  connected?: boolean;
  dispatch: (cmd: Command) => void;
  error: string | null;
  report: MatchReport | null;
  onNewGame: () => void;
}

/** The V1 command deck (QA-V-041 / QA-V-044): top status bar · captains + systems rail ·
 *  Master 036 Hand 18 card rail + Inspection 19 detail console · flight log column. The
 *  living solar system stays behind it (D-038 rung 1). Engine behavior is unchanged —
 *  every control dispatches the same commands the previous UI did (Stage 2, INTEGRATION.md
 *  step 5: the QA-G-013 hand stand-in and big viewer were replaced by the master adapters).
 *  Master 036 Stage 8: the approved Scene 20 plate hosts the whole table (or the legacy
 *  D-038 WebGL scene while selected — never both), with real scene/motion settings and
 *  the fail-closed Reveal 22 waiting gaps. */
export default function GameView({ game, viewer, humans, dispatch, error, report, onNewGame, remote, privacy = false, blocked = false, connected = true }: Props) {
  const [choosing, setChoosing] = useState<CardKind[] | null>(null); // play awaiting target/salvage
  const [bashKind, setBashKind] = useState<CardKind | null>(null); // D-033 🌍 Kit Bash: which Component, then which victim
  const [powerContext, setPowerContext] = useState<{ viewer: number; turn: number } | null>(null);
  const powerLaunchRef = useRef<HTMLButtonElement | null>(null);
  const wasPower = useRef(false);
  const [selected, setSelected] = useState<CardKind | null>(null); // approved deck: select a card → read it → act
  const [muted, setMuted] = useState(isMuted());
  /** Stage 7 (D-051): ONE authorized Reference dialog serves briefing + codex (+ cards),
   *  top-layer mounted so it stays reachable above every window (D-023) — the old help/civs
   *  overlay pair is gone. Modules come from the actual table config. */
  const [refModel, setRefModel] = useState<ReferenceModel | null>(null);
  const refSeq = useRef(0); // every open carries a unique contextKey (reference-contract)
  const refTrigger = useRef<HTMLElement | null>(null); // A15: close returns focus to the opener
  const openRef = (initialView: ReferenceView) => {
    const active = typeof document === 'undefined' ? null : document.activeElement;
    if (active instanceof HTMLElement) refTrigger.current = active;
    refSeq.current += 1;
    setRefModel({ contextKey: `table-ref-${refSeq.current}`, initialView, modules: game.config.modules });
  };
  const closeRef = () => {
    setRefModel(null);
    refTrigger.current?.focus();
  };
  /** Master036 Stage 8: the table's real scene & motion preferences (motion-contract
   *  "expose pause/mode in existing accessible settings"; reveal-contract scenic gaps
   *  opt-in, default OFF). Persisted — the plate renders from the saved state. */
  const [scenePrefs, setScenePrefs] = useState<ScenePrefs>(loadScenePrefs);
  const [sceneOpen, setSceneOpen] = useState(false);
  const sceneTrigger = useRef<HTMLElement | null>(null); // A15: closeScene refocuses the opener
  const updateScenePrefs = (next: ScenePrefs) => { setScenePrefs(next); saveScenePrefs(next); };
  const openScene = () => {
    const active = typeof document === 'undefined' ? null : document.activeElement;
    if (active instanceof HTMLElement) sceneTrigger.current = active;
    setSceneOpen(true);
  };
  const closeScene = () => {
    setSceneOpen(false);
    sceneTrigger.current?.focus();
  };
  /** R1 stable gameplay shell (contracts/r1-stable-gameplay-shell.json): below
      1024px the workspace shows ONE section at a time — Action / Captains /
      Flight log. Every command handoff resets to Action so the incoming captain
      lands on their own hand (the reference's purposeful phase-entry reset);
      on ≥1024px all three sections render at once and this state is inert. */
  const [tab, setTab] = useState<'hand' | 'captains' | 'log'>('hand');
  const solo = humans.length === 1;
  const me = game.players[viewer];
  const active = game.players[game.activePlayer];
  const myTurn = game.phase === 'command' && game.activePlayer === viewer;
  // R1 shell: every command handoff snaps the mobile workspace back to Action
  // (≥1024px shows all sections, so this only matters below the tab breakpoint).
  // R1-W03 (third owner playtest): a live reaction also lands on Action — the
  // event now lives in the center workspace, so the urgent decision must never
  // open behind the Captains or Flight-log tab on ≤1023px screens.
  const reactionLive = game.phase === 'reaction' && !!game.pending;
  useEffect(() => { setTab('hand'); }, [viewer, myTurn, reactionLive]);
  // R1-A05 regression fix (D-053 audit): the reaction/rupture screens' Flight-log
  // controls used to no-op inside the R1 shell. They now request the workspace
  // switch through this event and the docked log is scrolled to the newest
  // entry — see scrollToLog in Overlays.tsx.
  useEffect(() => {
    const onWorkspace = (e: Event) => {
      const d = (e as CustomEvent<string>).detail;
      if (d === 'hand' || d === 'captains' || d === 'log') setTab(d);
    };
    document.addEventListener('lo:workspace', onWorkspace);
    return () => document.removeEventListener('lo:workspace', onWorkspace);
  }, []);
  // R1-A04 scroll-state lifecycle: a new command phase (draw/viewer change)
  // restores the meaningful default — the plain hand view, no stale picker.
  useEffect(() => { setSelected(null); setChoosing(null); setBashKind(null); setPowerContext(null); }, [game.turnCount, viewer, myTurn]);
  const handPaneRef = useRef<HTMLDivElement | null>(null);
  const inspectPaneRef = useRef<HTMLDivElement | null>(null);
  const prevSel = useRef<CardKind | null>(null);
  const rupturesLeft = game.config.playerCount - 1 - game.rupturesOutOfGame;
  const aliveOthers = game.players.filter((p) => p.alive && p.id !== me.id);
  const salvageOptions = salvageableDiscard(game);
  const commandPower = activeCommandPower(game, viewer);
  const powerIdentity = me.faction === 'rustborn' || me.faction === 'kitbash' || me.faction === 'deepsight' ? me.faction : null;
  const powerState = me.factionPowerUsed ? 'spent' : commandPower ? 'ready' : 'unavailable';
  const powerReason = powerState === 'spent' ? 'Spent' : powerState === 'ready' ? 'Ready' : powerIdentity === 'rustborn' ? 'No salvageable discard' : powerIdentity === 'kitbash' ? (!me.hand.includes('coolant') && !me.hand.includes('hull') ? 'No Component in hand' : 'No living target') : 'Unavailable';
  const showPower = !!commandPower && powerContext !== null && powerContext.viewer === viewer && powerContext.turn === game.turnCount;
  useEffect(() => { if (!commandPower) { setPowerContext(null); setBashKind(null); } }, [commandPower]);
  const closePower = () => { setPowerContext(null); setBashKind(null); };
  const usePower = (cmd: Command) => { dispatch(cmd); closePower(); };
  const topDiscard = game.discard.length > 0 ? game.discard[game.discard.length - 1] : null;
  const sel = selected && me.hand.includes(selected) ? selected : null;
  const selInfo = sel ? CARD_INFO[sel] : null;
  const selN = sel ? me.hand.filter((c) => c === sel).length : 0;
  // R1-A04: opening inspection lands on the detail view with the Back action
  // focused (full artwork + rules + actions visible without scrolling); going
  // back restores focus to the exact tile the reader was inspecting.
  useEffect(() => {
    if (showPower) { wasPower.current = true; prevSel.current = null; return; }
    if (wasPower.current) {
      wasPower.current = false;
      if (myTurn) (powerLaunchRef.current ?? handPaneRef.current?.querySelector<HTMLElement>('[data-card-id]'))?.focus({ preventScroll: true });
    }
    if (sel && selInfo) {
      inspectPaneRef.current?.querySelector<HTMLElement>('[data-inspect-back]')?.focus({ preventScroll: true });
      const panel = inspectPaneRef.current?.closest('.panel');
      if (panel) panel.scrollTop = 0;
    } else if (prevSel.current) {
      handPaneRef.current?.querySelector<HTMLElement>(`[data-card-id='${prevSel.current}']`)?.focus({ preventScroll: true });
    }
    prevSel.current = sel;
  }, [sel, selInfo, showPower, myTurn]);

  const play = (cards: CardKind[], target?: number, salvageKind?: CardKind) => {
    dispatch({ type: 'PLAY', player: viewer, cards, target, salvageKind });
    setChoosing(null);
    setSelected(null);
  };
  const phaseText = game.phase === 'reaction' ? 'Reaction window'
    : game.phase === 'choice' ? 'Decision pending'
      : game.phase === 'game_over' ? 'Race complete'
        : myTurn ? 'Your command' : `${active.name}'s turn`;
  const pips = Array.from({ length: 5 }, (_, i) => <i key={i} className={i < game.sunFury ? 'on' : ''} />);

  // Master036 Stage 8 (INTEGRATION.md step 6): the approved plate replaces the legacy
  // WebGL scene while selected — never stacked (scene-contract: GAME owns selection).
  const plate = scenePrefs.backdrop === 'plate';
  const headerCtx: HeaderContext = (game.phase === 'reaction' ? 'reaction'
    : game.phase === 'choice' ? 'choice'
      : game.phase === 'game_over' ? 'results'
        : myTurn ? 'command' : 'waiting') as HeaderContext;
  // Reveal 22 (reveal-contract): every fact derives from authoritative state; the
  // predicate itself is fail-closed — any unknown/absent keeps the gaps compact.
  const scenic = plate && revealEligible({
    enabled: scenePrefs.scenic,
    seated: true, // GameView mounts only for seated views (online spectators get their own screen)
    connected, // online link alive; hotseat passes the default true
    otherCaptainCommand: !myTurn && game.phase === 'command' && game.activePlayer !== viewer,
    noPendingAction: game.phase === 'command' && game.awaiting === null,
    noRequiredDecision: game.phase === 'command' && game.awaiting === null,
    noOverlay: refModel === null && report === null && !blocked, // Reference dialogs + draw reveal
    noPrivateHandoff: !privacy, // the pass-and-play handoff wall is up
    noLocalAction: game.phase === 'command',
    noOwnDeadline: !game.timer || game.timer.seat !== viewer,
  });

  const table = (
    <div className="table v1 lo-controls r1" data-phase={headerCtx} data-tab={tab} data-power-open={showPower ? "true" : undefined}>
      {/* D-038 rung 1: the legacy WebGL solar system — mounted only while selected,
          never alongside the Master036 plate (Stage 8 exclusivity rule). */}
      {!plate && (
        <Suspense fallback={null}>
          <SolarScene game={game} />
        </Suspense>
      )}
      <GameHeader
        context={headerCtx}
        phaseText={phaseText}
        muted={muted}
        onAction={(a) => {
          if (a === 'sound') { startAudio(); setMuted(toggleMuted()); }
          else if (a === 'briefing') openRef('briefing');
          else if (a === 'civilizations') openRef('codex');
          else if (a === 'scene') openScene(); // Stage 8: scene & motion preferences
          else if (a === 'new-game') onNewGame();
        }}
      />

      {/* HUD 17 (task 09 / QA-V-058): one public systems strip — exact engine counts,
          the public top-discard name, real direction words, conditional Fury (numeric +
          pips) and the engine-owned timer slot. Never any hidden-deck content. */}
      {/* Stage 8: data-view mirrors the header context (reveal.css keys the waiting
          gap off it); the non-interactive .scene-space slot exists only under the plate. */}
      <div className="lo-hud hudstrip" data-view={headerCtx}>
        <div className="systems" style={{ '--metric-count': (game.config.modules.sunFury ? 6 : 5) + (game.timer ? 1 : 0) } as CSSProperties}>
          <div className="metric">
            <Glyph id="deck" label="Draw pile" />
            <div><span className="value">{deckSize(game)}</span><span className="label">Deck</span></div>
            <img src={CARD_BACK} alt="" />
          </div>
          <div className="metric">
            <Glyph id="discard" label="Discard pile" />
            <div><span className="value">{game.discard.length}</span><span className="label">Discard</span><span className="top-discard">{topDiscard ? CARD_INFO[topDiscard].name : 'Empty pile'}</span></div>
            {topDiscard && <img src={CARD_FACE[topDiscard]} alt={CARD_INFO[topDiscard].name} />}
          </div>
          <div className="metric">
            <Glyph id="rupture" label="Ruptures left" />
            <div><span className="value">{rupturesLeft}</span><span className="label">Ruptures left</span></div>
          </div>
          <div className="metric">
            <Glyph id="timer" label="Turn" />
            <div><span className="value">{game.turnCount}</span><span className="label">Turn</span></div>
          </div>
          <div className="metric direction">
            <Glyph id={game.direction === 1 ? 'forward' : 'back'} label="Direction" />
            {/* .dir-word: dropped at phone widths (r1-shell ≤540px) — the six-across
                cells cannot hold the word; ↻/↺ + the Direction label stay */}
            <div><span className="value long"><span className="dir-word">{game.direction === 1 ? 'Clockwise' : 'Counter-clockwise'}</span> {game.direction === 1 ? '↻' : '↺'}</span><span className="label">Direction</span></div>
          </div>
          {game.config.modules.sunFury && (
            <div className="metric">
              <Glyph id="sun-fury" label="Sun Fury" />
              <div>
                <span className="value">{game.sunFury}/5</span><span className="label">Sun Fury</span><span className="pips">{pips}</span>
                {/* R1-A01: the rail's duplicated systems panel is gone; the unique useful
                    information it carried (the depth rule) survives exactly once here as
                    the authorized Help 28 tip next to the public metric. */}
                <HelpTip
                  title="About Sun Fury"
                  body="Every contained ☀️ enrages the Sun. From Fury 2 a contained ☀️ must go back within the top 15 cards (Fury 3 → 10, 4 → 7, 5 → 5). Spent fury is public."
                  label="About Sun Fury"
                />
              </div>
            </div>
          )}
          {game.timer && <div className="metric timercell"><TimerBadge game={game} viewer={viewer} hud /></div>}
        </div>
        {/* Stage 8 (HUD 17 contract): the existing non-interactive gap that the approved
            Reveal 22 grows while the table waits on other captains — no spacer anywhere
            else; reveal.css owns every height change. */}
        {plate && <div className="scene-space" aria-hidden="true" />}
      </div>

      <div className="layout">
        {/* R1 stable shell: mobile workspace tabs (Action / Captains / Flight log)
            for ≤1023px — CSS hides this nav and shows all three sections on wide
            screens, so the same DOM serves both layouts. */}
        <nav className="lo-tabs" aria-label="Workspace sections">
          <button type="button" className="lo-btn" aria-pressed={tab === 'hand'} onClick={() => setTab('hand')}>Action</button>
          <button type="button" className="lo-btn" aria-pressed={tab === 'captains'} onClick={() => setTab('captains')}>Captains</button>
          <button type="button" className="lo-btn" aria-pressed={tab === 'log'} onClick={() => setTab('log')}>Flight log</button>
        </nav>
        <aside className="rail">
          <section className="panel">
            <div className="panelhead"><span>CAPTAINS</span><span className="small">{game.config.playerCount} SEATS</span></div>
            <div className="body players">
              {game.players.map((p) => (
                <div key={p.id} className={`player ${p.id === game.activePlayer && game.phase === 'command' ? 'active' : ''} ${p.alive ? '' : 'dead'}`}>
                  <span className="pavatar">
                    {p.faction
                      ? <img src={CAPTAIN_AVATAR[p.faction]} alt="" loading="lazy" />
                      : <Glyph id={humans.includes(p.id) ? 'human' : remote ? 'network' : 'bot'} label={humans.includes(p.id) ? 'Human captain' : remote ? 'Remote captain' : 'AI captain'} />}
                    {p.faction && <Glyph id={p.faction} label={FACTION_POWER[p.faction].planet} />}
                  </span>
                  <div>
                    {/* QA-V-074: the 💤 marker is gone — elimination is carried by the
                        .dead row styling plus the explicit 'derelict' status text. */}
                    <strong>{p.name}</strong>
                    <small>
                      {p.faction ? `${FACTION_POWER[p.faction].planet} · ` : ''}
                      {p.alive ? `${handSize(game, p.id)} cards` : 'derelict'}
                      {game.turnsOwed[p.id] > 0 && <span className="debt"> +{game.turnsOwed[p.id]}<Glyph id="timer" label="turns owed" /></span>}
                      {!p.alive && game.config.modules.derelicts && !p.transmissionUsed && <> · <Glyph id="network" label="Final Transmission armed" /></>}
                    </small>
                    {p.faction && (
                      <span className={p.factionPowerUsed ? 'spent' : 'ready'}>
                        {FACTION_POWER[p.faction].name} · {p.factionPowerUsed ? 'spent' : 'ready'}
                        {/* Help 28 (Stage 4): the once-per-match power summary moved from a native
                            title to a dedicated tip trigger next to the status text. */}
                        <HelpTip
                          title={FACTION_POWER_TIP[p.faction].title}
                          body={FACTION_POWER_TIP[p.faction].body}
                          label={`About ${FACTION_POWER_TIP[p.faction].title}`}
                        />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>

        <main className="main">
          {myTurn && (
            <section className="panel">
              <div className="panelhead" data-power-ready={commandPower ? 'true' : undefined}>
                {powerIdentity ? (
                  <div className="lo-power-head-copy">
                    <span>YOUR HAND</span>
                    <span className="small">{me.name.toUpperCase()} · {me.hand.length} CARDS</span>
                    <span className="lo-power-status" data-power-state={powerState}>{FACTION_POWER[powerIdentity].name} · {powerReason}</span>
                    <HelpTip title={FACTION_POWER_TIP[powerIdentity].title} body={FACTION_POWER_TIP[powerIdentity].body} label={`About ${FACTION_POWER_TIP[powerIdentity].title}`} />
                  </div>
                ) : (
                  <><span>YOUR HAND</span><span className="small">{me.name.toUpperCase()} · {me.hand.length} CARDS</span></>
                )}
                {commandPower && (
                  <button type="button" ref={powerLaunchRef} className="lo-btn lo-power-launch"
                    data-power-launch={commandPower} aria-expanded={showPower}
                    onClick={() => {
                      if (showPower) closePower();
                      else {
                        setSelected(null); setChoosing(null); setBashKind(null);
                        setPowerContext({ viewer, turn: game.turnCount });
                        const panel = handPaneRef.current?.closest('.panel');
                        if (panel) panel.scrollTop = 0;
                      }
                    }}>
                    <Glyph id={showPower ? 'back' : commandPower} label="" />
                    {showPower ? 'Close power choices' : FACTION_POWER[commandPower].name}
                  </button>
                )}
              </div>

              {/* R1-A04: hand and inspection are an INTENTIONAL REPLACEMENT VIEW inside
                  the center workspace (the stacked variant cropped card tops under the
                  owner's screenshots). Both stay mounted in the same grid cell so the
                  rail's browse position and DOM state survive the round trip; the
                  hidden pane is visibility:none + inert (focus-proof, scroll-keeping).
                  Lifecycle effects above own focus/scroll on every transition. */}
              <div className="lo-command-workspace" data-power-open={showPower ? "true" : undefined}>
              <div className="lo-swap" data-show={sel && selInfo ? 'inspect' : 'hand'}>
                <div
                  data-pane="hand"
                  ref={(el) => { handPaneRef.current = el; if (el) el.inert = !!(sel && selInfo); }}
                >
                  {/* Master 036 Hand 18 (Stage 2, INTEGRATION.md step 5): the authorized card
                      rail — stable keys, browse controls, roving focus. Same engine commands
                      as before; only presentation changed. */}
                  <Hand hand={me.hand} selected={sel} onSelect={(id) => { closePower(); setSelected(id); setChoosing(null); }} />
                </div>
                <div
                  data-pane="inspect"
                  hidden={!sel || !selInfo}
                  ref={(el) => { inspectPaneRef.current = el; if (el) el.inert = !(sel && selInfo); }}
                >
                  {/* Master 036 Inspection 19: full card face + rules + command options, fed
                      by commandActions/commandPicker view models that dispatch the identical
                      PLAY/END_TURN_DRAW commands the previous big viewer did. Engine feedback
                      (rejected command reasons) renders in the master's .inspect-status slot. */}
                  {sel && selInfo && (
                    <Inspection
                      card={{ id: sel, name: selInfo.name, category: CATEGORY[sel], blurb: selInfo.blurb, src: CARD_FACE[sel], timing: timingOf(sel) }}
                      count={selN}
                      actions={commandActions(sel, selN, salvageOptions.length)}
                      picker={commandPicker(choosing, { salvageOptions, targets: aliveOthers.map((p) => ({ id: p.id, name: p.name, handCount: handSize(game, p.id) })) })}
                      status={error}
                      onBack={() => { setSelected(null); setChoosing(null); }}
                      onAction={(id) => {
                        if (id === 'scrap') play([sel]);
                        else if (id === 'pair') setChoosing([sel, sel]);
                        else if (id === 'salvage-open') setChoosing(['salvage']);
                        else if (id === 'target-open') setChoosing([sel]);
                        else play([sel]);
                      }}
                      onChoose={(id) => {
                        if (choosing && choosing.length === 1 && choosing[0] === 'salvage') play(['salvage'], undefined, id as CardKind);
                        else if (choosing) play(choosing, Number(id));
                      }}
                      onCancel={() => setChoosing(null)}
                    />
                  )}
                </div>
              </div>
                {showPower && (
                  <aside className="lo-command-power-lane" aria-label="Civilization power choices">
                    <CommandPowerPicker game={game} viewer={viewer} bashKind={bashKind}
                      setBashKind={setBashKind} dispatch={usePower} />
                  </aside>
                )}
              </div>

              {/* R1 stable shell: the End action + command copy moved to the persistent
                  dock row below — rejected-command feedback stays with the hand. */}
              {error && !sel && <div className="outcome red" role="status">{error}</div>}
            </section>
          )}

          {!myTurn && headerCtx !== 'reaction' && (
            /* R1-A05 waiting state: the old oversized SCENARIO panel (big card + two
               ghost slots) is gone. One compact, truthful current-captain card —
               nothing invented — lets the approved solar-system background carry
               the freed vertical space (phase-gated scenic gap in r1-shell.css). */
            <section className="panel">
              <div className="panelhead"><span>STANDBY</span><span className="small">THE GRAND SOLAR RALLY</span></div>
              <div className="waitcard">
                {active.faction && <img className="waitcard-avatar" src={CAPTAIN_AVATAR[active.faction]} alt="" loading="lazy" />}
                <div className="waitcard-copy">
                  <small>Turn {game.turnCount} · {game.direction === 1 ? 'clockwise ↻' : 'counter-clockwise ↺'}</small>
                  <h2>{active.name} is plotting a course…</h2>
                  <p>Be the last flagship still flying. Public activity appears in the flight log.</p>
                  <div className="actions"><TimerBadge game={game} viewer={viewer} /></div>
                </div>
              </div>
            </section>
          )}

          {!myTurn && headerCtx === 'reaction' && (
            /* R1-W03 (third owner playtest, directive §3): ONE coherent
               phase-aware active workspace. The reaction used to be a separate
               shell grid row stacked under the dock while the center showed a
               placeholder — the row crushed the workspace to an 87px strip
               (probe 2026-12-06). The REAL event now renders inside the center
               column: identity, actor/target, provisional outcome, deadline and
               the legal response controls live here, with the captains rail and
               flight log in their columns exactly like the command phase. No
               second controller, no fake state — the same ReactionOverlay, the
               same dispatch. When the overlay itself renders null (solo match,
               bots only), the center simply lets the approved scenery through. */
            <ReactionOverlay game={game} dispatch={dispatch} humans={humans} remote={remote} viewer={viewer} />
          )}
        </main>

        <aside className="right">
          <LogFeed game={game} viewer={viewer} />
        </aside>
      </div>

      {/* R1 stable shell row 4: the persistent command dock — a fixed-size row that
          never moves while the flight log grows, keeping the primary End action on
          screen at every viewport (contracts/r1-stable-gameplay-shell.json). While
          other captains command (and during reaction/choice windows) it stays
          visible but disabled — the reference's waiting behavior. */}
      <footer className="lo-dock panel" data-phase={headerCtx}>
        <div className="lo-dock-info">
          <strong>{myTurn ? `${me.name} — your command` : phaseText}</strong>
          <span className="lo-dock-note">{myTurn
            ? 'Play any number of cards, then draw to end the turn. Drawing is the only way a ☀️ finds you.'
            : 'Public activity appears in the flight log.'}</span>
        </div>
        <button className="primary lo-btn" data-tone="primary" data-dock="end" disabled={!myTurn}
          onClick={() => dispatch({ type: 'END_TURN_DRAW', player: viewer })}>End turn · draw</button>
      </footer>

      <Modals game={game} dispatch={dispatch} report={report} onNewGame={onNewGame} viewer={viewer} humans={humans} remote={remote} />

      {/* R1-A01: the floating corner reference pair is GONE — it duplicated the
          header's Briefing/Civilizations buttons and its fixed box caused hit-test
          problems (D-052). D-023 accessibility is preserved: the header controls are
          stable row 1 and the Reference <dialog> still opens in the top layer above
          every window, including mid-reaction (openRef/closeRef unchanged). */}
      <Reference model={refModel} assets={referenceAsset} onClose={closeRef} />
      {/* Master036 Stage 8: scene & motion preferences — real, persisted settings
          (motion-contract; reveal-contract recommendedDefault OFF). A15: closeScene
          refocuses the Scene header trigger. */}
      <SceneSettings open={sceneOpen} prefs={scenePrefs} onChange={updateScenePrefs} onClose={closeScene} />
      <ReviewFooter />
    </div>
  );
  // The plate host wraps the WHOLE table (`.lo-scene-host` must contain `.lo-hud`
  // for the scene/reveal gap selectors). Legacy mode returns the table unwrapped —
  // exactly the pre-Stage-8 DOM.
  return plate ? (
    <SceneBackdrop privacy={privacy} scenic={scenic} mode={scenePrefs.motion} paused={scenePrefs.paused}>
      {table}
    </SceneBackdrop>
  ) : table;
}
