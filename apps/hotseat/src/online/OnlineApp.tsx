/**
 * Online mode shell (P4 item 2 — architecture: docs/17, D-036).
 *
 *   form → lobby (room code + seat roster; host starts) → live match
 *
 * The match screen is the ordinary GameView rendered from the server's
 * per-seat snapshots (`ClientGame` = GameState layout + handSizes/deckSize):
 * one screen per captain, no local engine, the server is the only authority.
 * Our own draws/choices open the same modals as hotseat; other captains'
 * windows show "answering on their screen". Spectators (seat null) get a
 * roster-only screen — the full Derelict spectator view is the next P4 step.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchReport } from '@last-orbit/game-core';
import type { CardKind, Command, FactionId } from '@last-orbit/game-core';
import GameView from '../ui/GameView';
import { DrawReveal } from '../ui/Overlays';
import { FACTION_LABEL, FACTION_POWER } from '../ui/factions';
import { CAPTAIN_AVATAR, CAPTAIN_PORTRAIT } from '../ui/visualAssets';
import { LOG_SFX, isMuted, sfx, startAudio, toggleMuted } from '../audio';
import { OnlineConn, describeNetError, initialEndpointFrom } from './net';
import type { SeatInfo, SeatViewMsg } from './types';
import HelpTip from '../ui/Help'; // Master036 Stage 4: Help 28 dedicated field descriptions
import Glyph from '../ui/Glyph'; // Master036 Stage 9 (QA-V-074): approved pictograms replace emoji literals
import { ENDPOINT_HELP } from '../ui/helpTexts';

const DEFAULT_ENDPOINT = 'ws://localhost:2567';

/**
 * Master036 Stage 6 — Lobby 31 (integration doc §11): the online pre-game surfaces
 * (form / lobby / spectating / lost / waiting) move onto the approved `lb-*`
 * presentation family (production/lobby.css, byte-identical to Master036; imported
 * since Stage 1). Presentation only — the QA-V-072 blank-join boundary, requestKey-
 * style locks, D-043's no-online-seed rule and the real roster status are logic that
 * predates this stage and stay pinned. Shared Controls 14 (`lo-btn`/`lo-field`) and
 * approved brand/menu art (import-log #2/#3), per the contract's art rule.
 */
const MENU_BG = '/visual/LO-UI-MENU-BG-002.webp';
const BRAND_LOCKUP = '/visual/LO-BRAND-11-LOCKUP-HORIZONTAL-LIGHT.svg';

type Screen = 'form' | 'lobby' | 'game' | 'spectating' | 'lost';

// ---- Lobby 31 presentation (exported pure components → SSR-pinnable) ----------

/** Approved lobby shell: menu backdrop, brand lockup, heading; `nav` sits top-right. */
export function OnlineShell({ kicker, title, note, nav, children }: {
  kicker: string; title: string; note?: string;
  nav?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="lb-shell">
      <div className="lb-back"><img className="lb-bg" src={MENU_BG} alt="" /></div>
      <div className="lb-frame">
        <div className="lb-head">
          <img className="lb-brand" src={BRAND_LOCKUP} alt="Last Orbit" />
          {nav && <div className="lb-nav">{nav}</div>}
        </div>
        <div className="lb-heading">
          <div className="lb-kicker">{kicker}</div>
          <h1>{title}</h1>
          {note && <p className="lb-muted">{note}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

const SoundBtn = ({ muted, onSound }: { muted: boolean; onSound: () => void }) => (
  <button className="lo-btn" aria-pressed={muted} onClick={onSound}>{muted ? 'Sound on' : 'Sound off'}</button>
);

/** One roster seat: avatar (or neutral glyph), name + seat line, real status chip. */
function LobbySeat({ s, mySeat }: { s: SeatInfo; mySeat: number | null }) {
  return (
    <div className="lb-seat">
      {s.faction
        ? <img className="lb-avatar" src={CAPTAIN_AVATAR[s.faction]} alt="" />
        : <div className="lb-avatar lb-neutral" aria-hidden="true">{s.kind === 'bot' ? 'AI' : s.kind === 'open' ? '—' : '☀'}</div>}
      <div className="lb-seat-name">
        <strong>{s.kind === 'open' ? '— open —' : s.name}{s.seat === mySeat ? ' (you)' : ''}</strong>
        <span className="lb-muted">Seat {s.seat + 1}{s.faction ? ` · ${FACTION_POWER[s.faction].planet}` : ''}</span>
      </div>
      <span className="lb-status" data-status={s.kind === 'human' ? (s.connected ? 'connected' : 'offline') : s.kind}>
        {s.kind === 'human'
          ? (s.connected ? <><Glyph id="network" label="" /> connected</> : 'offline')
          : s.kind === 'bot' ? <><Glyph id="bot" label="" /> AI</> : 'open'}
      </span>
    </div>
  );
}

function SeatList({ seats, mySeat }: { seats: SeatInfo[]; mySeat: number | null }) {
  return (
    <div className="lb-panel">
      <h2>Seats</h2>
      {seats.map((s) => <LobbySeat key={s.seat} s={s} mySeat={mySeat} />)}
    </div>
  );
}

/** Stage 6 form: host vs join explicit (aria-pressed tabs), no seed/module selector. */
export function OnlineForm(p: {
  name: string; onName: (v: string) => void;
  endpoint: string; onEndpoint: (v: string) => void;
  hosting: boolean; onHosting: (v: boolean) => void;
  joinCode: string; onJoinCode: (v: string) => void;
  playerCount: number; humanSeats: number;
  onPlayerCount: (n: number) => void; onHumanSeats: (n: number) => void;
  factions: (FactionId | null)[]; onFaction: (i: number, f: FactionId | null) => void;
  busy: boolean; error: string | null;
  onConnect: () => void; onExit: () => void;
  muted: boolean; onSound: () => void;
}) {
  const firstFaction = p.factions.find((f) => f !== null) ?? null;
  return (
    <OnlineShell
      kicker="Multiplayer — one screen per captain"
      title="Online rally"
      note="Live match on the authoritative server: room codes, server bots fill empty seats. Local modes (pass-and-play, solo vs AI) stay on this device."
      nav={<SoundBtn muted={p.muted} onSound={p.onSound} />}
    >
      <div className="lb-grid">
        <div className="lb-panel">
          <h2>Captain</h2>
          <div className="lb-field">
            <label className="lb-label" htmlFor="lo-name">Captain name</label>
            <input id="lo-name" className="lo-field" value={p.name} placeholder="Captain" maxLength={20}
              onChange={(e) => p.onName(e.target.value)} />
          </div>
          <div className="lb-field">
            <label className="lb-label" htmlFor="lo-server">Server</label>
            <input id="lo-server" className="lo-field" value={p.endpoint} onChange={(e) => p.onEndpoint(e.target.value)} />
            <HelpTip title={ENDPOINT_HELP.title} body={ENDPOINT_HELP.body} label={`About ${ENDPOINT_HELP.title}`} />
            <span className="lb-muted">The server must be running: <b>npm run dev:server</b> (ws://localhost:2567).</span>
          </div>
          <div className="lb-tabs" role="group" aria-label="Host or join">
            <button className="lo-btn" aria-pressed={p.hosting} onClick={() => p.onHosting(true)}><Glyph id="host" label="" /> Host a table</button>
            <button className="lo-btn" aria-pressed={!p.hosting} onClick={() => p.onHosting(false)}><Glyph id="join" label="" /> Join with a code</button>
          </div>
          {!p.hosting && (
            <div className="lb-field">
              <label className="lb-label" htmlFor="lo-code">Room code</label>
              <input id="lo-code" className="lo-field" value={p.joinCode} placeholder="from the host"
                onChange={(e) => p.onJoinCode(e.target.value)} />
              <span className="lb-muted">Joining is explicit — a blank code is refused, never turned into a new table.</span>
            </div>
          )}
        </div>

        {p.hosting ? (
          <div className="lb-panel">
            <h2>Table setup</h2>
            <div className="lb-fields">
              <div className="lb-field">
                <label className="lb-label" htmlFor="lo-players">Captains</label>
                <select id="lo-players" className="lo-field" value={p.playerCount}
                  onChange={(e) => { const n = Number(e.target.value); p.onPlayerCount(n); p.onHumanSeats(n); }}>
                  {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="lb-field">
                <label className="lb-label" htmlFor="lo-humans">Human seats</label>
                <select id="lo-humans" className="lo-field" value={p.humanSeats} onChange={(e) => p.onHumanSeats(Number(e.target.value))}>
                  {Array.from({ length: p.playerCount }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
            <p className="lb-muted">Seats nobody holds at start fly as server-side AI captains — pick 1 for solo-vs-bots online.</p>
            <div className="lb-fleet">
              {Array.from({ length: p.playerCount }, (_, i) => i).map((i) => (
                <Fragment key={i}>
                  <label className="lb-label" htmlFor={`lo-fleet-${i}`}>Seat {i + 1}</label>
                  <select id={`lo-fleet-${i}`} className="lo-field" value={p.factions[i] ?? ''}
                    onChange={(e) => p.onFaction(i, (e.target.value || null) as FactionId | null)}>
                    <option value="">classic</option>
                    {Object.entries(FACTION_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </Fragment>
              ))}
            </div>
            {firstFaction && (
              <div className="lb-fleet-detail">
                <img className="lb-portrait" src={CAPTAIN_PORTRAIT[firstFaction]} alt={FACTION_POWER[firstFaction].planet} />
                <div>
                  <h3>{FACTION_POWER[firstFaction].planet} — {FACTION_POWER[firstFaction].name}</h3>
                  <p className="lb-muted">{FACTION_POWER[firstFaction].blurb}</p>
                  <p className="lb-muted">Fleet powers are opt-in, once per match, spent publicly (AI captains fly these too).</p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="lb-panel">
            <h2>Joining</h2>
            <p className="lb-muted">Ask the host for their room code, switch to “Join with a code”, and you drop straight into their lobby. Late joiners after the rally begins can only watch.</p>
          </div>
        )}

        <div className="lb-form-actions">
          <button className="lo-btn" data-tone="primary" disabled={p.busy} onClick={p.onConnect}>
            {p.busy ? 'Connecting…' : p.hosting ? 'Open the table' : 'Join the table'}
          </button>
          <button className="lo-btn" onClick={p.onExit}><Glyph id="back" label="" /> Back to local modes</button>
        </div>
        {p.error && <div className="lb-error">{p.error}</div>}
      </div>
    </OnlineShell>
  );
}

/** Stage 6 lobby: room code (actual clipboard result), real roster, host-only start. */
export function OnlineLobby(p: {
  roomId: string; seats: SeatInfo[]; mySeat: number | null;
  error: string | null; starting: boolean;
  copyState: 'idle' | 'ok' | 'fail'; onCopy: () => void;
  onStart: () => void; onLeave: () => void;
  muted: boolean; onSound: () => void;
}) {
  const isHost = p.mySeat === 0;
  return (
    <OnlineShell
      kicker="Waiting room"
      title="Table lobby"
      nav={<><SoundBtn muted={p.muted} onSound={p.onSound} /><button className="lo-btn" onClick={p.onLeave}>Leave the table</button></>}
    >
      <div className="lb-grid">
        <div className="lb-code">
          <div className="lb-kicker">Room code — share it with your captains</div>
          <strong>{p.roomId}</strong>
          <button className="lo-btn" onClick={p.onCopy}>
            {p.copyState === 'ok' ? 'Copied ✓' : p.copyState === 'fail' ? 'Copy failed — select it manually' : 'Copy code'}
          </button>
        </div>
        <SeatList seats={p.seats} mySeat={p.mySeat} />
        <div className="lb-panel">
          {isHost ? (
            <>
              <h2>Host controls</h2>
              <button className="lo-btn" data-tone="primary" disabled={p.starting} onClick={p.onStart}>
                {p.starting ? 'Beginning the rally…' : 'Begin the Rally — empty seats become AI'}
              </button>
              <p className="lb-muted">You are the host (seat 1). Once started, late joiners can only watch.</p>
            </>
          ) : (
            <>
              <h2>Waiting</h2>
              <p className="lb-muted">Waiting for the host to begin…{p.mySeat === null ? ' Table is full — you would join as a spectator.' : ''}</p>
            </>
          )}
          {p.error && <div className="lb-error">{p.error}</div>}
        </div>
      </div>
    </OnlineShell>
  );
}

export function OnlineSpectating(p: { seats: SeatInfo[]; onLeave: () => void; muted: boolean; onSound: () => void }) {
  return (
    <OnlineShell
      kicker="Live match — no seat"
      title="Spectating"
      note="You joined a live match without a seat — the full spectator view (Derelict UX) is the next online step (docs/17)."
      nav={<><SoundBtn muted={p.muted} onSound={p.onSound} /><button className="lo-btn" onClick={p.onLeave}>Leave</button></>}
    >
      <SeatList seats={p.seats} mySeat={null} />
    </OnlineShell>
  );
}

export function OnlineLost(p: {
  busy: boolean; error: string | null;
  onRejoin: () => void; onExit: () => void; muted: boolean; onSound: () => void;
}) {
  return (
    <OnlineShell
      kicker="Signal interrupted"
      title="Connection lost"
      nav={<SoundBtn muted={p.muted} onSound={p.onSound} />}
    >
      <div className="lb-panel">
        <p className="lb-muted">The server holds your seat for 30 s, then flies it on autopilot — the match goes on without stalling.</p>
        <button className="lo-btn" data-tone="primary" disabled={p.busy} onClick={p.onRejoin}>
          {p.busy ? 'Reconnecting…' : 'Reconnect to my seat'}
        </button>
        <button className="lo-btn" onClick={p.onExit}>Back to the menu</button>
        {p.error && <div className="lb-error">{p.error}</div>}
      </div>
    </OnlineShell>
  );
}

export default function OnlineApp({ onExit }: { onExit: () => void }) {
  const connRef = useRef<OnlineConn | null>(null);
  const mySeatRef = useRef<number | null>(null);
  const viewRef = useRef<SeatViewMsg | null>(null);
  const screenRef = useRef<Screen>('form');
  const myDrawIdx = useRef(-1); // last own-draw log index we already revealed
  const seenLog = useRef(0); // sound design follows the (already filtered) snapshot log

  const [screen, setScreen] = useState<Screen>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('lastorbit-name') ?? ''; } catch { return ''; }
  });
  // Server address bootstrap (share-links, docs/19): a `?server=` URL param wins
  // and is remembered in localStorage, so friends join with one click and never
  // retype the address; otherwise the remembered value; else the dev default.
  const [endpoint, setEndpoint] = useState(() => {
    const boot = initialEndpointFrom(window.location.search, localStorage.getItem('lo.server'), DEFAULT_ENDPOINT);
    if (boot.remember) localStorage.setItem('lo.server', boot.endpoint);
    return boot.endpoint;
  });
  const [hosting, setHosting] = useState(true);
  const [playerCount, setPlayerCount] = useState(4);
  const [humanSeats, setHumanSeats] = useState(4);
  const [joinCode, setJoinCode] = useState('');
  const [factions, setFactions] = useState<(FactionId | null)[]>([null, null, null, null, null]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [seats, setSeats] = useState<SeatInfo[]>([]);
  const [mySeat, setMySeat] = useState<number | null>(null);
  const [view, setView] = useState<SeatViewMsg | null>(null);
  const [reveal, setReveal] = useState<CardKind | null>(null);
  // M3 hardening: auto-reconnect state — 'live' | 'reconnecting' (overlay while retrying)
  const [net, setNet] = useState<'live' | 'reconnecting'>('live');
  const autoReconnecting = useRef(false); // one retry loop at a time (onLeave can refire)
  // Lobby 31: device sound setting, actual clipboard result, start pending lock
  const [muted, setMuted] = useState(isMuted());
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [starting, setStarting] = useState(false);
  screenRef.current = screen;

  const pushNotice = (s: string) => setNotices((ns) => [...ns.slice(-2), s]);

  /**
   * M3 hardening: automatic reconnection. Fires on any non-consented drop, retries
   * on a widening schedule (0 / 2 / 5 / 10 s — four tries inside the server's 30 s
   * seat-hold), and keeps the frozen table visible under a scrim the whole time.
   * Falls back to the manual 'lost' screen only when the window is truly gone.
   */
  const autoReconnect = useCallback(async (): Promise<void> => {
    if (autoReconnecting.current) return;
    autoReconnecting.current = true;
    const conn = connRef.current;
    try {
      if (conn) {
        for (const delay of [0, 2000, 5000, 10000]) {
          if (delay > 0) await new Promise((r) => { setTimeout(r, delay); });
          if (connRef.current !== conn) return; // the user left meanwhile — stop retrying
          try {
            if (await conn.reconnect()) {
              setNet('live');
              setScreen(mySeatRef.current === null ? 'spectating' : 'game');
              return; // snapshots re-flow via handlers.state
            }
            break; // no reconnection token — nothing to restore, ever
          } catch { /* server unreachable (sleep, wifi…) — try again on the next delay */ }
        }
      }
      setNet('live');
      setScreen((s) => (s === 'form' ? s : 'lost'));
      setError('Auto-reconnect failed — the server keeps flying your seat on autopilot.');
    } finally {
      autoReconnecting.current = false;
    }
  }, []);

  // One connection per mount; handlers read refs so they never go stale.
  const ensureConn = useCallback((): OnlineConn => {
    if (connRef.current) return connRef.current;
    const conn = new OnlineConn();
    conn.handlers.welcome = (m) => {
      const seat = m.seat >= 0 ? m.seat : null;
      mySeatRef.current = seat;
      setMySeat(seat);
      if (m.started) { setStarting(false); setScreen(seat === null ? 'spectating' : 'game'); }
    };
    conn.handlers.seats = (m) => {
      setSeats(m.seats);
      if (m.started) setStarting(false); // start completed — release the pending lock
      if (m.started && mySeatRef.current === null && screenRef.current !== 'form') setScreen('spectating');
    };
    conn.handlers.started = () => { setStarting(false); setScreen(mySeatRef.current === null ? 'spectating' : 'game'); };
    conn.handlers.state = (v) => {
      viewRef.current = v;
      setView(v);
      setError(null); // a fresh snapshot means our last request went through
      if (v.seat !== null) {
        // mirror the hotseat DrawReveal: show the drawer (us) what we drew before
        // the screen moves on — our own 'draw' entries carry the card server-side
        let idx = -1;
        for (let i = v.log.length - 1; i >= 0; i--) {
          const e = v.log[i];
          if (e.type === 'draw' && e.data?.player === v.seat) { idx = i; break; }
        }
        if (idx > myDrawIdx.current) {
          myDrawIdx.current = idx;
          const card = idx >= 0 ? v.log[idx].data?.card : undefined;
          if (v.awaiting === null && typeof card === 'string') setReveal(card as CardKind);
        }
      }
    };
    conn.handlers.reject = (m) => { setError(m.error); setStarting(false); }; // definitive rejection rotates the lock
    conn.handlers.autopilot = (m) => {
      const nm = viewRef.current?.players[m.seat]?.name ?? `Seat ${m.seat + 1}`;
      pushNotice(`⏱ ${nm}: server autopilot (${m.command})`);
    };
    conn.handlers.dropped = () => {
      if (screenRef.current === 'form') return; // never got in — nothing to restore
      setNet('reconnecting');
      void autoReconnect();
    };
    connRef.current = conn;
    return conn;
  }, []);

  // leave on unmount
  useEffect(() => () => { connRef.current?.leave(); }, []);

  // sound design: quiet stingers follow the public event log (as in hotseat)
  useEffect(() => {
    if (!view) { seenLog.current = 0; return; }
    for (const e of view.log.slice(seenLog.current)) {
      const k = LOG_SFX[e.type];
      if (k) sfx(k);
    }
    seenLog.current = view.log.length;
  }, [view]);

  const connect = async () => {
    const finalName = name.trim() || 'Captain';
    try { localStorage.setItem('lastorbit-name', finalName); } catch { /* private mode */ }
    setBusy(true);
    setError(null);
    try {
      // QA-V-072: joining is an explicit act — an empty join code must be refused at
      // the GAME boundary, never allowed to degrade into creating a brand-new room
      // (the old truthiness branch sent '' → joinOrCreate → accidental host table).
      if (!hosting && joinCode.trim() === '') {
        setError('Enter the room code from the host — or switch to “Host a table”.');
        return;
      }
      const conn = ensureConn();
      await conn.connect({
        endpoint: endpoint.trim() || DEFAULT_ENDPOINT,
        name: finalName,
        ...(hosting
          ? { playerCount, humanSeats, factions: factions.slice(0, playerCount) }
          : { roomCode: joinCode.trim() }),
      });
      setRoomId(conn.roomId);
      setScreen('lobby');
    } catch (e) {
      setError(describeNetError(e, endpoint.trim() || DEFAULT_ENDPOINT));
    } finally {
      setBusy(false);
    }
  };

  const exitToMenu = () => {
    connRef.current?.leave();
    connRef.current = null;
    mySeatRef.current = null;
    viewRef.current = null;
    myDrawIdx.current = -1;
    seenLog.current = 0;
    screenRef.current = 'form';
    setScreen('form');
    setNet('live');
    setRoomId(null);
    setSeats([]);
    setMySeat(null);
    setView(null);
    setReveal(null);
    setError(null);
    setNotices([]);
    setCopied('idle');
    setStarting(false);
  };

  /** Lobby 31: the copy button reports the ACTUAL clipboard result, never a fake success. */
  const copyRoom = async () => {
    try {
      await navigator.clipboard.writeText(roomId ?? '');
      setCopied('ok');
    } catch {
      setCopied('fail'); // insecure context or denied permission — say so
    }
  };

  /** Host start — locked while pending (requestKey rule: stable until completion/rejection). */
  const start = () => {
    if (starting || !connRef.current) return;
    setStarting(true);
    try {
      connRef.current.startMatch(); // completion/rejection releases via handlers
    } catch {
      setStarting(false);
    }
  };

  const onSound = () => { startAudio(); setMuted(toggleMuted()); };

  /** Connection dropped: try the seat-restoring reconnect first (30 s window). */
  const rejoin = async () => {
    const conn = connRef.current;
    setBusy(true);
    setError(null);
    try {
      if (conn && (await conn.reconnect())) {
        setNet('live');
        setScreen(mySeatRef.current === null ? 'spectating' : 'game');
      } else {
        setError('Reconnect window expired — the server keeps flying your seat on autopilot.');
        exitToMenu();
      }
    } catch (e) {
      setError(describeNetError(e, endpoint || DEFAULT_ENDPOINT));
    } finally {
      setBusy(false);
    }
  };

  const dispatch = useCallback((cmd: Command) => connRef.current?.sendCommand(cmd), []);
  const report = useMemo(() => (view && view.phase === 'game_over' ? matchReport(view) : null), [view]);

  // ---- screens ----------------------------------------------------------------

  /** M3: the auto-reconnect scrim — stays above every live screen while retrying. */
  const reconnectOverlay = net === 'reconnecting' ? (
    <div className="reconnect-overlay" role="alertdialog" aria-live="polite" aria-label="reconnecting">
      <div className="modal">
        <h3><Glyph id="network" label="" /> Connection lost</h3>
        <p className="hint">Reconnecting automatically — your seat is held for 30 s and the match keeps flying on the server.</p>
        <p className="hint dim">Nothing to do; this closes itself. If it can&apos;t get through, the next screen offers a manual retry.</p>
      </div>
    </div>
  ) : null;

  if (screen === 'form') {
    return (
      <>
        <OnlineForm
          name={name} onName={setName}
          endpoint={endpoint} onEndpoint={setEndpoint}
          hosting={hosting} onHosting={setHosting}
          joinCode={joinCode} onJoinCode={setJoinCode}
          playerCount={playerCount} humanSeats={humanSeats}
          onPlayerCount={(n) => { setPlayerCount(n); setHumanSeats(n); }}
          onHumanSeats={setHumanSeats}
          factions={factions} onFaction={(i, f) => setFactions((fs) => fs.map((old, j) => (j === i ? f : old)))}
          busy={busy} error={error}
          onConnect={() => void connect()} onExit={onExit}
          muted={muted} onSound={onSound}
        />
        {reconnectOverlay}
      </>
    );
  }

  if (screen === 'lobby') {
    return (
      <>
        <OnlineLobby
          roomId={roomId ?? ''} seats={seats} mySeat={mySeat}
          error={error} starting={starting}
          copyState={copied} onCopy={() => void copyRoom()}
          onStart={start} onLeave={exitToMenu}
          muted={muted} onSound={onSound}
        />
        {reconnectOverlay}
      </>
    );
  }

  if (screen === 'spectating') {
    return (
      <>
        <OnlineSpectating seats={seats} onLeave={exitToMenu} muted={muted} onSound={onSound} />
        {reconnectOverlay}
      </>
    );
  }

  if (screen === 'lost') {
    return (
      <>
        <OnlineLost
          busy={busy} error={error}
          onRejoin={() => void rejoin()} onExit={exitToMenu}
          muted={muted} onSound={onSound}
        />
        {reconnectOverlay}
      </>
    );
  }

  // screen === 'game', first snapshot not arrived yet
  if (!view || mySeat === null) {
    return (
      <>
        <OnlineShell kicker="Joining" title="Online">
          <div className="lb-panel">
            <p className="lb-muted">Waiting for the first snapshot…</p>
            <button className="lo-btn" onClick={exitToMenu}>Leave</button>
          </div>
        </OnlineShell>
        {reconnectOverlay}
      </>
    );
  }

  return (
    <div className="app">
      {reveal && (
        <DrawReveal
          game={view}
          reveal={{ player: mySeat, card: reveal }}
          onDone={() => setReveal(null)}
          nextNote={view.phase === 'command' && view.activePlayer === mySeat
            ? 'You owe another turn — stay at the controls.'
            : `Next up: ${view.players[view.activePlayer]?.name ?? '—'} — watch their move in the log.`}
        />
      )}
      {/* Master036 Stage 8 authorized facts: link alive (reconnect window denies the
          waiting gaps) and the drawer-only reveal overlay. Online has no handoff wall. */}
      <GameView
        game={view}
        viewer={mySeat}
        humans={[mySeat]}
        dispatch={dispatch}
        error={error}
        report={report}
        onNewGame={exitToMenu}
        remote
        connected={net === 'live'}
        blocked={reveal !== null}
      />
      <div className="onlinebar">
        <span className="chip"><Glyph id="network" label="" /> {roomId}</span>
        {notices.map((n, i) => <span key={i} className="chip">{n}</span>)}
      </div>
      {reconnectOverlay}
    </div>
  );
}