import { useEffect, useRef } from 'react';
import type { MotionMode, ScenePrefs } from './scenePrefs';

/**
 * Master036 Stage 8 — the table's scene & motion preferences (motion-contract:
 * "Expose pause/mode in existing accessible settings"; reveal-contract scenic
 * `recommendedDefault: false`; INTEGRATION.md step 6: "Only real settings and
 * state"). A native `<dialog>` in the top layer (D-023 reachability — the
 * Reference.tsx pattern); A15 focus return is the HOST's job (GameView captures
 * the opener and refocuses it on close). Presentation only — nothing here
 * touches game state (A02/A03/A14); the fixture's review-only controls were
 * excluded by the master itself.
 */
export default function SceneSettings({ open, prefs, onChange, onClose }: {
  open: boolean;
  prefs: ScenePrefs;
  onChange: (next: ScenePrefs) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (!open || !dlg) return;
    if (!dlg.hasAttribute('open')) dlg.showModal();
    return () => dlg.close();
  }, [open]);
  const plate = prefs.backdrop === 'plate';
  return (
    <dialog className="lo-scenesettings" ref={ref} onCancel={onClose}>
      <div className="modal">
        <h3>Scene &amp; motion</h3>
        <small>Presentation only — never affects the race. Game timers keep running.</small>

        <div className="chooser">
          <span className="hint">Backdrop</span>
          {(
            [
              ['plate', 'Cinematic plate', 'Approved Master036 art + drift layers'],
              ['legacy', 'Living solar system', 'D-038 WebGL engine (legacy mode)'],
            ] as const
          ).map(([id, label, note]) => (
            <button
              key={id} type="button"
              className={`fleet lo-choice ${prefs.backdrop === id ? 'on' : ''}`}
              aria-pressed={prefs.backdrop === id}
              onClick={() => onChange({ ...prefs, backdrop: id })}
            >
              <strong>{label}</strong><small>{note}</small>
            </button>
          ))}
          <small>The two backdrops never render together.</small>
        </div>

        <div className="chooser">
          <span className="hint">Background motion</span>
          {(
            [
              ['cinematic', 'Cinematic', 'Full drift + glow'],
              ['economy', 'Economy', 'Gentle default drift'],
              ['static', 'Static', 'No animation'],
            ] as const
          ).map(([id, label, note]) => (
            <button
              key={id} type="button"
              className={`fleet lo-choice ${prefs.motion === id ? 'on' : ''}`}
              aria-pressed={prefs.motion === id}
              disabled={!plate}
              onClick={() => onChange({ ...prefs, motion: id as MotionMode })}
            >
              <strong>{label}</strong><small>{note}</small>
            </button>
          ))}
          <button
            type="button"
            className={`fleet lo-choice ${prefs.paused ? 'on' : ''}`}
            aria-pressed={prefs.paused}
            disabled={!plate}
            onClick={() => onChange({ ...prefs, paused: !prefs.paused })}
          >
            <strong>{prefs.paused ? 'Paused' : 'Pause background'}</strong>
            <small>Decorative only — game timers keep running</small>
          </button>
          <small>Your system's reduced-motion or forced-colors setting forces Static automatically.</small>
        </div>

        <div className="chooser">
          <span className="hint">Scenic waiting gaps</span>
          <button
            type="button"
            className={`fleet lo-choice ${prefs.scenic ? 'on' : ''}`}
            aria-pressed={prefs.scenic}
            disabled={!plate}
            onClick={() => onChange({ ...prefs, scenic: !prefs.scenic })}
          >
            <strong>{prefs.scenic ? 'On' : 'Off'}</strong>
            <small>Grow the HUD gap while the rally waits on other captains</small>
          </button>
          <small>Off by default pending owner approval (reveal-contract recommendedDefault).</small>
        </div>

        <div className="reactrow">
          <button type="button" className="primary lo-btn" data-tone="primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </dialog>
  );
}