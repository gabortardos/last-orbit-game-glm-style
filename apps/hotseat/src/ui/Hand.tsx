/* Master 036 Hand 18 — React adapter over the verbatim hand.css family (Stage 2,
   docs/INTEGRATION.md step 5). DOM contract: section.lo-hand > .hand-tools /
   .hand-rail (role=region) / .hand-empty / .hand-foot, one .hand-tile per distinct
   kind with stable keys. Authorized view model only — never raw deck or other
   hands. The master's browse/scroll/roving-focus behaviors are ported 1:1 with
   ResizeObserver cleanup; SSR renders the static contract (effects are client-only). */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { CardKind } from '@last-orbit/game-core';
import { GLYPH } from './glyphs';
import { groupHand, HAND_ACCENT } from './handModel';

/** Master browse step: tile width 230px + 12px gap, widened to fill the viewport. */
const STEP = 242;

export default function Hand({ hand, selected, authorized = true, onSelect, foot }: {
  hand: CardKind[];
  selected?: CardKind | null;
  authorized?: boolean;
  onSelect?: (id: CardKind) => void;
  foot?: string; // master overlays override the foot copy in read-only contexts
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState('0 / 0');
  const [edges, setEdges] = useState({ prev: true, next: false });
  const items = useMemo(() => groupHand(hand), [hand]);

  /** Master update(): edge-disabled states + the visible "n–m / total" readout. */
  const update = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    setEdges({ prev: rail.scrollLeft <= 1, next: rail.scrollLeft >= max - 1 });
    const r = rail.getBoundingClientRect();
    const visible = Array.from(rail.querySelectorAll<HTMLElement>('.hand-tile'))
      .map((e, i) => ({ i, b: e.getBoundingClientRect() }))
      .filter((x) => x.b.right > r.left + 1 && x.b.left < r.right - 1);
    setRange(visible.length ? `${visible[0].i + 1}–${visible[visible.length - 1].i + 1} / ${items.length}` : '0 / 0');
  }, [items.length]);

  useEffect(() => {
    update();
    const rail = railRef.current;
    if (!rail || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => (rail.isConnected ? update() : observer.disconnect()));
    observer.observe(rail);
    return () => observer.disconnect();
  }, [update]);

  if (!authorized) return null;

  /** Master browse(d): page by the step width, clamped, then refresh the readout. */
  const browse = (dir: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    rail.scrollLeft = Math.max(0, Math.min(max, rail.scrollLeft + dir * Math.max(STEP, Math.floor(rail.clientWidth / STEP) * STEP)));
    update();
  };

  /** Master ensure(): nudge a focused tile fully into view. */
  const ensureVisible = (el: HTMLElement) => {
    const rail = railRef.current;
    if (!rail) return;
    const b = el.getBoundingClientRect();
    const r = rail.getBoundingClientRect();
    if (b.left < r.left + 5) rail.scrollLeft += b.left - r.left - 5;
    else if (b.right > r.right - 5) rail.scrollLeft += b.right - r.right + 5;
    update();
  };

  /** Master per-tile keydown: ArrowLeft/Right/Home/End rove tile focus. */
  const onTileKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const tiles = railRef.current?.querySelectorAll<HTMLElement>('.hand-tile');
    if (!tiles || tiles.length === 0) return;
    const j = e.key === 'ArrowRight' ? index + 1 : e.key === 'ArrowLeft' ? index - 1 : e.key === 'Home' ? 0 : tiles.length - 1;
    const target = tiles[Math.max(0, Math.min(tiles.length - 1, j))];
    target?.focus({ preventScroll: true });
  };

  return (
    <section className="lo-hand" aria-label="Your authorized hand">
      <div className="hand-tools" hidden={items.length === 0}>
        <span className="hand-count">
          {hand.length} {hand.length === 1 ? 'card' : 'cards'} · {items.length} distinct {items.length === 1 ? 'type' : 'types'}
        </span>
        <div className="hand-nav">
          <button type="button" data-browse="prev" aria-label="Browse previous cards" disabled={edges.prev} onClick={() => browse(-1)}>‹ Previous</button>
          <span className="hand-range" aria-live="off">{range}</span>
          <button type="button" data-browse="next" aria-label="Browse next cards" disabled={edges.next} onClick={() => browse(1)}>Next ›</button>
        </div>
      </div>
      <div className="hand-rail" role="region" aria-label="Scrollable card hand" tabIndex={0} ref={railRef} onScroll={update} hidden={items.length === 0}>
        {items.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className="hand-tile"
            data-card-id={c.id}
            aria-pressed={selected === c.id}
            aria-label={`${c.name}, ${c.count} ${c.count === 1 ? 'card' : 'cards'}, ${c.timing}`}
            style={{ '--card-accent': HAND_ACCENT[c.category] ?? HAND_ACCENT.action } as CSSProperties}
            onFocus={(e) => ensureVisible(e.currentTarget)}
            onKeyDown={(e) => onTileKeyDown(e, i)}
            onClick={() => onSelect?.(c.id)}
          >
            <span className="hand-qty" data-single={c.count === 1}>{c.count === 1 ? '1 card' : '×' + c.count}</span>
            <img className="hand-face" src={c.src} alt="" draggable={false} />
            <span className="hand-label">
              <span className="glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GLYPH[c.id] ?? '' }} />
              <strong>{c.name}</strong>
            </span>
            <span className="hand-timing">{c.timing}</span>
            <span className="hand-selection">{selected === c.id ? 'Selected' : ''}</span>
          </button>
        ))}
      </div>
      {items.length === 0 && <p className="hand-empty">Your hand is empty.</p>}
      <p className="hand-foot">{foot ?? 'Select a card to read it, then act. Browse sideways with the controls, touch or keyboard. Matching Components in pairs steal; a lone Component scraps for a peek at the deck.'}</p>
    </section>
  );
}
