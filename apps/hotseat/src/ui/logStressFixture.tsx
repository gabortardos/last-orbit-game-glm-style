/**
 * TEST-ONLY LOG-STRESS FIXTURE (R1-A03, D-053) — never rendered in normal
 * builds. Mounted only when BOTH conditions hold:
 *   1. the app was built with VITE_TEST_FIXTURES=1 (the Playwright webServer
 *      env; plain `npm run build` leaves it undefined), and
 *   2. the page URL carries ?logstress(&n=<entries>&reader=<seat>).
 *
 * It renders the REAL LogFeed component inside the REAL R1 shell chrome
 * (header/HUD/workspace/dock stubs with the production classes) fed with
 * engine-shaped authorized history data generated deterministically. This is
 * a fixture, not a synthetic controller: no production code path can reach
 * it, and the engine is untouched.
 */
import { StrictMode, useCallback, useMemo, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import type { CardKind, LogEntry } from '@last-orbit/game-core';
import { LogFeed } from './Overlays';
import type { ClientGame } from '../online/types';

const NAMES = ['Amara', 'Bram', 'Vesper', 'Cinder', 'Noor'];

function makeEntries(n: number): LogEntry[] {
  const kinds: CardKind[] = ['deflector', 'override', 'coolant', 'hull', 'containment'];
  const out: LogEntry[] = [];
  for (let i = 0; i < n; i++) {
    const seat = i % NAMES.length;
    if (i % 10 === 0) out.push({ turn: Math.floor(i / 4) + 1, type: 'turn_start', data: { player: seat }, visibility: 'public' });
    else if (i % 10 === 7) out.push({ turn: Math.floor(i / 4) + 1, type: 'draw', data: { player: seat, deckLeft: 60 - (i % 60) }, visibility: 'public' });
    else if (i % 25 === 9) out.push({ turn: Math.floor(i / 4) + 1, type: 'rupture_reveal', data: { player: seat }, visibility: 'public' });
    else out.push({ turn: Math.floor(i / 4) + 1, type: 'play', data: { player: seat, cards: [kinds[i % kinds.length]], target: (seat + 1) % NAMES.length }, visibility: 'public' });
  }
  return out;
}

function makeGame(n: number, reader: number): ClientGame {
  return {
    players: NAMES.map((name, id) => ({ id, name, alive: true, hand: [] as CardKind[] })),
    activePlayer: reader,
    log: makeEntries(n),
  } as unknown as ClientGame;
}

export function LogStress({ n, reader, onReader }: { n: number; reader: number; onReader: (r: number) => void }) {
  // R1-W07 (third owner playtest): LIVE growth — the same mounted LogFeed grows
  // from n to 8→60→150→800 without any page reload (the QA-V-085 evidence gap:
  // per-n page loads never exercised real appends on a mounted container).
  const [count, setCount] = useState(n);
  const game = useMemo(() => makeGame(count, reader), [count, reader]);
  return (
    <div className="app v1">
      <div className="table v1 lo-controls r1" data-phase="command" data-tab="hand">
        <div className="lo-nav-shell" data-testid="header">
          <span className="lo-nav-brand">LAST ORBIT — log stress fixture</span>
          <span data-testid="fixture-count">{count} entries · reader {reader}</span>
        </div>
        <div className="lo-hud hudstrip" data-view="command">
          <div className="systems" style={{ '--metric-count': 6 } as CSSProperties}>
            <div className="metric"><span className="value">61</span><span className="label">Deck</span></div>
            <div className="metric"><span className="value">0</span><span className="label">Discard</span></div>
          </div>
          <div className="scene-space" aria-hidden="true" />
        </div>
        <div className="layout">
          <aside className="rail"><section className="panel"><div className="panelhead"><span>CAPTAINS</span></div><div className="body players" /></section></aside>
          <main className="main"><section className="panel"><div className="panelhead"><span>ACTION</span></div><div className="body" /></section></main>
          <aside className="right">
            <LogFeed game={game} viewer={reader} />
          </aside>
        </div>
        <footer className="lo-dock panel" data-testid="dock" data-phase="command">
          <div className="lo-dock-info"><strong>Fixture dock</strong><span className="lo-dock-note">geometry sentinel</span></div>
          <button type="button" className="primary lo-btn" data-dock="end">End turn · draw</button>
        </footer>
        <nav className="lo-tabs" aria-label="Workspace sections" style={{ display: 'none' }} />
      </div>
      {/* fixture-only controls (outside the measured shell) */}
      <div data-testid="fixture-controls" style={{ position: 'fixed', bottom: 0, right: 0, zIndex: 999, display: 'flex', gap: 4 }}>
        <button type="button" onClick={() => onReader((reader + 1) % NAMES.length)} data-testid="switch-reader">switch reader</button>
        <button type="button" onClick={() => setCount(60)} data-testid="grow-60">grow 60</button>
        <button type="button" onClick={() => setCount(150)} data-testid="grow-150">grow 150</button>
        <button type="button" onClick={() => setCount(800)} data-testid="grow-800">grow 800</button>
        <button type="button" onClick={() => setCount((c) => c + 40)} data-testid="grow-40">+40</button>
      </div>
    </div>
  );
}

export function mountLogStress(host: HTMLElement) {
  const params = new URLSearchParams(window.location.search);
  const n = Math.max(0, Number(params.get('n') ?? '800') || 800);
  function Host() {
    const [reader, setReader] = useState(0);
    const switcher = useCallback((x: number) => setReader(x), []);
    return <StrictMode><LogStress n={n} reader={reader} onReader={switcher} /></StrictMode>;
  }
  createRoot(host).render(<Host />);
}
