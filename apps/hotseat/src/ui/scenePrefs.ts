/**
 * Master036 Stage 8 table preferences — the scene adapter renders ONLY from this
 * persisted state (motion-contract: "expose pause/mode in existing accessible
 * settings"; INTEGRATION.md step 6: "Only real settings and state").
 *
 * Defaults follow the runtime contracts, not the review fixture:
 *  - backdrop 'plate' (Scene 20) — the Stage 8 wiring the owner ordered (D-049/D-051);
 *    the legacy D-038 WebGL engine stays one click away and the two NEVER stack
 *    (scene-contract: "GAME owns feature selection").
 *  - motion 'economy' — the Motion 21 controller's own default mode.
 *  - paused false — the pause is decorative only (game timers keep running, A03).
 *  - scenic false — Reveal 22's recommendedDefault, OFF pending owner approval.
 * Storage mirrors audio.ts: best-effort localStorage, corrupt/absent → defaults.
 */
export type SceneBackdropChoice = 'plate' | 'legacy';
export type MotionMode = 'cinematic' | 'economy' | 'static';
export interface ScenePrefs {
  backdrop: SceneBackdropChoice;
  motion: MotionMode;
  paused: boolean;
  scenic: boolean;
}

export const DEFAULT_SCENE_PREFS: ScenePrefs = {
  backdrop: 'plate',
  motion: 'economy',
  paused: false,
  scenic: false,
};

const KEY = 'lastorbit-scene';

/** Fail-closed read: anything unexpected (absent, corrupt, partial) yields defaults. */
export function loadScenePrefs(): ScenePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SCENE_PREFS;
    const parsed = JSON.parse(raw) as Partial<ScenePrefs>;
    return {
      backdrop: parsed.backdrop === 'legacy' ? 'legacy' : 'plate',
      motion: parsed.motion === 'cinematic' || parsed.motion === 'static' ? parsed.motion : 'economy',
      paused: parsed.paused === true,
      scenic: parsed.scenic === true,
    };
  } catch {
    return DEFAULT_SCENE_PREFS;
  }
}

export function saveScenePrefs(prefs: ScenePrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* best effort — private modes may refuse storage (audio.ts convention) */
  }
}