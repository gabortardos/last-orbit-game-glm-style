import { useEffect, useRef, type ReactNode } from 'react';
import { SCENE_ART } from './visualAssets';
import type { MotionMode } from './scenePrefs';

/**
 * Master036 Stage 8 — Scene 20 host + Motion 21 controller + Reveal 22 predicate
 * (QA-V-061). Ported adapters over the approved CSS families (scene.css / motion.css /
 * reveal.css via v1-master.css — bytes untouched); the runtimes are ports, not script
 * loads, per the game-side convention. Source pins (import-log #7):
 *   - production/motion.js  sha256 f325567bd6068771db212f05b6abd3db6519d9bf1da0a7217d03403f45b9ce1f
 *   - production/reveal.js  sha256 4301542e044767b3e95ff06dc74204c88d2c260502fd19f0d3b9374f823f55b8
 *
 * Layer contract (INTEGRATION.md step 6): `.lo-scene-host` wraps the ENTIRE table
 * (it must contain the `.lo-hud` for the scene/reveal gap selectors) and carries the
 * authorized privacy/scenic facts; `.lo-scene` is the fixed aria-hidden art + drift
 * layers + scrim. The HOST owns all authorization — this component renders only what
 * it is told (never game state, never log reads). It must never be mounted together
 * with the legacy WebGL SolarScene — GameView selects exactly one backdrop.
 */

/** Reveal 22's ten facts (reveal-contract.json): `enabled` plus these nine. */
export const REVEAL_FACTS = [
  'seated', 'connected', 'otherCaptainCommand', 'noPendingAction', 'noRequiredDecision',
  'noOverlay', 'noPrivateHandoff', 'noLocalAction', 'noOwnDeadline',
] as const;

export type RevealFacts = { enabled: boolean } & Record<(typeof REVEAL_FACTS)[number], boolean>;

/**
 * Reveal 22 permission predicate, ported fail-closed: EVERY fact must be literally
 * true — absent, unknown or false denies. Facts arrive from authoritative game
 * state; no timers, no log scraping (reveal-contract: "inputs are plain facts").
 */
export function revealEligible(state: Partial<RevealFacts> | null | undefined): boolean {
  if (!state || state.enabled !== true) return false;
  return REVEAL_FACTS.every((f) => state[f] === true);
}

export default function SceneBackdrop({ privacy, scenic, mode, paused, children }: {
  privacy: boolean; // pass-and-play handoff wall is up → opaque wall + suspended drift
  scenic: boolean; // Reveal 22 ten-facts-true → the HUD waiting gap grows (reveal.css)
  mode: MotionMode; // Cinematic | Economy | Static (the OS can force Static below)
  paused: boolean; // decorative pause (game timers keep running); also suspended while hidden
  children: ReactNode;
}) {
  const sceneRef = useRef<HTMLDivElement>(null);

  // Motion 21 sync() port: capability gate + suspension. Reduced-motion or
  // forced-colors forces static; document.hidden or privacy suspends the drift.
  // Dataset-driven — scene.css keys every animation off [data-motion]/[data-paused].
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || typeof window === 'undefined' || !window.matchMedia) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const forced = window.matchMedia('(forced-colors: active)');
    const sync = () => {
      scene.dataset.motion = reduced.matches || forced.matches ? 'static' : mode;
      scene.dataset.paused = String(paused || document.hidden || privacy);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    forced.addEventListener('change', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
      forced.removeEventListener('change', sync);
      scene.dataset.motion = 'static'; // master destroy(): leave static + paused behind
      scene.dataset.paused = 'true';
    };
  }, [mode, paused, privacy]);

  return (
    <div className="lo-scene-host" data-privacy={privacy || undefined} data-scenic={scenic ? 'waiting' : 'normal'}>
      <div className="lo-scene" ref={sceneRef} aria-hidden="true" data-motion={mode} data-paused={paused || privacy ? 'true' : 'false'}>
        {/* Scene 20 art pins: native WebP 1672×941; compact WebP 960×540 selected at
            ≤760px & ≤1.5dppx; the PNG master stays the review/archive copy (production
            contract — never a runtime source). */}
        <picture>
          <source media="(max-width: 760px) and (max-resolution: 1.5dppx)" srcSet={SCENE_ART.compact} width={960} height={540} />
          <img className="lo-scene-art" src={SCENE_ART.native} alt="" width={1672} height={941} decoding="async" />
        </picture>
        {/* Motion 21 drift layers — decorative, pointer-events: none via scene.css. */}
        <div className="lo-motion-far" />
        <div className="lo-motion-near" />
        <div className="lo-motion-glow" />
        {/* Approved static scrim (scene.css): the contrast floor for the glass table. */}
        <div className="lo-scene-scrim" />
      </div>
      {children}
    </div>
  );
}