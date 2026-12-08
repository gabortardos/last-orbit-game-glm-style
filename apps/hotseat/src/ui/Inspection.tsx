/* Master 036 Inspection 19 — React adapter over the verbatim inspection.css family
   (Stage 2, docs/INTEGRATION.md step 5). The caller supplies authorized, current
   card info and legal action descriptors; no rules engine here. DOM contract:
   div.lo-inspection > .inspect-top / .inspect-grid (figure.inspect-frame +
   .inspect-copy with heading, meta, rules, actions and optional picker). */
import type { CSSProperties } from 'react';
import type { CardKind } from '@last-orbit/game-core';
import { GLYPH } from './glyphs';
import { CATEGORY_LABEL, HAND_ACCENT, type InspectAction, type InspectPicker } from './handModel';

export interface InspectCard {
  id: CardKind;
  name: string;
  category: string;
  blurb: string;
  src: string;
  timing: string;
}

export default function Inspection({ authorized = true, readOnly = false, card, count, actions = [], status, picker, onBack, onAction, onChoose, onCancel }: {
  authorized?: boolean;
  readOnly?: boolean;
  card?: InspectCard | null;
  count: number;
  actions?: InspectAction[];
  status?: string | null;
  picker?: InspectPicker | null;
  onBack?: () => void;
  onAction?: (id: string) => void;
  onChoose?: (id: string) => void;
  onCancel?: () => void;
}) {
  // Master render(): an unauthorized/empty model clears the mount (the :empty
  // rule then hides the frame) — we simply render nothing. No hooks: all state
  // (selection, open picker) is owned by the GameView adapter, like the master's cb.
  if (!authorized || !card || !(count > 0)) return null;
  const c = card;
  return (
    <div className="lo-inspection">
      <div className="inspect-top">
        <span className="inspect-kicker">Selected card / inspection</span>
        <button type="button" className="lo-btn" data-tone="quiet" data-inspect-back onClick={() => onBack?.()}>Back to hand</button>
      </div>
      <div className="inspect-grid" style={{ '--inspect-accent': HAND_ACCENT[c.category] ?? HAND_ACCENT.action } as CSSProperties}>
        <figure className="inspect-frame">
          <img className="inspect-face" src={c.src} alt={`${c.name} card face`} draggable={false} />
        </figure>
        <div className="inspect-copy" tabIndex={readOnly ? 0 : -1} role={readOnly ? "region" : undefined} aria-label={readOnly ? "Card rules and details" : undefined}>
          <div className="inspect-heading">
            <span className="inspect-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GLYPH[c.id] ?? '' }} />
            <div>
              <div className="inspect-type">{CATEGORY_LABEL[c.category] ?? c.category}</div>
              <h3>{c.name}{count > 1 ? ' ×' + count : ''}</h3>
            </div>
          </div>
          <div className="inspect-meta">
            <span>{count} {count === 1 ? 'copy' : 'copies'} in hand</span>
            <span>{c.timing}</span>
          </div>
          <div>
            <h4>Card rules</h4>
            <p className="inspect-rules">{c.blurb}</p>
          </div>
          {readOnly ? <p className="inspect-preview">Read only · choose your response in the reaction controls.</p> : <div className="inspect-actions">
            <h4>Command options</h4>
            {actions.map((a) => (
              <button
                key={a.id}
                type="button"
                className="lo-btn"
                data-tone={a.primary ? 'primary' : 'quiet'}
                disabled={a.disabled}
                onClick={() => { if (!a.disabled) onAction?.(a.id); }}
              >
                {a.label}
              </button>
            ))}
            {status ? <p className="inspect-status">{status}</p> : null}
          </div>}
          {!readOnly && picker ? (
            <section className="inspect-picker" aria-label={picker.title}>
              <h4>{picker.title}</h4>
              <div className="inspect-choice-list">
                {picker.options.length === 0
                  ? <p className="inspect-empty">No options available.</p>
                  : picker.options.map((o) => (
                    <button key={o.id} type="button" className="lo-btn" onClick={() => onChoose?.(o.id)}>{o.label}</button>
                  ))}
              </div>
              <button type="button" className="lo-btn" data-tone="quiet" data-inspect-cancel onClick={() => onCancel?.()}>Cancel</button>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
