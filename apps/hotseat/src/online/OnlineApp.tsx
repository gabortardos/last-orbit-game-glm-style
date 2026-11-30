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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchReport } from '@last-orbit/game-core';
import type { CardKind, Command, FactionId } from '@last-orbit/game-core';
import GameView from '../ui/GameView';
import { DrawReveal } from '../ui/Overlays';
import { FACTION_LABEL } from '../ui/factions';
import { LOG_SFX, sfx } from '../audio';
import { OnlineConn, describeNetError, initialEndpointFrom } from './net';
import type { SeatInfo, SeatViewMsg } from './types';
import HelpTip from '../ui/Help'; // Master036 Stage 4: Help 28 dedicated field descriptions
import { ENDPOINT_HELP } from '../ui/helpTexts';

const DEFAULT_ENDPOINT = 'ws://localhost:2567';

type Screen = 'form' | 'lobby' | 'game' | 'spectating' | 'lost';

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
      if (m.started) setScreen(seat === null ? 'spectating' : 'game');
    };
    conn.handlers.seats = (m) => {
      setSeats(m.seats);
      if (m.started && mySeatRef.current === null && screenRef.current !== 'form') setScreen('spectating');
    };
    conn.handlers.started = () => setScreen(mySeatRef.current === null ? 'spectating' : 'game');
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
    conn.handlers.reject = (m) => setError(m.error);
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
  };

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
        <h3>📡 Connection lost</h3>
        <p className="hint">Reconnecting automatically — your seat is held for 30 s and the match keeps flying on the server.</p>
        <p className="hint dim">Nothing to do; this closes itself. If it can&apos;t get through, the next screen offers a manual retry.</p>
      </div>
    </div>
  ) : null;

  if (screen === 'form') {
    return (
      <div className="setup">
        <h1>☀️ Last Orbit — 🌐 Online</h1>
        <p className="tagline">Live match on the authoritative server: one screen per captain, room codes, server bots fill empty seats.</p>

        <label className="row">
          Captain name:
          <input className="name" value={name} placeholder="Captain" maxLength={20} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="row">
          Server:
          <input className="name" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} />
          {/* Help 28 (Stage 4): dedicated field description replaces the native title */}
          <HelpTip title={ENDPOINT_HELP.title} body={ENDPOINT_HELP.body} label={`About ${ENDPOINT_HELP.title}`} />
        </label>

        <div className="row">
          <button className={`mini ${hosting ? 'on' : ''}`} onClick={() => setHosting(true)}>🏠 Host a table</button>
          <button className={`mini ${!hosting ? 'on' : ''}`} onClick={() => setHosting(false)}>🎫 Join with a code</button>
        </div>

        {hosting ? (
          <>
            <label className="row">
              Captains:
              <select value={playerCount} onChange={(e) => { const n = Number(e.target.value); setPlayerCount(n); setHumanSeats(n); }}>
                {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="row">
              Human seats:
              <select value={humanSeats} onChange={(e) => setHumanSeats(Number(e.target.value))}>
                {Array.from({ length: playerCount }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <p className="hint">Seats nobody holds at start fly as server-side AI captains — pick 1 for solo-vs-bots online.</p>
            <div className="fleetrow">
              <span className="flabel">Fleets (optional — classic seats play the tested vanilla game; seat 1 is you):</span>
              {Array.from({ length: playerCount }, (_, i) => i).map((i) => (
                <label key={i} className="fleetpick">
                  <select
                    value={factions[i] ?? ''}
                    onChange={(e) => setFactions((fs) => fs.map((f, j) => (j === i ? ((e.target.value || null) as FactionId | null) : f)))}
                  >
                    <option value="">Seat {i + 1} — classic</option>
                    {Object.entries(FACTION_LABEL).map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>
              ))}
              <div className="fleetnote">
                <span>Faction powers — all opt-in, once per match, spent publicly (AI captains fly these too):</span>
                <span>☿ Flare Skip — when attacked, redirect it for free (payload still grows)</span>
                <span>♀ Court Favor — when requisitioned, flip it: they gift you instead</span>
                <span>♂ Salvage Run — take any discard card for free on your turn (📡-able)</span>
                <span>♃ Storm Shout — when you draw a storm, another captain jettisons instead</span>
                <span>🌍 Kit Bash — play one ❄️/🛠️ as a full pair: siphon (📡-able, ↪️-able)</span>
                <span>♄ Ringwall — a theft of their cards fizzles (⚡/🧲 vandalism still bites)</span>
                <span>♅ Axial Tilt — an attack aimed at them slides to someone else, un-grown</span>
                <span>♆ Deep Sight — a free private peek at the top 3 cards of the deck</span>
              </div>
            </div>
          </>
        ) : (
          <label className="row">
            Room code:
            <input className="name" value={joinCode} placeholder="from the host" onChange={(e) => setJoinCode(e.target.value)} />
          </label>
        )}

        <button className="primary big" disabled={busy} onClick={() => void connect()}>
          {busy ? 'Connecting…' : hosting ? 'Open the table' : 'Join the table'}
        </button>
        {error && <div className="error">{error}</div>}
        <button className="ghost" onClick={onExit}>← Back to local modes</button>
        <p className="hint">The server must be running: <b>npm run dev:server</b> (ws://localhost:2567). Local modes (pass-and-play, solo vs AI) stay on this device.</p>
      </div>
    );
  }

  if (screen === 'lobby') {
    const isHost = mySeat === 0;
    return (
      <div className="setup">
        <h1>🌐 Table lobby</h1>
        <div className="row">
          <span className="hint">Room code — share it with your captains:</span>
          <b className="roomcode">{roomId}</b>
          <button className="ghost" onClick={() => void navigator.clipboard?.writeText(roomId ?? '')}>copy</button>
        </div>
        <div className="sect">Seats</div>
        {seats.map((s) => (
          <div key={s.seat} className="seatrow">
            <span className="seatno">Seat {s.seat + 1}</span>
            <span className="pname">{s.kind === 'open' ? '— open —' : s.name}{s.seat === mySeat ? ' (you)' : ''}</span>
            <span className="chip">{s.kind === 'human' ? (s.connected ? '🌐 connected' : 'offline') : s.kind === 'bot' ? '🤖 AI' : 'open'}</span>
            {s.faction && (<span className="chip">{FACTION_LABEL[s.faction].split('·')[0].trim()}</span>)}
          </div>
        ))}
        {isHost ? (
          <>
            <button className="primary big" onClick={() => connRef.current?.startMatch()}>
              Begin the Rally — empty seats become AI
            </button>
            <p className="hint">You are the host (seat 1). Once started, late joiners can only watch.</p>
          </>
        ) : (
          <p className="hint">Waiting for the host to begin…{mySeat === null ? ' Table is full — you would join as a spectator.' : ''}</p>
        )}
        {error && <div className="error">{error}</div>}
        <button className="ghost" onClick={exitToMenu}>Leave the table</button>
        {reconnectOverlay}
      </div>
    );
  }

  if (screen === 'spectating') {
    return (
      <div className="setup">
        <h1>🌐 Spectating</h1>
        <p className="hint">You joined a live match without a seat — the full spectator view (Derelict UX) is the next online step (docs/17).</p>
        <div className="sect">Seats</div>
        {seats.map((s) => (
          <div key={s.seat} className="seatrow">
            <span className="seatno">Seat {s.seat + 1}</span>
            <span className="pname">{s.kind === 'open' ? '— open —' : s.name}</span>
            <span className="chip">{s.kind === 'human' ? (s.connected ? '🌐 connected' : 'offline') : s.kind === 'bot' ? '🤖 AI' : 'open'}</span>
            {s.faction && (<span className="chip">{FACTION_LABEL[s.faction].split('·')[0].trim()}</span>)}
          </div>
        ))}
        <button className="ghost" onClick={exitToMenu}>Leave</button>
        {reconnectOverlay}
      </div>
    );
  }

  if (screen === 'lost') {
    return (
      <div className="setup">
        <h1>📡 Connection lost</h1>
        <p className="hint">The server holds your seat for 30 s, then flies it on autopilot — the match goes on without stalling.</p>
        <button className="primary big" disabled={busy} onClick={() => void rejoin()}>{busy ? 'Reconnecting…' : 'Reconnect to my seat'}</button>
        {error && <div className="error">{error}</div>}
        <button className="ghost" onClick={exitToMenu}>Back to the menu</button>
      </div>
    );
  }

  // screen === 'game'
  if (!view || mySeat === null) {
    return (
      <div className="setup">
        <h1>🌐 Online</h1>
        <p className="hint">Waiting for the first snapshot…</p>
        <button className="ghost" onClick={exitToMenu}>Leave</button>
      </div>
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
      <GameView
        game={view}
        viewer={mySeat}
        humans={[mySeat]}
        dispatch={dispatch}
        error={error}
        report={report}
        onNewGame={exitToMenu}
        remote
      />
      <div className="onlinebar">
        <span className="chip">🌐 {roomId}</span>
        {notices.map((n, i) => <span key={i} className="chip">{n}</span>)}
      </div>
      {reconnectOverlay}
    </div>
  );
}