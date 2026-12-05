import Glyph from './Glyph';

/**
 * GameHeader — the shared navigation port of VISUAL's Header 13 (task 05, QA-V-054;
 * header.css/header.js adapter). One nav instance per screen: brand lockup (Brand 11,
 * task 03) · contextual phase (eyebrow + live phase text) · utility controls.
 * D-023: this never replaces the floating .cornerctl pair — the in-scope reference
 * controls stay until the shared authorized replacement is verified during real
 * reaction/choice windows (VISUAL contract: "do not blindly remove .cornerctl").
 * Pure presentation: the host owns authorization, callbacks and focus.
 */

export type HeaderAction = 'briefing' | 'civilizations' | 'sound' | 'scene' | 'menu' | 'new-game' | 'leave';

export type HeaderContext =
  | 'menu' | 'setup' | 'command' | 'waiting' | 'reaction' | 'choice' | 'handoff' | 'results';

const CONTEXTS: Record<HeaderContext, { eyebrow: string; phase: string; tone: 'normal' | 'action' | 'urgent' }> = {
  menu: { eyebrow: 'PREMIUM CLASSIC', phase: 'Main menu', tone: 'normal' },
  setup: { eyebrow: 'RALLY SETUP', phase: 'Table configuration', tone: 'normal' },
  command: { eyebrow: 'COMMAND PHASE', phase: 'Your command', tone: 'action' },
  waiting: { eyebrow: 'RALLY IN PROGRESS', phase: '', tone: 'normal' },
  reaction: { eyebrow: 'RESPONSE REQUIRED', phase: 'Reaction window', tone: 'urgent' },
  choice: { eyebrow: 'DECISION REQUIRED', phase: 'Decision pending', tone: 'urgent' },
  handoff: { eyebrow: 'PRIVATE HANDOFF', phase: 'Pass the device', tone: 'normal' },
  results: { eyebrow: 'RALLY COMPLETE', phase: 'Race complete', tone: 'action' },
};

const LABELS: Record<HeaderAction, { label: string; glyph: string }> = {
  briefing: { label: 'Briefing', glyph: 'help' },
  civilizations: { label: 'Civilizations', glyph: 'civilizations' },
  sound: { label: 'Sound off', glyph: 'sound-off' },
  // Master036 Stage 8: the table's scene & motion preferences entry point
  // (motion-contract: real settings in the existing accessible header controls).
  scene: { label: 'Scene', glyph: 'settings' },
  menu: { label: 'Menu', glyph: 'back' },
  'new-game': { label: 'New game', glyph: 'back' },
  leave: { label: 'Leave table', glyph: 'back' },
};

/** Public reference controls survive every locked decision window (D-023 / header.js controls()).
 *  Master036 Stage 8: 'scene' rides the unlocked table rows (command/waiting/results) —
 *  decision windows stay locked to the reference pair, exactly like the master's lock. */
const controlsFor = (context: HeaderContext): HeaderAction[] => {
  if (context === 'reaction' || context === 'choice' || context === 'handoff') return ['briefing', 'civilizations'];
  if (context === 'menu') return ['briefing', 'civilizations', 'sound'];
  if (context === 'setup') return ['briefing', 'civilizations', 'sound', 'menu'];
  if (context === 'command' || context === 'waiting' || context === 'results') return ['briefing', 'civilizations', 'sound', 'scene', 'new-game'];
  return ['leave']; // online contexts — wired with task 23
};

export default function GameHeader({ context, phaseText, muted, disabled, onAction }: {
  context: HeaderContext;
  phaseText?: string; // live phase copy — overrides the context default
  muted?: boolean; // false → the button reads "Sound on" (pressed state)
  disabled?: HeaderAction[]; // temporarily unavailable utilities keep their seat
  onAction: (a: HeaderAction) => void;
}) {
  const info = CONTEXTS[context];
  const locked = context === 'reaction' || context === 'choice' || context === 'handoff';
  const actions = controlsFor(context);
  return (
    <header className="lo-nav-shell" data-context={context} data-locked={locked}>
      <div className="lo-nav-brand">
        <img className="lo-emblem" src="/visual/LO-BRAND-11-EMBLEM-GOLD.svg" alt="" />
        <div className="lo-brand-copy">
          <img className="lo-wordmark" src="/visual/LO-BRAND-11-LOCKUP-HORIZONTAL-LIGHT.svg" alt="LAST ORBIT" />
          <small>THE GRAND SOLAR RALLY</small>
        </div>
      </div>
      <div className="lo-nav-context" data-tone={info.tone} data-empty={context === 'waiting' && !phaseText}>
        <span className="lo-phase-dot" aria-hidden="true" />
        <div className="lo-context-copy">
          <small>{info.eyebrow}</small>
          <strong>{phaseText || info.phase}</strong>
        </div>
      </div>
      <nav className="lo-nav-actions" aria-label="Game utilities" style={{ '--nav-count': actions.length } as React.CSSProperties}>
        {actions.map((a) => {
          let def = { ...LABELS[a] };
          if (a === 'sound' && !muted) def = { label: 'Sound on', glyph: 'sound-on' };
          return (
            <button
              key={a}
              type="button"
              className="lo-nav-btn"
              data-action={a}
              aria-pressed={a === 'sound' ? !muted : undefined}
              aria-label={def.label}
              disabled={disabled?.includes(a)}
              onClick={() => onAction(a)}
            >
              <span className="lo-nav-icon" aria-hidden="true"><Glyph id={def.glyph} label="" /></span>
              <span>{def.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
