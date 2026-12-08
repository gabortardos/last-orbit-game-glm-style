import { useCallback, useEffect, Fragment, useRef, useState } from 'react';
import { CARD_INFO, canAxialTilt, canCourtFavor, canRespond, canRingWall, eligibleReactorIds, furyDepthLimit, openRespondents, visibleLogFor } from '@last-orbit/game-core';
import type { CardKind, Command, LogEntry, MatchReport } from '@last-orbit/game-core';
import { deckSize, handSize } from '../online/types';
import type { ClientGame, PendingTimer } from '../online/types';
import { CAPTAIN_PORTRAIT, CARD_FACE, ENV_BACKGROUND } from './visualAssets';
import { GLYPH } from './glyphs';
import Glyph from './Glyph'; // Master036 Stage 9 (QA-V-074): approved pictograms replace emoji literals
import Hand from './Hand';
import Inspection from './Inspection';
import { CATEGORY, timingOf } from './handModel'; // Session A (QA-V-087): read-only inspection view model
import HelpTip from './Help'; // Master036 Stage 4: Help 28 dedicated tips (QA-V-069 contract)
import { REACTION_HELP, overrideHelp, redirectHelp } from './helpTexts';
import { FACTION_POWER } from './factions';

/**
 * M3 online hardening — live countdown for the server-armed deadline on the
 * current snapshot. Derives the client/server clock skew from `at`/`now` (same
 * LAN, so it is near-zero; still beats showing a frozen number), then ticks
 * locally at 4 Hz. Hotseat has no timers → timer undefined → null.
 */
export function useRemaining(timer: PendingTimer | null | undefined): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const at = timer?.at; // new identity only when a fresh snapshot arrives → stable effect deps
  const now = timer?.now;
  useEffect(() => {
    if (at === undefined || now === undefined) { setLeft(null); return; }
    const skew = now - Date.now();
    const end = at - skew;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const iv = setInterval(tick, 250);
    return () => clearInterval(iv);
  }, [at, now]);
  return left;
}

/** SVG ring that drains as the deadline approaches — red pulse in the last 10 s. */
export function CountdownRing({ total, left, size = 36 }: { total: number; left: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;
  const urgent = left <= 10;
  return (
    <span className={`timerring ${urgent ? 'urgent' : ''}`} role="timer" aria-label={`${left} seconds left`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          className="ring-fg"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
        />
      </svg>
      <b>{left}</b>
    </span>
  );
}

/**
 * The one countdown surface every online screen shares:
 *  - the decision is OURS → the draining ring (reaction window, choice modals, own turn)
 *  - it's someone else's  → a quiet "⏱ name — Ns" line/chip (turn display, others' windows)
 * Renders nothing in hotseat (no server timers there).
 */
export function TimerBadge({ game, viewer, hud }: { game: ClientGame; viewer?: number; hud?: boolean }) {
  const t = game.timer;
  const left = useRemaining(t);
  if (!t || left === null) return null;
  const mine = viewer !== undefined && t.seat === viewer;
  const name = game.players[t.seat]?.name ?? `Seat ${t.seat + 1}`;
  const label = mine
    ? t.kind === 'turn' ? 'your move' : 'your call'
    : t.kind === 'turn' ? `${name}'s turn` : `${name} deciding`;
  if (hud) return <span className={`chip timer ${mine ? 'mine' : ''}`}><Glyph id="timer" label="" /> {label} — {left}s</span>;
  return mine
    ? (
      <div className="timerline">
        <CountdownRing total={t.ms} left={left} />
        <span className="hint">{label} — the server flies it for you when the ring runs out</span>
      </div>
    )
    : <p className="hint dim"><Glyph id="timer" label="" /> {label} — {left}s.</p>;
}

/** The Grand Solar Rally ending ceremony — the approved results presentation
 *  (prototypes/results-v1), full screen: winner portrait on their homeworld,
 *  serif headline, race stats as tiles, the final table, then the actions.
 *  A defeat (everyone burned) gets the muted, non-gold variant. */
export function Ceremony({ game, report, onNewGame, viewer }: { game: ClientGame; report: MatchReport; onNewGame: () => void; viewer?: number }) {
  const winner = game.winner !== null ? game.players[game.winner] : null;
  // Results 30 viewer semantics (docs/parents/030 results-contract): a known
  // winner seat gets the Victory presentation, a known authorized non-winner
  // gets the Defeat variant; the shared hotseat screen has no single viewer
  // (explicit null → the group celebration — never infer a viewer from
  // activePlayer). Spectators don't reach this surface yet (docs/17).
  const lost = winner !== null && viewer !== undefined && viewer !== game.winner;
  const loser = lost ? game.players[viewer as number] : null;
  const download = () => {
    const blob = new Blob([JSON.stringify({
      config: game.config,
      report,
      finalHands: game.players.map((p) => ({ name: p.name, cards: [...p.hand] })),
      deckRemaining: game.deck.length,
      discard: [...game.discard],
      log: game.log,
      exportedAt: new Date().toISOString(),
    }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `last-orbit-match-${game.config.seed}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const stats: [string, string][] = [
    ['Turns flown', String(report.turns)],
    ['Ruptures contained / fatal', `${report.rupturesContained} / ${report.rupturesFatal}`],
    ['First elimination', report.firstElimTurn !== null ? `turn ${report.firstElimTurn}` : '—'],
    ['Final Sun Fury', `${report.finalFury} / 5`],
    ['Overrides played (cancelled)', `${report.overridesPlayed} (${report.cancelledActions})`],
    ['Tallest override stack', String(report.maxOverrideStack)],
    ['Flybys (max debt)', `${report.flybysPlayed} (${report.maxDebt})`],
    ['Comeback win', report.comeback ? 'yes' : 'no'],
    ['Turns per captain', report.turnsPerPlayer.join(' / ')],
    ['Winner’s final hand', `${report.winnerHandSize} cards`],
  ];
  return (
    <div className={`lo-victory ${winner === null || lost ? 'vr-defeat' : ''}`}>
      <div className="vr-back" aria-hidden="true">
        {/* Results 30: defeat keeps the neutral classic-solar plate, victory the winner homeworld. */}
        {lost ? (
          <img src="/visual/LO-UI-MENU-BG-002.webp" alt="" />
        ) : (
          winner?.faction && <img src={ENV_BACKGROUND[winner.faction]} alt="" />
        )}
      </div>
      <div className="vr-wrap">
        <div className="vr-brand">
          <img className="vr-emblem" src="/visual/LO-BRAND-11-EMBLEM-GOLD.svg" alt="" />
          <img className="vr-wordmark" src="/visual/LO-BRAND-11-LOCKUP-HORIZONTAL-LIGHT.svg" alt="LAST ORBIT" />
          <span>Final reckoning</span>
        </div>
        <div className="vr-hero">
          <span className="vr-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: lost ? GLYPH.disabled : winner ? GLYPH.victory : GLYPH.derelict }} />
          <p className="vr-eyebrow">The Grand Solar Rally · Final Reckoning</p>
          {winner && lost ? (
            <>
              <h1>Defeat</h1>
              <h2>{winner.name} wins the Grand Solar Rally!</h2>
              <p>Your flagship is disabled and being towed home.</p>
              <p className="vr-tow">{loser?.name ?? 'Your captain'} · Tow service dispatched</p>
            </>
          ) : winner ? (
            <>
              {/* QA-V-074: no leading emoji here — the hero .vr-glyph span above already
                  carries the approved victory/disabled/derelict pictogram. */}
              <h1>{winner.name} wins</h1>
              <h2>the Grand Solar Rally!</h2>
              <p>{winner.faction && `${FACTION_POWER[winner.faction].planet} · `}the last flagship still flying.</p>
            </>
          ) : (
            <>
              <h1>The Sun claimed the Rally.</h1>
              <p className="vr-tow">No flagship came home.</p>
            </>
          )}
        </div>
        <div className="vr-stage">
          <section className="vr-champion" aria-label="Champion">
            <p className="vr-section-label">{winner ? 'Champion' : 'No survivors'}</p>
            {winner && winner.faction ? (
              <>
                <figure className="vr-portrait">
                  <img src={CAPTAIN_PORTRAIT[winner.faction]} alt={`${winner.name}, ${FACTION_POWER[winner.faction].planet}`} />
                </figure>
                <div className="vr-identity">
                  <h3>{winner.name}</h3>
                  <p>{FACTION_POWER[winner.faction].planet.toUpperCase()}</p>
                </div>
              </>
            ) : (
              <figure className="vr-portrait">
                <span className="vr-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GLYPH.derelict }} />
              </figure>
            )}
          </section>
          <section className="vr-report" aria-label="Match report">
            <p className="vr-section-label">Match report</p>
            <dl className="vr-metrics">
              {stats.map(([label, value]) => (
                <div key={label} className="vr-metric"><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            <div className="vr-turns">
              <h3>Final standings</h3>
              <table>
                <thead><tr><th>Captain</th><th>Cards</th></tr></thead>
                <tbody>
                  {game.players.map((p) => (
                    <tr key={p.id} data-defeated={!p.alive}>
                      <td>{p.name}{p.alive ? '' : ' — towed home'}</td>
                      {/* QA-V-070: authorized public handSizes online, real hands hotseat — never a fabricated zero. */}
                      <td>{handSize(game, p.id)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <div className="vr-actions">
          <button type="button" className="lo-btn" data-tone="primary" onClick={onNewGame}>New game</button>
          <button type="button" className="lo-btn" data-tone="quiet" onClick={download}><Glyph id="export" label="" /> Export metrics JSON</button>
        </div>
        <p className="vr-note">The export carries the seed, final hands, deck + discard state and the full flight log.</p>
      </div>
    </div>
  );
}

/** Master ov-timer box driven by the live server deadline (online matches only). */
function OverlayTimer({ game, viewer, className = 'ov-timer' }: { game: ClientGame; viewer?: number; className?: string }) {
  const t = game.timer;
  const left = useRemaining(t);
  if (!t || left === null) return <span className={className} hidden />;
  const mine = viewer !== undefined && t.seat === viewer;
  const name = game.players[t.seat]?.name ?? `Seat ${t.seat + 1}`;
  const label = mine ? (t.kind === 'turn' ? 'your move' : 'your call') : t.kind === 'turn' ? `${name}'s turn` : `${name} deciding`;
  return <span className={className}>{`${label} · ${left}s`}</span>;
}

/** Master split timer box (.rx-timer / .rp-timer): label + seconds spans. */
function SplitTimer({ game, viewer, box, labelClass }: { game: ClientGame; viewer?: number; box: string; labelClass: string }) {
  const t = game.timer;
  const left = useRemaining(t);
  const live = !!t && left !== null;
  const mine = t && viewer !== undefined && t.seat === viewer;
  const name = t ? game.players[t.seat]?.name ?? `Seat ${t.seat + 1}` : '';
  const text = live ? (mine ? (t!.kind === 'turn' ? 'your move' : 'your call') : t!.kind === 'turn' ? `${name}'s turn` : `${name} deciding`) : '';
  return (
    <div className={box} hidden={!live}>
      <span className={labelClass}>{text}</span>
      <strong>{live ? `${left}s` : ''}</strong>
    </div>
  );
}

/** Shared horizontal-rail nav state (master scan/choice/discard rails): edge-disabled
 *  buttons + card-step scrolling. Effects are client-only; SSR renders the defaults. */
function useRailNav() {
  const railRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ prev: true, next: false });
  const sync = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    setEdges({ prev: rail.scrollLeft <= 1, next: rail.scrollLeft >= max - 1 });
  }, []);
  useEffect(() => {
    sync();
    const rail = railRef.current;
    if (!rail || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => (rail.isConnected ? sync() : ro.disconnect()));
    ro.observe(rail);
    return () => ro.disconnect();
  }, [sync]);
  const move = (d: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const card = rail.firstElementChild as HTMLElement | null;
    const step = card ? card.getBoundingClientRect().width + 14 : 244;
    rail.scrollBy({ left: d * step, behavior: 'instant' as ScrollBehavior });
    sync();
  };
  return { railRef, edges, move, sync };
}

export function DrawReveal({ game, reveal, solo, onDone, nextNote }: {
  game: ClientGame;
  reveal: { player: number; card: CardKind };
  solo?: boolean; // solo vs AI: nobody to pass to — the bots take it from here
  onDone: () => void;
  nextNote?: string; // online: who's next, in this screen's words
}) {
  const p = game.players[reveal.player];
  const info = CARD_INFO[reveal.card];
  const stillMe = game.phase === 'command' && game.activePlayer === reveal.player;
  const note = nextNote ?? (stillMe ? 'You owe another turn — stay at the controls.' : solo ? `Next up: ${game.players[game.activePlayer]?.name ?? '—'} 🤖 — watch their move in the log.` : `Next up: ${game.players[game.activePlayer]?.name ?? '—'} — then pass the device.`);
  return (
    <section className="lo-overlays" data-kind="draw" aria-label="Private reveal · read only">
      <header className="ov-head">
        <div>
          <p className="ov-kicker">PRIVATE REVEAL · READ ONLY</p>
          <h1>{p.name} drew</h1>
          <p>The drawn card is private information to its captain.</p>
        </div>
        <OverlayTimer game={game} viewer={reveal.player} />
      </header>
      <div className="ov-reveal">
        <div className="ov-reveal-copy">
          <p className="ov-kicker">DRAWN CARD</p>
          <h2>{info.name}</h2>
          <p>{info.blurb}</p>
          <p className="ov-note">{note}</p>
          <button type="button" className="lo-btn" data-tone="primary" onClick={onDone}>Got it · hide</button>
        </div>
        <img className="ov-art" src={CARD_FACE[reveal.card]} alt={info.name} draggable={false} />
      </div>
    </section>
  );
}

/** Privacy gate between captains (pass-and-play) — the master handoff surface:
 *  full-screen dialog, portrait, explicit Ready confirm (no tap-through). */
export function HandoffGate({ game, player, onDone }: { game: ClientGame; player: number; onDone: () => void }) {
  const p = game.players[player];
  return (
    <section className="lo-overlays" data-kind="handoff" role="dialog" aria-modal="true" aria-label="Private captain handoff">
      <div className="ov-handoff-body">
        {p.faction && <img className="ov-portrait" src={CAPTAIN_PORTRAIT[p.faction]} alt="" width={600} height={800} draggable={false} />}
        <div>
          <p className="ov-kicker">INCOMING CAPTAIN</p>
          <h2 className="ov-name">🛰️ {p.name}</h2>
          <p>Your turn: play any cards you like, then <b>draw to end the turn</b>. Goal: be the last flagship flying. Everyone else — eyes off the screen.</p>
          <button type="button" className="lo-btn" data-tone="primary" onClick={onDone}>Ready · show my screen</button>
        </div>
      </div>
    </section>
  );
}

/** Master anchors: jump the viewport to the flight log while the modal stays put.
    R1 shell (contracts/r1-stable-gameplay-shell.json + D-053 audit): the shell is
    a viewport-locked grid, so there is no document anchor to jump — but the log
    is a real, always-mounted workspace section. The control therefore (1) asks
    the shell to reveal the log section (on ≤1023px the tabs may be showing the
    hand or captains), (2) scrolls the log's own container to the newest entry
    and (3) moves focus to the log scroller. The legacy document scroll is kept
    for the pre-R1 fallback. */
const scrollToLog = () => {
  if (typeof document === 'undefined') return;
  const r1panel = document.querySelector<HTMLElement>('.r1 .logpanel');
  if (!r1panel) {
    document.querySelector('.logpanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  document.dispatchEvent(new CustomEvent('lo:workspace', { detail: 'log' }));
  const scroller = r1panel.querySelector<HTMLElement>('.lo-log-scroll');
  if (scroller) {
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
    scroller.focus({ preventScroll: true });
  }
  r1panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

const reasonText = (r: string): string => ({
  flyby: 'Forced Flyby', burn: 'Emergency Burn', reversal: 'Course Reversal', scan: 'Deep-Space Scan',
  slingshot: 'Gravity Slingshot', boarding: 'Boarding Party', pair: 'Component pair steal',
  requisition: 'Emergency Requisition', salvage: 'Salvage Operation',
  scrap: 'Component scrap (peek)', ion_surge: 'Ion Surge', tractor: 'Tractor Snag',
} as Record<string, string>)[r] ?? r;

/** The public event feed, filtered by visibility. */
export function LogFeed({ game, viewer }: { game: ClientGame; viewer?: number }) {
  const v = viewer ?? game.activePlayer;
  // Shared privacy projection (QA-V-068 repair): the exact same rules online and
  // hotseat — public entries stay public, { only: seat } entries go to their seat
  // alone, and card identities are masked for seats with no authorized sight of
  // them ('draw' since the P4 round; 'give' as of Master036 integration).
  const visible = visibleLogFor(game.log, v);
  // PT feedback (2026-10-25): the FULL match history stays reachable — no 40-line cap,
  // and the autoscroll only fires when the reader is already near the bottom, so
  // scrolling back through history is never yanked away by a fresh entry.
  const feed = visible.map(fmtEntry(game)).filter(Boolean);
  const ref = useRef<HTMLDivElement>(null);
  const reader = useRef<number>(v);
  const following = useRef(true);
  const pinGuard = useRef(0);
  const pinnedTo = useRef(-1); // the scrollTop our last pin was aiming at
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const atBottom = () => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    const onScroll = () => {
      // A pin we issued ourselves must not be read as "the reader moved".
      // One scrollTo can emit SEVERAL scroll events (animation frames, anchor
      // adjustments); a single-shot flag would let the second one be misread
      // as a mid-flight user scroll (gap ≥48 → following=false forever), which
      // is exactly the "pinned at 60, dead by 150" flake. The 250ms window
      // absorbs every event the pin itself produces — identified by matching
      // the offset the pin aimed at. A GENUINE user wheel/touch during the
      // window lands at a different offset and is honored immediately (A03:
      // never swallow a real scroll just because an append just happened).
      if (performance.now() < pinGuard.current) {
        if (pinnedTo.current < 0 || Math.abs(el.scrollTop - pinnedTo.current) > 4) {
          following.current = atBottom();
        }
        return;
      }
      following.current = atBottom();
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // R1 A03/A04: `following` is a sticky boolean, not a measured offset —
    // turn boundaries append multi-line batches in ONE commit (a snag logs 2+,
    // a combat exchange 6+), and any window re-measured after the fact
    // misreads a follower as "walked away", then remembers the stale gap and
    // never pins again (the cascade that lost the tail in the 130+ event
    // races). Only a REAL user scroll (the listener above) may clear it.
    // Hotseat handoff: when command passes to another captain the READER
    // changes — their authorized view is filtered differently, so the previous
    // reader's offset is meaningless mid-log; the new reader EXPLICITLY starts
    // following (the flag is reset here, not left stale by the previous
    // reader's browsing) and is pinned to the newest events. A reader who
    // deliberately scrolled back keeps their position — history browsing is
    // never yanked by unrelated interface-state changes (PT feedback
    // 2026-10-25): only a reader CHANGE resets, never a phase/tab/panel flip.
    const readerChanged = reader.current !== v;
    reader.current = v;
    if (readerChanged) following.current = true;
    if (following.current || readerChanged) {
      pinnedTo.current = el.scrollHeight - el.clientHeight;
      pinGuard.current = performance.now() + 250;
      el.scrollTo({ top: el.scrollHeight });
    }
  }, [feed.length, v]);
  return (
    <aside className="lo-consistency logpanel" aria-label="flight log">
      <h2 className="lo-panel-title">Flight log<span className="lo-meta">{visible.length} events · full history</span></h2>
      {/* R1 stable shell: this inner div is the log's own scroll container — the
          panel column caps it, never the document. The reader-position and
          near-bottom autoscroll logic below is unchanged. tabIndex=-1 makes it
          a legal programmatic focus target for the Flight-log controls. */}
      <div ref={ref} className="lo-log-scroll" tabIndex={-1} aria-live="polite" aria-relevant="additions">
        {feed.map((line, i) => (
          line.startsWith('☀️') || line.startsWith('💥') || line.startsWith('🏆')
            ? <p key={i} className="lo-log-line"><strong className="lo-log-emphasis">{line}</strong></p>
            : <p key={i} className="lo-log-line">{line}</p>
        ))}
      </div>
    </aside>
  );
}

function fmtEntry(game: ClientGame) {
  const name = (id: unknown): string => game.players[id as number]?.name ?? '?';
  const cardNames = (ks: CardKind[]): string => ks.map((k) => `${CARD_INFO[k].emoji} ${CARD_INFO[k].name}`).join(' + ');
  return (e: LogEntry): string => {
    const d = e.data ?? {};
    switch (e.type) {
      case 'game_start': return `The Rally begins — ${d.playerCount} captains. ${name(d.first)} takes the first orbit.`;
      case 'turn_start': return `▸ ${name(d.player)}'s turn${d.debt ? ` (owes ${d.debt} extra)` : ''}`;
      case 'play': return `${name(d.player)} plays ${cardNames(d.cards as CardKind[])}${d.target !== undefined ? ` → ${name(d.target)}` : ''}${d.salvage ? ` (${CARD_INFO[d.salvage as CardKind].name})` : ''}`;
      case 'override': return `📡 ${name(d.player)} overrides! (stack ${d.stack})`;
      case 'transmission': return `📡 ${name(d.player)}'s ghost signal crackles…`;
      case 'pending_cancelled': return `Action cancelled by override.`;
      case 'draw': return `${name(d.player)} draws a card (${d.deckLeft} left in deck)`;
      case 'rupture_reveal': return `☀️ SOLAR RUPTURE tears open on ${name(d.player)}'s flagship!`;
      case 'fury_up': {
        const f = Number(d.fury);
        const lim = f >= 2 ? furyDepthLimit(f) : null;
        return `🌞 The Sun rages — Fury ${f}/5${lim ? ` (contained ☀️ must go back within the top ${lim} cards)` : ''}`;
      }
      case 'contained': return `🛡️ ${name(d.player)} contains the rupture!`;
      case 'eliminated': return `💥 ${name(d.player)}'s flagship is disabled and towed home.`;
      case 'flyby_debt': return `🚀 ${name(d.player)} owes ${d.amount} turn(s) — Forced Flyby!`;
      case 'turn_skipped': return `${name(d.player)} ends a turn without drawing.`;
      case 'direction': return `↔️ Play direction reversed!`;
      case 'steal': return `🪝 ${name(d.to)} steals a random card from ${name(d.from)}!`;
      case 'steal_card': return `🪝 You got: ${CARD_INFO[d.card as CardKind].name}.`;
      case 'give': return `🤝 ${name(d.from)} gives a card to ${name(d.to)}.`;
      case 'fizzle': return `…their hand is empty. Nothing happens.`;
      case 'scan_seen': return `🔭 You saw the top ${(d.cards as CardKind[]).length} cards.`;
      case 'salvage_take': return `♻️ ${name(d.player)} salvages ${CARD_INFO[d.card as CardKind].name}.`;
      case 'reshuffle': return `🌀 Discard pile reshuffled into the deck.`;
      case 'skip_draw': return `No cards left to draw — turn ends.`;
      case 'storm_hit': return `☄️ MICROMETEOROID STORM rakes ${name(d.player)}'s hull!`;
      case 'storm_fizzle': return `…their hand is empty. The storm howls past, harmless.`;
      case 'storm_discard': return `☄️ ${name(d.player)} jettisons ${CARD_INFO[d.card as CardKind].name} to lighten the load.`;
      case 'wind_bonus': return `🌟 Solar Wind at ${name(d.player)}'s back — an extra card, drawn!`;
      case 'deflect': return `↪️ ${name(d.by)} deflects the ${reasonText(String(d.reason))} → ${name(d.to)}${d.growth ? ` — payload +${d.growth}!` : ''}`;
      case 'surge_hit': return `⚡ Ion Surge hits ${name(d.target)} — ${d.count} card${Number(d.count) > 1 ? 's' : ''} jettisoned!`;
      case 'forced_discard': return `   💨 ${CARD_INFO[d.card as CardKind].emoji} ${CARD_INFO[d.card as CardKind].name} — gone.`;
      case 'snag_hit': return `🧲 Tractor Snag! ${name(d.target)} must discard ${d.discardCount} card${Number(d.discardCount) > 1 ? 's' : ''} (keep ${d.keep}).`;
      case 'snag_discard': return `🧲 ${name(d.player)} lets go of ${cardNames(d.cards as CardKind[])}.`;
      case 'scrap_seen': return `🔧 Scrap peek — the top card is ${cardNames(d.cards as CardKind[])}.`;
      case 'kit_bash': return `🌍 ${name(d.player)} kit-bashes ${CARD_INFO[d.card as CardKind].name} into a full pair — siphon aimed at ${name(d.target)}!`;
      case 'ring_wall': return `♄ ${name(d.by)} raises the Ringwall — the theft fizzles on the rings.`;
      case 'axial_tilt': return `♅ ${name(d.by)} tilts sideways — the attack slides off${d.to !== undefined ? ` to ${name(d.to)}` : ''}, un-grown.`;
      case 'deep_sight': return `♆ You saw the top ${(d.cards as CardKind[]).length} cards.`;
      case 'win': return `🏆 ${name(d.player)} wins the Grand Solar Rally!`;
      default: return '';
    }
  };
}

export function ReactionOverlay({ game, dispatch, humans, remote, viewer }: {
  game: ClientGame;
  dispatch: (c: Command) => void;
  humans?: number[]; // solo vs AI: bots decide on their own; only the human's row is interactive
  remote?: boolean; // online: the other rows are captains on their own screens, not bots
  viewer?: number; // the seat this screen belongs to — their hand must stay readable while deciding (PT feedback 2026-10-25)
}) {
  const [redirect, setRedirect] = useState<'card' | 'flare' | 'tilt' | null>(null); // ↪️ Deflector, ☿ Flare Skip or ♅ Axial Tilt chooser
  // R1-W03: the authorized hand is INTENTIONAL SECONDARY access in the reaction —
  // closed by default so the legal response controls keep the primary space; the
  // reader opens it deliberately and the event head + controls stay pinned while
  // browsing (no loss of event context).
  // Scope review state to the actual authorized responder, not the turn alone.
  const [reviewOwner, setReviewOwner] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ owner: string; card: CardKind } | null>(null);
  const reviewRoot = useRef<HTMLDivElement>(null);
  const lastTile = useRef<{ owner: string; card: CardKind } | null>(null);
  const reviewKey = `${game.turnCount}:${game.pending?.initiator}:${game.pending?.reason}:${viewer}`;
  const reviewHand = viewer !== undefined && game.phase === 'reaction' && openRespondents(game).includes(viewer)
    ? game.players[viewer].hand : [];
  const reviewOpen = reviewOwner === reviewKey && reviewHand.length > 0;
  const rxSel = reviewOpen && selection?.owner === reviewKey && reviewHand.includes(selection.card) ? selection.card : null;
  useEffect(() => {
    if (!reviewOpen) { lastTile.current = null; return; }
    if (rxSel) {
      lastTile.current = { owner: reviewKey, card: rxSel };
      reviewRoot.current?.querySelector<HTMLElement>('[data-inspect-back]')?.focus({ preventScroll: true });
    } else if (lastTile.current?.owner === reviewKey) {
      reviewRoot.current?.querySelector<HTMLElement>(`[data-card-id="${lastTile.current.card}"]`)?.focus({ preventScroll: true });
      lastTile.current = null;
    }
  }, [reviewOpen, reviewKey, rxSel]);
  useEffect(() => { setReviewOwner(null); setSelection(null); setRedirect(null); }, [reviewKey]);
  if (game.phase !== 'reaction' || !game.pending) return null;
  const pending = game.pending;
  const undecided = openRespondents(game); // includes a bounced-back initiator holding a live ↪️ (D-022)
  const standingDown = eligibleReactorIds(game).filter((id) => pending.passed.includes(id) && !canRespond(game, id));
  const solo = humans !== undefined && humans.length === 1;
  if (solo && !undecided.some((id) => humans.includes(id))) return null; // bots resolve themselves in the log
  const stack = pending.overrides.length;
  const cancelled = stack % 2 === 1; // odd stack = action is cancelled
  const target = pending.target !== undefined ? game.players[pending.target] : null;
  return (
    <section className="lo-reaction" data-review={reviewOpen} aria-label="Reaction window">
      <header className="rx-head">
        <div>
          <p className="rx-kicker">Incoming signal · Reaction window</p>
          <h1>{reasonText(pending.reason)}</h1>
          <p className="rx-muted">{undecided.length > 0 ? 'Response required' : 'Awaiting other captains'}</p>
        </div>
        <SplitTimer game={game} viewer={viewer} box="rx-timer" labelClass="rx-muted" />
      </header>
      {/* R1-W03: the event body scrolls INSIDE the pinned reaction frame — identity
          (rx-head) and the legal response controls (rx-local) never leave the
          viewport while the reader scrolls extended outcome copy or opens the
          secondary hand below. */}
      <div className="rx-scroll" tabIndex={reviewOpen ? 0 : -1} role="region" aria-label="Incoming action and outcome details">
      <div className="rx-event">
        <span className="glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GLYPH.attack }} />
        <div>
          <h2>
            {game.players[pending.initiator].name} plays {reasonText(pending.reason)}
            {target && <> — target: <b>{target.name}</b>{pending.growth ? <b className="red">{` — payload +${pending.growth}!`}</b> : null}</>}
          </h2>
        </div>
      </div>
      <section className="rx-outcome" data-cancelled={cancelled}>
        <div>
          <p className="rx-kicker">Provisional outcome</p>
          <h2>{cancelled ? 'Action cancelled' : 'Action will happen'}</h2>
        </div>
        <span className="rx-stack">
          {stack === 0
            ? 'No Overrides yet'
            : `${stack} Override${stack > 1 ? 's' : ''} — ${cancelled ? 'odd, cancelled' : 'even, happens'}`}
        </span>
        <p className="rx-muted">
          Every Override <b>flips</b> the outcome (even = happens, odd = cancelled). After each Override everyone
          else may respond again — that&apos;s why you&apos;re still asked: your Override could flip it back.
          {pending.deflectors?.length ? (
            <> ↪️ Deflected {pending.deflectors.length}× — each hop grows the payload (destruction +1; theft only moves). One Override still kills the <b>whole chain</b>, cards and all.</>
          ) : null}
        </p>
      </section>
      {standingDown.length > 0 && (
        <p className="rx-muted">
          💤 Standing down — no response possible (no 📡, no ↪️ for them): {standingDown.map((id) => game.players[id].name).join(', ')}.
        </p>
      )}
      </div>
        {/* R1-W03: the legal response controls are PINNED outside the scroll zone —
            they stay reachable while the reader scrolls the event body or opens
            the secondary hand below (flex column order: head, rx-scroll,
            rx-local, rx-public, rx-links, rx-hand). */}
        <div className="rx-local" aria-label="Responses on this device">
        {undecided.map((id) => {
          const p = game.players[id];
          const isTarget = pending.target === id;
          const isInitiator = id === pending.initiator; // deflect-only when the attack bounces back at them (D-022)
          const inChain = (pending.deflectors ?? []).includes(id); // ↪️ and ☿ share the once-per-chain limit
          const canDeflectCard = isTarget && p.alive && p.hand.includes('deflector') && !inChain;
          const canFlare = isTarget && p.alive && p.faction === 'flareskip' && !p.factionPowerUsed && !inChain;
          const canFavor = isTarget && p.alive && canCourtFavor(game, id); // D-031 ♀: flips a 🤝 back at the initiator
          const canWall = isTarget && p.alive && canRingWall(game, id); // D-033 ♄: thefts die on the rings
          const canTilt = isTarget && p.alive && canAxialTilt(game, id); // D-033 ♅: attacks slide off, un-grown
          if (viewer !== undefined ? id !== viewer : solo && !humans.includes(id)) {
            if (reviewOpen) return null; // public status is already in rx-public
            return (
              <p key={id} className="rx-muted">
                {p.name} <Glyph id={humans?.includes(id) ? 'human' : remote ? 'network' : 'bot'} label={humans?.includes(id) ? 'Human captain' : remote ? 'Remote captain' : 'AI captain'} />{isTarget && <> <Glyph id="target" label="Current target" /></>} — {remote ? 'answering on their screen…' : 'deciding…'}
              </p>
            );
          }
          if (redirect && isTarget) {
            const mode = redirect; // 'card' = Deflector · 'flare' = Flare Skip power · 'tilt' = Axial Tilt power
            const glyphId = mode === 'flare' ? 'flareskip' : mode === 'tilt' ? 'axialtilt' : 'deflector'; // QA-V-074: approved pictogram, not the ☿/♅/↪️ literals
            const lead = mode === 'flare'
              ? 'Flare Skip — send it at (free, once per match):'
              : mode === 'tilt'
                ? 'Axial Tilt — it slides to (no growth, once per match):'
                : 'Send it at:';
            return (
              <article key={id} className="rx-row" data-local="true">
                <div className="rx-row-head">
                  <h3>{p.name} <Glyph id={glyphId} label="" /></h3>
                </div>
                <div className="rx-picker">
                  <p className="rx-muted">{lead}</p>
                  <div className="rx-actions">
                    {game.players.filter((q) => q.alive && q.id !== id).map((q) => {
                      // Help 28 (Stage 4): per-target consequence tip — verbatim old title copy.
                      const tip = redirectHelp(q.name, mode === 'tilt' ? 'tilt' : (pending.reason === 'ion_surge' || pending.reason === 'tractor') ? 'grow' : 'plain');
                      return (
                        <Fragment key={q.id}>
                          <button
                            type="button"
                            className="lo-btn"
                            onClick={() => {
                              setRedirect(null);
                              dispatch(mode === 'flare'
                                ? { type: 'FLARE_SKIP', player: id, target: q.id }
                                : mode === 'tilt'
                                  ? { type: 'AXIAL_TILT', player: id, target: q.id }
                                  : { type: 'DEFLECT', player: id, target: q.id });
                            }}
                          >
                            {q.name} ({handSize(game, q.id)})
                          </button>
                          <HelpTip title={tip.title} body={tip.body} label={`About redirect target ${q.name}`} />
                        </Fragment>
                      );
                    })}
                    <button type="button" className="lo-btn" data-tone="quiet" onClick={() => setRedirect(null)}>Cancel redirect</button>
                  </div>
                </div>
              </article>
            );
          }
          const hasCard = p.hand.includes('override');
          return (
            <article key={id} className="rx-row" data-local="true">
              <div className="rx-row-head">
                <h3>{p.name}</h3>
                {isTarget && <span className="rx-chip">Current target</span>}
                {isInitiator && <span className="rx-chip">Initiator</span>}
                {!p.alive && <span className="rx-chip">Derelict</span>}
              </div>
              <div className="rx-actions">
              {canDeflectCard && (
                <button
                  type="button"
                  className="lo-btn"
                  data-action="DEFLECT"
                  data-seat={id}
                  onClick={() => setRedirect('card')}
                >
                  <Glyph id="deflector" label="" /> Deflect — pass it on +1
                </button>
              )}
              {canDeflectCard && (
                <HelpTip title={REACTION_HELP.deflect.title} body={REACTION_HELP.deflect.body} label={`About ${REACTION_HELP.deflect.title}`} />
              )}
              {canFlare && (
                <button
                  type="button"
                  className="lo-btn"
                  data-action="FLARE_SKIP"
                  data-seat={id}
                  onClick={() => setRedirect('flare')}
                >
                  <Glyph id="flareskip" label="" /> Flare Skip — free redirect +1
                </button>
              )}
              {canFlare && (
                <HelpTip title={REACTION_HELP.flareSkip.title} body={REACTION_HELP.flareSkip.body} label={`About ${REACTION_HELP.flareSkip.title}`} />
              )}
              {canFavor && (
                <button
                  type="button"
                  className="lo-btn"
                  data-action="COURT_FAVOR"
                  data-seat={id}
                  onClick={() => dispatch({ type: 'COURT_FAVOR', player: id })}
                >
                  <Glyph id="courtier" label="" /> Court Favor — flip the tribute
                </button>
              )}
              {canFavor && (
                <HelpTip title={REACTION_HELP.courtFavor.title} body={REACTION_HELP.courtFavor.body} label={`About ${REACTION_HELP.courtFavor.title}`} />
              )}
              {canWall && (
                <button
                  type="button"
                  className="lo-btn"
                  data-action="RING_WALL"
                  data-seat={id}
                  onClick={() => dispatch({ type: 'RING_WALL', player: id })}
                >
                  <Glyph id="ringwall" label="" /> Ringwall — the rings eat it
                </button>
              )}
              {canWall && (
                <HelpTip title={REACTION_HELP.ringWall.title} body={REACTION_HELP.ringWall.body} label={`About ${REACTION_HELP.ringWall.title}`} />
              )}
              {canTilt && (
                <button
                  type="button"
                  className="lo-btn"
                  data-action="AXIAL_TILT"
                  data-seat={id}
                  onClick={() => setRedirect('tilt')}
                >
                  <Glyph id="axialtilt" label="" /> Axial Tilt — refuse it
                </button>
              )}
              {canTilt && (
                <HelpTip title={REACTION_HELP.axialTilt.title} body={REACTION_HELP.axialTilt.body} label={`About ${REACTION_HELP.axialTilt.title}`} />
              )}
              {!isInitiator && (
                <>
                  <button
                    type="button"
                    className="lo-btn"
                    data-action="OVERRIDE"
                    data-seat={id}
                    data-tone="primary"
                    disabled={p.alive && !hasCard}
                    onClick={() => dispatch({ type: 'OVERRIDE', player: id })}
                  >
                    <Glyph id="network" label="" /> {p.alive
                      ? (cancelled ? 'Override — restore it' : 'Override — CANCEL it')
                      : 'Final Transmission'}
                  </button>
                  {/* Help 28 (Stage 4): enabledHelpSeparateFromDisabledAction — the tip carries
                      the state copy, including the exact authorized disabled reason. */}
                  <HelpTip
                    title={overrideHelp(p.alive, hasCard).title}
                    body={overrideHelp(p.alive, hasCard).body}
                    label="About Comms Override"
                  />
                </>
              )}
              <button
                type="button"
                className="lo-btn"
                data-action="PASS"
                data-seat={id}
                data-tone="quiet"
                onClick={() => dispatch({ type: 'PASS', player: id })}
              >
                {cancelled ? 'Keep it cancelled' : 'Let it happen'}
              </button>
              </div>
            </article>
          );
        })}
        </div>
        <div className="rx-public" aria-label="Public response status">
          {game.players.map((p) => (
            <span key={p.id} className="rx-chip">
              {p.name}: {undecided.includes(p.id) ? 'pending' : pending.passed.includes(p.id) ? 'standing down' : 'decided'}
            </span>
          ))}
        </div>
        {/* R1-W03: secondary hand access is deliberate — a named toggle (closed by
            default) instead of an always-mounted rail eating the response space. */}
        <div className="rx-links">
          <button type="button" className="lo-btn" onClick={scrollToLog}>Flight log ↓</button>
          {viewer !== undefined && undecided.includes(viewer) && game.players[viewer].hand.length > 0 && (
            <button
              type="button"
              className="lo-btn"
              data-action="HAND"
              aria-expanded={reviewOpen}
              onClick={() => { setReviewOwner(reviewOpen ? null : reviewKey); setSelection(null); }}
            >
              {reviewOpen ? 'Hide your hand' : `Your hand · ${game.players[viewer].hand.length} cards — inspect & browse`}
            </button>
          )}
        </div>
        {reviewOpen && (
          <div className="rx-hand">
            <div className="rx-hand-host" data-show={rxSel ? 'inspect' : 'hand'} ref={reviewRoot}>
              <div data-pane="hand" ref={(el) => { if (el) el.inert = !!rxSel; }}>
                <Hand hand={reviewHand} selected={rxSel}
                  onSelect={(card) => setSelection({ owner: reviewKey, card })}
                  foot="Read only — select any card to inspect. Responses stay in the reaction controls." />
              </div>
              <div data-pane="inspect" hidden={!rxSel} ref={(el) => { if (el) el.inert = !rxSel; }}>
                {rxSel && <Inspection readOnly
                  card={{ id: rxSel, name: CARD_INFO[rxSel].name, category: CATEGORY[rxSel], blurb: CARD_INFO[rxSel].blurb, src: CARD_FACE[rxSel], timing: timingOf(rxSel) }}
                  count={reviewHand.filter((c) => c === rxSel).length}
                  onBack={() => setSelection(null)} />}
              </div>
            </div>
          </div>
        )}
    </section>
  );
}

function ScanModal({ game, dispatch, viewer }: { game: ClientGame; dispatch: (c: Command) => void; viewer?: number }) {
  const me = viewer ?? game.activePlayer;
  const [revealed, setRevealed] = useState(false);
  const nav = useRailNav(); // master sc-rail (browse the private snapshot sideways)
  const entry = [...game.log].reverse().find(
    // 🔭 Deep-Space Scan and ♆ Deep Sight (D-033) share the private-peek modal
    (e) => (e.type === 'scan_seen' || e.type === 'deep_sight') && e.turn === game.turnCount && typeof e.visibility === 'object' && (e.visibility as { only: number }).only === me,
  );
  if (!entry || revealed) return null;
  const cards = (entry.data?.cards ?? []) as CardKind[];
  return (
    <section className="lo-scan" data-kind={entry.type} aria-label="Private intelligence">
      <div className="sc-head">
        <div>
          <p className="sc-kicker">{entry.type === 'deep_sight' ? 'Neptune · faction power' : 'Intelligence · card action'}</p>
          <h1><Glyph id={entry.type === 'deep_sight' ? 'deepsight' : 'scan'} label="" /> {entry.type === 'deep_sight' ? 'Deep Sight' : 'Deep-Space Scan'}</h1>
          <p>Only {game.players[me].name} should look — the top card first, deck order unchanged.</p>
        </div>
        <div><p className="sc-badge">PRIVATE · READ ONLY</p></div>
      </div>
      <div className="sc-toolbar">
        <div>
          <strong>{cards.length} {cards.length === 1 ? 'card' : 'cards'} revealed</strong>
          <p>Top of deck first · order unchanged</p>
        </div>
        <button type="button" className="lo-btn sc-hide" data-tone="primary" onClick={() => setRevealed(true)}>Got it · hide</button>
      </div>
      {cards.length > 0 && (
        <>
          <div className="sc-nav">
            <button type="button" className="lo-btn" aria-label="Browse previous cards" disabled={nav.edges.prev} onClick={() => nav.move(-1)}>Previous</button>
            <p>Browse in deck order</p>
            <button type="button" className="lo-btn" aria-label="Browse next cards" disabled={nav.edges.next} onClick={() => nav.move(1)}>Next</button>
          </div>
          <div className="sc-rail" role="region" aria-label="Revealed cards, top first" tabIndex={0} ref={nav.railRef} onScroll={nav.sync}>
            {cards.map((c, i) => (
              <figure key={i} className="sc-card" data-card={c}>
                <div className="sc-position">
                  <strong>{String(i + 1).padStart(2, '0')}</strong>
                  <span>{i === 0 ? 'TOP OF THE DECK' : `POSITION ${i + 1}`}</span>
                </div>
                <img className="sc-art" src={CARD_FACE[c]} alt={CARD_INFO[c].name} draggable={false} />
                <figcaption className="sc-caption">
                  <h2>{CARD_INFO[c].name}</h2>
                  <p className="sc-rule">{CARD_INFO[c].blurb}</p>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="sc-footer">
            <p>This is a snapshot, not a draw. Later deck changes may invalidate it.</p>
          </div>
        </>
      )}
      {cards.length === 0 && <p className="sc-empty">The deck is empty. No cards were revealed.</p>}
    </section>
  );
}

function ReinsertModal({ game, dispatch, viewer }: { game: ClientGame; dispatch: (c: Command) => void; viewer?: number }) {
  const me = viewer ?? game.activePlayer;
  const [pos, setPos] = useState(Number.POSITIVE_INFINITY); // hooks first; clamped once maxPos is known
  if (game.activePlayer !== me) return null; // AI reinsertions stay private to the bot
  const limit = game.config.modules.sunFury ? furyDepthLimit(game.sunFury) : Number.POSITIVE_INFINITY;
  const maxPos = deckSize(game) === 0 ? 1 : Math.min(limit, deckSize(game));
  const value = Math.min(Number.isFinite(pos) ? pos : maxPos, maxPos);
  return (
    <article className="lo-rupture" data-outcome="contained" aria-label="Solar rupture event">
      <header className="rp-head">
        <div>
          <p className="rp-kicker">Solar hazard · Contained</p>
          <h1><Glyph id="rupture" label="" /> Seal &amp; reinsert the Rupture</h1>
          <p>
            {game.players[me].name} survives; one Containment Field was consumed automatically.
            {' '}Others shouldn&apos;t watch this choice.
          </p>
        </div>
        <SplitTimer game={game} viewer={me} box="rp-timer" labelClass="rp-small" />
      </header>
      <div className="rp-layout">
        <section className="rp-visual" aria-label="Event artwork">
          <div className="rp-card-pair">
            <figure className="rp-card">
              <img src={CARD_FACE.rupture} alt="Solar Rupture" draggable={false} />
              <figcaption>Solar Rupture</figcaption>
            </figure>
            <figure className="rp-card">
              <img src={CARD_FACE.containment} alt="Containment Field" draggable={false} />
              <figcaption>Containment Field</figcaption>
            </figure>
          </div>
          <div className="rp-verdict">
            <span className="rp-symbol" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GLYPH.containment }} />
            <div>
              <strong>Shield expended automatically</strong>
              <p>One Containment Field was consumed.</p>
            </div>
          </div>
        </section>
        <section className="rp-decision" aria-label="Private reinsertion decision">
          <p className="rp-kicker">Private decision · required</p>
          <h2>Seal &amp; reinsert</h2>
          <p>Choose a legal position for the rupture. Only you should see this choice.</p>
          <div className="rp-facts">
            <div><span>Deck after reinsertion</span><strong>{deckSize(game) + 1} cards</strong></div>
            <div><span>Legal range</span><strong>1–{maxPos}</strong></div>
            {game.config.modules.sunFury && <div><span>Sun Fury</span><strong>{game.sunFury}/5</strong></div>}
          </div>
          <div className="rp-position">
            <label htmlFor="rp-position">Position from top</label>
            <output id="rp-position-value" htmlFor="rp-position" aria-live="polite">{value}</output>
          </div>
          <div className="rp-track">
            <input
              id="rp-position"
              type="range" className="lo-range" min={1} max={maxPos} step={1} value={value}
              onChange={(e) => setPos(Number(e.target.value))}
            />
          </div>
          <div className="rp-endpoints"><span>1 · Top of deck</span><span>{maxPos} · Deepest legal</span></div>
          <button type="button" className="lo-btn" data-tone="primary" onClick={() => dispatch({ type: 'REINSERT', player: me, positionFromTop: value })}>
            Reinsert &amp; end turn
          </button>
          <p className="rp-small">{maxPos === 1 ? 'Only position 1 is legal.' : 'Positions are counted from the top; the engine sets the deepest legal position.'}</p>
          <p className="rp-small" role="status">No cancellation: this decision resolves the contained rupture.</p>
        </section>
      </div>
      <div className="rp-links">
        <button type="button" className="lo-btn" onClick={scrollToLog}>Flight log ↓</button>
        <span className="rp-small">Rules and civilizations remain accessible through the existing reference controls.</span>
      </div>
    </article>
  );
}

function GiveModal({ game, dispatch, humans }: { game: ClientGame; dispatch: (c: Command) => void; humans?: number[] }) {
  const [picked, setPicked] = useState<CardKind | null>(null);
  const nav = useRailNav();
  const sig = game.phase === 'choice' && game.awaiting ? JSON.stringify(game.awaiting) : null;
  useEffect(() => { setPicked(null); }, [sig]); // a new request resets the provisional selection
  if (game.phase !== 'choice' || game.awaiting?.type !== 'give') return null;
  const giver = game.players[game.awaiting.from];
  if (humans && humans.length === 1 && !humans.includes(giver.id)) return null; // AI gives on its own
  const taker = game.players[game.awaiting.to];
  const soloGiver = humans !== undefined && humans.length === 1 && humans.includes(giver.id);
  const counts = new Map<CardKind, number>();
  for (const k of giver.hand) counts.set(k, (counts.get(k) ?? 0) + 1);
  return (
    <section className="lo-overlays" data-kind="give" aria-label="Gameplay event">
      <header className="ov-head">
        <div>
          <p className="ov-kicker">MANDATORY DECISION · PRIVATE</p>
          <h1><Glyph id="requisition" label="" /> Emergency Requisition</h1>
          <p>{soloGiver
            ? <>{taker.name} requisitions your supplies — choose 1 card to hand over. It&apos;s going to {taker.name}.</>
            : <>Pass the device to <b>{giver.name}</b> — they choose 1 card to give to {taker.name}.</>}</p>
        </div>
        <OverlayTimer game={game} viewer={giver.id} />
      </header>
      <div className="ov-bar">
        <strong className="ov-summary" aria-live="polite">{picked ? `Selected: ${CARD_INFO[picked].name}` : 'Choose one response'}</strong>
        <button
          type="button"
          className="lo-btn ov-confirm"
          data-tone="primary"
          disabled={!picked}
          onClick={() => { if (picked) { dispatch({ type: 'GIVE', player: giver.id, card: picked }); setPicked(null); } }}
        >
          Transfer selected card
        </button>
      </div>
      <p className="ov-status" role="status">Your selection is not a game action until confirmed.</p>
      <div className="ov-nav">
        <button type="button" className="lo-btn" aria-label="Browse previous cards" disabled={nav.edges.prev} onClick={() => nav.move(-1)}>Previous</button>
        <span>{giver.hand.length} cards in hand · choose one</span>
        <button type="button" className="lo-btn" aria-label="Browse next cards" disabled={nav.edges.next} onClick={() => nav.move(1)}>Next</button>
      </div>
      <div className="ov-rail" role="region" aria-label="Your cards" tabIndex={0} ref={nav.railRef} onScroll={nav.sync}>
        {[...counts.entries()].map(([k, n]) => (
          <article key={k} className="ov-card" data-card={k} data-selected={picked === k}>
            <h2>
              {CARD_INFO[k].name}
              {/* R1-W05: full canonical rule accessible beside the concise description. */}
              <HelpTip title={`${CARD_INFO[k].name} — full rule`} body={CARD_INFO[k].blurb} label={`Full rule of ${CARD_INFO[k].name}`} />
            </h2>
            <button type="button" className="lo-btn" aria-pressed={picked === k} aria-label={`Select one ${CARD_INFO[k].name} (${n} available)`} onClick={() => setPicked(picked === k ? null : k)}>
              Select one · {n} available
            </button>
            <img className="ov-art" src={CARD_FACE[k]} alt={CARD_INFO[k].name} draggable={false} />
            <p>{CARD_INFO[k].blurb}</p>
          </article>
        ))}
      </div>
      <p className="ov-note">Required choice. No cancel.</p>
    </section>
  );
}

/** ☄️ Storm jettison: the drawer (human) picks 1 card to lose. */
function StormModal({ game, dispatch, humans }: { game: ClientGame; dispatch: (c: Command) => void; humans?: number[] }) {
  const [picked, setPicked] = useState<CardKind | null>(null);
  const [shout, setShout] = useState<number | null>(null);
  const nav = useRailNav();
  const sig = game.phase === 'choice' && game.awaiting ? JSON.stringify(game.awaiting) : null;
  useEffect(() => { setPicked(null); setShout(null); }, [sig]);
  if (game.phase !== 'choice' || game.awaiting?.type !== 'storm_discard') return null;
  const victim = game.players[game.awaiting.player];
  if (humans && humans.length === 1 && !humans.includes(victim.id)) return null; // AI storms resolve in the log
  const soloVictim = humans !== undefined && humans.length === 1 && humans.includes(victim.id);
  // D-031 ♃: only the captain who actually DREW the storm may roar it away (drawnBy);
  // a shouted-at victim has no drawnBy → no chain-shouting.
  const shoutTargets = game.players.filter((q) => q.alive && q.id !== victim.id && handSize(game, q.id) > 0);
  const canShout = game.awaiting.drawnBy === victim.id
    && victim.faction === 'stormkin' && !victim.factionPowerUsed
    && shoutTargets.length > 0;
  const counts = new Map<CardKind, number>();
  for (const k of victim.hand) counts.set(k, (counts.get(k) ?? 0) + 1);
  return (
    <section className="lo-overlays" data-kind="storm_discard" aria-label="Gameplay event">
      <header className="ov-head">
        <div>
          <p className="ov-kicker">MANDATORY DECISION · PRIVATE</p>
          <h1><Glyph id="storm" label="" /> Micrometeoroid Storm{canShout ? ' · Storm Shout available' : ''}</h1>
          <p>{soloVictim
            ? <>Jettison <b>1 card of your choice</b> — the storm itself is discarded afterwards.</>
            : <>Pass the device to <b>{victim.name}</b> — they jettison 1 card of their choice.</>}</p>
        </div>
        <OverlayTimer game={game} viewer={victim.id} />
      </header>
      {canShout && (
        <section className="ov-shout" aria-label="Storm Shout · Jupiter power">
          <h2><Glyph id="stormkin" label="" /> Storm Shout (once per match)</h2>
          <p>Jettison nothing and roar the storm at another captain — they jettison 1 card of their choice instead of you. Cannot be deflected; the shout is public once spent.</p>
          <div className="ov-targets">
            {shoutTargets.map((q) => (
              <button key={q.id} type="button" className="lo-btn" aria-pressed={shout === q.id} onClick={() => { setShout(shout === q.id ? null : q.id); setPicked(null); }}>
                {q.name} ({handSize(game, q.id)})
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="ov-bar">
        <strong className="ov-summary" aria-live="polite">
          {shout !== null ? `Storm Shout aimed at ${game.players[shout].name}` : picked ? `Selected: ${CARD_INFO[picked].name}` : 'Choose one response'}
        </strong>
        <button
          type="button"
          className="lo-btn ov-confirm"
          data-tone="primary"
          disabled={shout === null && !picked}
          onClick={() => {
            if (shout !== null) { dispatch({ type: 'STORM_SHOUT', player: victim.id, target: shout }); setShout(null); }
            else if (picked) { dispatch({ type: 'STORM_DISCARD', player: victim.id, card: picked }); setPicked(null); }
          }}
        >
          {shout !== null ? 'Confirm Storm Shout' : 'Jettison selected card'}
        </button>
      </div>
      <p className="ov-status" role="status">Your selection is not a game action until confirmed.</p>
      <div className="ov-nav">
        <button type="button" className="lo-btn" aria-label="Browse previous cards" disabled={nav.edges.prev} onClick={() => nav.move(-1)}>Previous</button>
        <span>{victim.hand.length} cards in hand · choose one</span>
        <button type="button" className="lo-btn" aria-label="Browse next cards" disabled={nav.edges.next} onClick={() => nav.move(1)}>Next</button>
      </div>
      <div className="ov-rail" role="region" aria-label="Your cards" tabIndex={0} ref={nav.railRef} onScroll={nav.sync}>
        {[...counts.entries()].map(([k, n]) => (
          <article key={k} className="ov-card" data-card={k} data-selected={picked === k}>
            <h2>
              {CARD_INFO[k].name}
              {/* R1-W05: full canonical rule accessible beside the concise description. */}
              <HelpTip title={`${CARD_INFO[k].name} — full rule`} body={CARD_INFO[k].blurb} label={`Full rule of ${CARD_INFO[k].name}`} />
            </h2>
            <button type="button" className="lo-btn" aria-pressed={picked === k} aria-label={`Select one ${CARD_INFO[k].name} (${n} available)`} onClick={() => { setPicked(picked === k ? null : k); setShout(null); }}>
              Select one · {n} available
            </button>
            <img className="ov-art" src={CARD_FACE[k]} alt={CARD_INFO[k].name} draggable={false} />
            <p>{CARD_INFO[k].blurb}</p>
          </article>
        ))}
      </div>
      <p className="ov-note">Required choice. No cancel.</p>
    </section>
  );
}

/** 🧲 Tractor Snag: the victim (human) picks exactly `count` cards to discard. */
function SnagModal({ game, dispatch, humans }: { game: ClientGame; dispatch: (c: Command) => void; humans?: number[] }) {
  const [picked, setPicked] = useState<CardKind[]>([]);
  const nav = useRailNav();
  const sig = game.phase === 'choice' && game.awaiting ? JSON.stringify(game.awaiting) : null;
  useEffect(() => { setPicked([]); }, [sig]);
  if (game.phase !== 'choice' || game.awaiting?.type !== 'snag_discard') return null;
  const victim = game.players[game.awaiting.player];
  const count = Math.min(game.awaiting.count, handSize(game, victim.id));
  if (humans && humans.length === 1 && !humans.includes(victim.id)) return null; // AI snags resolve in the log
  const soloVictim = humans !== undefined && humans.length === 1 && humans.includes(victim.id);
  const available = (k: CardKind): number => victim.hand.filter((c) => c === k).length;
  const chosen = (k: CardKind): number => picked.filter((c) => c === k).length;
  const addOne = (k: CardKind): void => {
    if (picked.length < count && chosen(k) < available(k)) setPicked([...picked, k]);
  };
  const removeOne = (k: CardKind): void => {
    const i = picked.indexOf(k);
    if (i >= 0) setPicked(picked.filter((_, j) => j !== i));
  };
  return (
    <section className="lo-discard" data-kind="snag_discard" aria-label="Gameplay event">
      <header className="dc-head">
        <div>
          <p className="dc-kicker">MANDATORY DECISION · PRIVATE</p>
          <h1><Glyph id="tractor" label="" /> Tractor Snag</h1>
          <p>{soloVictim
            ? <>Cargo bay seized. Choose exactly <b>{count} card{count > 1 ? 's' : ''}</b> to lose{game.pending?.growth ? <> — a ↪️ Deflector tightened the beam: keep {3 - (game.pending.growth ?? 0)}</> : null}.</>
            : <>Pass the device to <b>{victim.name}</b> — they discard {count} card{count > 1 ? 's' : ''} of their choice.</>}</p>
        </div>
        <OverlayTimer game={game} viewer={victim.id} className="dc-timer" />
      </header>
      <div className="dc-facts">
        <div className="dc-fact"><span>Hand</span><strong>{handSize(game, victim.id)}</strong></div>
        <div className="dc-fact"><span>Discard</span><strong>{count}</strong></div>
        <div className="dc-fact"><span>Keep</span><strong>{handSize(game, victim.id) - count}</strong></div>
      </div>
      <div className="dc-bar">
        <strong className="dc-summary" aria-live="polite">{picked.length} / {count} selected · {count - picked.length} remaining</strong>
        <button
          type="button"
          className="lo-btn dc-confirm"
          data-tone="primary"
          disabled={picked.length !== count}
          onClick={() => dispatch({ type: 'SNAG_DISCARD', player: victim.id, cards: picked })}
        >
          Jettison {count} card{count > 1 ? 's' : ''}
        </button>
      </div>
      <p className="dc-status" role="status">Your selection is not a game action until confirmed.</p>
      <div className="dc-nav">
        <button type="button" className="lo-btn" aria-label="Browse previous cards" disabled={nav.edges.prev} onClick={() => nav.move(-1)}>Previous</button>
        <span>Select individual copies with − / +</span>
        <button type="button" className="lo-btn" aria-label="Browse next cards" disabled={nav.edges.next} onClick={() => nav.move(1)}>Next</button>
      </div>
      <div className="dc-rail" role="region" aria-label="Your cards" tabIndex={0} ref={nav.railRef} onScroll={nav.sync}>
        {[...new Set(victim.hand)].map((k) => (
          <article key={k} className="dc-card" data-card={k} data-selected={chosen(k) > 0}>
            <h2>
              {CARD_INFO[k].name}
              {/* R1-W05: the concise card carries the FULL canonical rule in an
                  accessible Help 28 tip — the description clamps (r1-shell.css) but
                  the complete authorized text stays one keystroke away. */}
              <HelpTip title={`${CARD_INFO[k].name} — full rule`} body={CARD_INFO[k].blurb} label={`Full rule of ${CARD_INFO[k].name}`} />
            </h2>
            <div className="dc-step">
              <button type="button" className="lo-btn" aria-label={`One fewer ${CARD_INFO[k].name}`} disabled={chosen(k) === 0} onClick={() => removeOne(k)}>−</button>
              <div className="dc-qty">{chosen(k)} / {available(k)}</div>
              <button type="button" className="lo-btn" aria-label={`One more ${CARD_INFO[k].name}`} disabled={picked.length >= count || chosen(k) >= available(k)} onClick={() => addOne(k)}>+</button>
            </div>
            <img className="dc-art" src={CARD_FACE[k]} alt={CARD_INFO[k].name} draggable={false} />
            <p className="dc-rule">{CARD_INFO[k].blurb}</p>
          </article>
        ))}
      </div>
      <p className="dc-note">Required choice. No cancel.</p>
    </section>
  );
}

/** 🔧 Scrap peek: private reveal of the top deck card for the human who scrapped. */
function ScrapModal({ game, viewer }: { game: ClientGame; viewer?: number }) {
  const me = viewer ?? game.activePlayer;
  const [revealed, setRevealed] = useState(false);
  const entry = [...game.log].reverse().find(
    (e) => e.type === 'scrap_seen' && e.turn === game.turnCount && typeof e.visibility === 'object' && (e.visibility as { only: number }).only === me,
  );
  if (!entry || revealed) return null;
  const cards = (entry.data?.cards ?? []) as CardKind[];
  return (
    <section className="lo-overlays" data-kind="scrap_seen" aria-label="Gameplay event">
      <header className="ov-head">
        <div>
          <p className="ov-kicker">PRIVATE REVEAL · READ ONLY</p>
          <h1><Glyph id="scrap" label="" /> Scrap peek</h1>
          <p>Only {game.players[me].name} should look. The Component is spent; the top card stays in the deck.</p>
        </div>
      </header>
      <div className="ov-reveal">
        <div className="ov-reveal-copy">
          <p className="ov-kicker">TOP OF THE DECK · ORDER UNCHANGED</p>
          <h2>{cards.length > 0 ? CARD_INFO[cards[0]].name : 'Nothing to see'}</h2>
          <p>{cards.length > 0 ? CARD_INFO[cards[0]].blurb : 'The deck is empty — tough scrap. The peek is spent.'}</p>
          <button type="button" className="lo-btn" data-tone="primary" onClick={() => setRevealed(true)}>Got it · hide</button>
        </div>
        {cards.length > 0 && <img className="ov-art" src={CARD_FACE[cards[0]]} alt={CARD_INFO[cards[0]].name} draggable={false} />}
      </div>
    </section>
  );
}

function GameOverModal({ game, report, onNewGame, viewer }: { game: ClientGame; report: MatchReport | null; onNewGame: () => void; viewer?: number }) {
  if (game.phase !== 'game_over' || !report) return null;
  // QA-G-013: the approved ending ceremony (visual repo prototypes/results-v1) —
  // full-screen winner presentation instead of the cramped modal. Master036
  // Stage 5: viewer-scoped online (remote) only — hotseat stays the shared
  // group celebration (Results 30: never infer a viewer from activePlayer).
  return <Ceremony game={game} report={report} onNewGame={onNewGame} viewer={viewer} />;
}

/** Everything that covers the table at special moments. */
export function Modals({ game, dispatch, report, onNewGame, viewer, humans, remote }: {
  game: ClientGame;
  dispatch: (c: Command) => void;
  report: MatchReport | null;
  onNewGame: () => void;
  viewer?: number;
  humans?: number[];
  remote?: boolean;
}) {
  return (
    <>
      {/* R1-W03: the reaction window is rendered by GameView inside the center
          workspace (phase-aware active pane) — never again a separate shell row. */}
      {game.phase === 'command' && <ScanModal game={game} dispatch={dispatch} viewer={viewer} />}
      {game.phase === 'command' && <ScrapModal game={game} viewer={viewer} />}
      {game.phase === 'choice' && game.awaiting?.type === 'reinsert' && <ReinsertModal game={game} dispatch={dispatch} viewer={viewer} />}
      {game.phase === 'choice' && game.awaiting?.type === 'storm_discard' && <StormModal game={game} dispatch={dispatch} humans={humans} />}
      {game.phase === 'choice' && game.awaiting?.type === 'snag_discard' && <SnagModal game={game} dispatch={dispatch} humans={humans} />}
      <GiveModal game={game} dispatch={dispatch} humans={humans} />
      <GameOverModal game={game} report={report} onNewGame={onNewGame} viewer={remote ? viewer : undefined} />
    </>
  );
}

