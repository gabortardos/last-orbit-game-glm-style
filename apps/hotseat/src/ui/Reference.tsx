/**
 * Master 036 Stage 7 — Reference 32 host adapter (D-051: ported together with the
 * Codex as one step; canon32 replaces the canon15/16-era inline briefing/civ data).
 *
 * Presentation: `production/reference.js` + `reference.css` (registered in the cascade
 * via v1-master.css) — the `.lo-reference` dialog is the ONLY authorized reference
 * presentation, and per the contract there is no parallel dialog mount ("no double-mount").
 * Like Lobby 31 (D-050), the reference IIFE stays unshipped: this component implements
 * its `LOReference.mount/update/close` behavior as a React adapter over the verified
 * `canon32` archive (`visual/canon32.ts`), carrying the four GAME-verified briefing
 * corrections and the three r-notes verbatim from `reference.js renderBrief`.
 *
 * Contract (reference-contract.json / D-023):
 *  - public reference data only — authorized=true, open=true and privacy=false are
 *    host constants represented by `model !== null` (never any hand/deck content);
 *  - every open carries a unique contextKey; the dismissed set prevents stale replays;
 *  - Escape/button close report `{contextKey, reason}` and the HOST restores focus to
 *    the authorized trigger (GAME validates and restores — Setup/GameView own it);
 *  - the native `<dialog>` renders in the top layer, so the reference stays reachable
 *    during real reaction/choice windows above every overlay;
 *  - briefing section markup is trusted static archived text (canon32.sections,
 *    hash-pinned sources) — never host text (same rule as reference.js);
 *  - glyphs render through the approved GLYPH pack (reference.js used window.LO_GLYPHS).
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  BRIEFING_NOTES, CANON32, CIV_FACTION, applyModuleSpans, canonCard, canonSheet,
  cardOrder, correctedBriefingSection,
} from './visual/canon32';
import type { ModuleBooleans, ReferenceView } from './visual/canon32';
import Glyph from './Glyph';

/** The open model — reference.js update() input, with the host constants folded in. */
export interface ReferenceModel {
  /** unique per open (reference-contract: GAME issues it) */
  contextKey: string;
  initialView: ReferenceView;
  /** actual module booleans only — never invented */
  modules?: ModuleBooleans;
  /** optional deep-link into the codex / card library */
  civilization?: string;
  card?: string;
}

export type ReferenceAssetType = 'brand' | 'environment' | 'portrait' | 'card';
/** Typed approved asset resolver — returns null when no asset is bound (no src attr). */
export type ReferenceAssetResolver = (type: ReferenceAssetType, id: string) => string | null;
export type ReferenceCloseReason = 'escape' | 'button';

/** reference.js update() validation, minus the host-constant flags. */
export function isValidReferenceModel(model: ReferenceModel | null | undefined): model is ReferenceModel {
  return !!model
    && typeof model.contextKey === 'string'
    && model.contextKey.length > 0
    && (model.initialView === 'briefing' || model.initialView === 'codex' || model.initialView === 'cards');
}

function Heading({ kicker, title, intro }: { kicker: string; title: string; intro: string }) {
  return (
    <>
      <div className="r-kicker">{kicker}</div>
      <h1>{title}</h1>
      <p className="r-intro">{intro}</p>
    </>
  );
}

function Picker({ label, id, items, value, onChange }: {
  label: string;
  id: string;
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="r-picker" htmlFor={id}>
      {label}
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
  );
}

function BriefingView({ modules, asset }: { modules?: ModuleBooleans; asset: ReferenceAssetResolver }) {
  const hero = asset('brand', 'briefing');
  return (
    <div className="r-briefing" data-view="briefing">
      {hero && <img className="r-hero" src={hero} alt="" />}
      {CANON32.sections.map((sectionHtml, i) => {
        const note = BRIEFING_NOTES[i];
        return (
          <div className="r-para" data-note={note ? 'y' : 'n'} key={i}>
            <div
              className="r-section"
              data-i={i}
              dangerouslySetInnerHTML={{ __html: applyModuleSpans(correctedBriefingSection(sectionHtml), modules) }}
            />
            {note && <p className="r-note" data-i={i}>{`Note — ${note}`}</p>}
          </div>
        );
      })}
    </div>
  );
}

function CodexView({ initial, asset }: { initial?: string; asset: ReferenceAssetResolver }) {
  const first = initial && canonSheet(initial) ? initial : 'mercury';
  const [current, setCurrent] = useState(first);
  const sheet = canonSheet(current);
  const civ = CANON32.civs.find((c) => c.id === current);
  const portrait = asset('portrait', current);
  return (
    <div className="r-codex" data-view="codex">
      <Picker
        label="Codex"
        id="r-codex-picker"
        items={CANON32.sheets.map((s) => ({ id: s.id, label: s.title }))}
        value={current}
        onChange={setCurrent}
      />
      {sheet && civ && (
        <div className="r-sheet" data-civ={civ.id}>
          {portrait && <img className="r-portrait" src={portrait} alt={civ.origin} />}
          <div className="r-sheet-title">{sheet.title}</div>
          <div className="r-sheet-sub">
            {`${civ.origin} — ${civ.name} · ${CIV_FACTION[civ.id as keyof typeof CIV_FACTION]}`}
          </div>
          {sheet.paras.map((para, i) => (
            <p className={para.label ? 'r-paralabel' : 'r-para'} key={i}>
              {para.label && <strong>{`${para.label} `}</strong>}
              {para.text}
            </p>
          ))}
          <p className="r-sheet-hook" data-kind="hook">{civ.hook}</p>
        </div>
      )}
    </div>
  );
}

function CardsView({ initial, asset }: { initial?: string; asset: ReferenceAssetResolver }) {
  const first = initial && canonCard(initial) ? initial : 'rupture';
  const [current, setCurrent] = useState(first);
  const card = canonCard(current);
  const face = asset('card', current);
  const groups = CANON32.groups.map((group) => (
    <Fragment key={group.label}>
      <h2 className="r-group-label">{group.label}</h2>
      <ul className="r-group" data-group={group.label}>
        {group.ids.map((id) => {
          const c = canonCard(id);
          if (!c) return null;
          const active = id === current;
          return (
            <li key={id}>
              <button
                type="button"
                className={`r-cardname${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setCurrent(id)}
              >
                {c.name}
              </button>
            </li>
          );
        })}
      </ul>
    </Fragment>
  ));
  return (
    <div className="r-cards" data-view="cards">
      <div className="r-cardgrid">{groups}</div>
      {card && (
        <div className="r-carddetail" data-card={card.id}>
          {face && <img className="r-cardface" src={face} alt={card.name} />}
          <h2 className="r-cardtitle">{card.name}</h2>
          <p className="r-cardblurb">{card.blurb}</p>
          <p className="r-cardmeta">Deck order · {cardOrder.indexOf(card.id) + 1} of {cardOrder.length}</p>
        </div>
      )}
    </div>
  );
}

export interface ReferenceProps {
  /** null = dialog renders closed (authorized=true/open=false gate) */
  model: ReferenceModel | null;
  assets?: ReferenceAssetResolver;
  /** reference.js update() validation + button-close reason reporting */
  onClose: (report: { contextKey: string; reason: ReferenceCloseReason }) => void;
}

export default function Reference({ model, assets, onClose }: ReferenceProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dismissed = useRef<Set<string>>(new Set());
  const valid = isValidReferenceModel(model);
  const stale = !!model && dismissed.current.has(model.contextKey);
  const [view, setView] = useState<ReferenceView>(valid ? model.initialView : 'briefing');

  // Re-arm when a NEW context opens; a dismissed contextKey can never replay
  // (reference.js update() reject guard — prevents stale GAME echoes).
  useEffect(() => {
    if (valid && !stale) setView(model.initialView);
  }, [valid, stale, model]);

  // SSR/no-dialog safety + top-layer open (D-023: stays above mid-reaction overlays).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (valid && !stale && !dialog.open) dialog.showModal();
    if ((!valid || stale) && dialog.open) dialog.close();
  });

  if (!valid || stale) {
    return <dialog className="lo-reference" ref={dialogRef} data-context="" />;
  }

  const close = (reason: ReferenceCloseReason) => {
    if (!dialogRef.current?.open) return;
    dismissed.current.add(model.contextKey);
    dialogRef.current.close();
    onClose({ contextKey: model.contextKey, reason });
  };

  return (
    <dialog className="lo-reference" ref={dialogRef} data-context={model.contextKey} data-view={view}
      onCancel={() => close('escape')}>
      <div className="r-frame">
        <nav className="r-viewtabs" aria-label="Reference views">
          {(['briefing', 'codex', 'cards'] as ReferenceView[]).map((v) => (
            <button
              type="button"
              key={v}
              className={`r-tab${view === v ? ' is-active' : ''}`}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v === 'briefing' ? 'Briefing' : v === 'codex' ? 'Codex' : 'Card library'}
            </button>
          ))}
        </nav>
        <div className="r-body">
          {view === 'briefing' && <BriefingView modules={model.modules} asset={assets ?? (() => null)} />}
          {view === 'codex' && <CodexView initial={model.civilization} asset={assets ?? (() => null)} />}
          {view === 'cards' && <CardsView initial={model.card} asset={assets ?? (() => null)} />}
        </div>
        <footer className="r-foot">
          <div className="r-brandline">
            <Glyph id="codex" /> Master 036 · {CANON32.meta.version} · {CANON32.meta.maintainer}
          </div>
          <button type="button" className="r-close" onClick={() => close('button')}>Close reference</button>
        </footer>
      </div>
    </dialog>
  );
}