/**
 * Help 28 React adapter (Master036 Stage 4, INTEGRATION.md step 2 / QA-V-069
 * contract): one mounted runtime scope per app — the verbatim
 * `visual/helpRuntime.ts` algorithm over the verbatim `visual/help.css`
 * family — plus the dedicated `.lo-help-trigger` info button. The contract
 * forbids tips inside action elements: triggers are standalone buttons next
 * to the thing they explain, never nested into action controls.
 *
 * `HelpProvider blocked` is the privacy gate (help-contract.json): while true,
 * every registration is purged and fresh ones rejected — wired to the
 * pass-and-play handoff gate so private-UI moments carry no help surfaces.
 */
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { mountHelp, type LOHelpHandle } from './visual/helpRuntime';
import { HELP_LIMITS, type HelpDescriptor } from './helpTexts';

interface HelpScope {
  register(trigger: HTMLButtonElement, descriptor: HelpDescriptor): boolean;
  detach(trigger: HTMLButtonElement): void;
  close(): void;
}

const HelpCtx = createContext<HelpScope | null>(null);

export function HelpProvider({ blocked = false, children }: { blocked?: boolean; children: ReactNode }) {
  const holder = useRef<{ api: LOHelpHandle | null }>({ api: null });
  // Bumped whenever the scope (re)mounts or the privacy gate flips, so mounted
  // HelpTips re-run their registration effects (register() rejects while blocked).
  const [gen, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const scope = mountHelp(document.body, { portal: document.body });
    holder.current.api = scope;
    bump();
    return () => {
      scope.destroy();
      holder.current.api = null;
    };
  }, []);
  useEffect(() => {
    holder.current.api?.setBlocked(blocked);
    bump();
  }, [blocked]);
  const scope = useMemo<HelpScope | null>(() => {
    void gen; // re-create the context value after (re)mount / blocked flips
    const api = holder.current.api;
    if (!api) return null;
    return {
      register: (trigger, descriptor) => api.register(trigger, descriptor),
      detach: (trigger) => api.detach(trigger),
      close: () => api.close(),
    };
  }, [gen]);
  return <HelpCtx.Provider value={scope}>{children}</HelpCtx.Provider>;
}

/**
 * The dedicated info button (Help 28 `register(typeButton,{title,body})`).
 * `label` is the accessible name; heading/body are authorized plain text —
 * invalid descriptors are rejected by the runtime (dev-warn here so copy
 * regressions surface immediately).
 */
export default function HelpTip({ title, body, label, className }: {
  title: string;
  body: string;
  label: string;
  className?: string;
}) {
  const scope = useContext(HelpCtx);
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const btn = ref.current;
    if (!btn || !scope) return;
    if (process.env.NODE_ENV !== 'production' &&
      (!title.trim() || !body.trim() || title.length > HELP_LIMITS.title || body.length > HELP_LIMITS.body)) {
      console.warn(`[HelpTip] descriptor exceeds the Help 28 contract (title ≤ ${HELP_LIMITS.title}, body ≤ ${HELP_LIMITS.body}): "${label}"`);
    }
    const ok = scope.register(btn, { title, body });
    return () => { if (ok) scope.detach(btn); };
  }, [scope, title, body, label]);
  return (
    <button
      ref={ref}
      type="button"
      className={className ? `lo-help-trigger ${className}` : 'lo-help-trigger'}
      aria-label={label}
    >
      ?
    </button>
  );
}
