/**
 * Help 28 runtime — verbatim algorithm port of Master036 `production/help.js`
 * (package SHA-256 dbcce193…3b0bf7, member sha256 8d8909ae3dcee846…; QA-V-069
 * contract `docs/parents/028/help-contract.json`). Presentation only: the host
 * supplies authorized, already-sanitized descriptors.
 *
 * Differences from the master file (behavior byte-identical): ESM export
 * instead of the `window.LOHelp` global, TypeScript annotations, and a typed
 * PopoverTip alias for the Popover API feature-detect. Hover/focus show, click
 * pin/toggle, Escape and outside close; one active scope; viewport-aware
 * placement with fixed fallback; privacy `setBlocked` purge; MutationObserver
 * auto-detach of unmounted triggers.
 */

export interface HelpDescriptor {
  title: string;
  body: string;
}

export interface LOHelpHandle {
  register(trigger: HTMLButtonElement, descriptor: HelpDescriptor): boolean;
  detach(trigger: HTMLButtonElement): void;
  close(): void;
  setBlocked(value: boolean): void;
  destroy(): void;
}

/** Popover API surface, feature-detected exactly like the master (`typeof tip.showPopover === 'function'`). */
type PopoverTip = HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void };

interface HelpEntry {
  trigger: HTMLButtonElement;
  tip: PopoverTip;
  native: boolean;
  original: Record<string, string | null>;
  abort: AbortController;
  pinned: boolean;
}

type HelpEventTarget = Document | Window | VisualViewport | HTMLElement;

let serial = 0;

export function mountHelp(root: HTMLElement, options: { portal?: HTMLElement } = {}): LOHelpHandle {
  const portal = options.portal ?? root;
  if (!(root instanceof HTMLElement) || !(portal instanceof HTMLElement)) throw new TypeError('Help root/portal required');
  const entries = new Map<HTMLButtonElement, HelpEntry>();
  let active: HelpEntry | null = null;
  let blocked = false;
  let disposed = false;
  let closeTimer = 0;
  let lastPointer: { x: number; y: number } | null = null;
  const global = new AbortController();
  const on = (el: HelpEventTarget, type: string, fn: (ev: Event) => void, opts: AddEventListenerOptions = {}) =>
    el.addEventListener(type, fn as EventListener, { ...opts, signal: global.signal });
  const stop = () => { clearTimeout(closeTimer); closeTimer = 0; };
  const hide = () => {
    stop();
    if (!active) return;
    const e = active;
    active = null;
    e.pinned = false;
    e.trigger.setAttribute('aria-pressed', 'false');
    if (e.native && e.tip.matches(':popover-open')) e.tip.hidePopover!();
    e.tip.hidden = true;
  };
  function place() {
    if (!active) return;
    const { trigger, tip } = active;
    if (!trigger.isConnected || !root.contains(trigger) || trigger.closest('[inert],[hidden]') || !trigger.getClientRects().length) { hide(); return; }
    const r = trigger.getBoundingClientRect();
    const v = window.visualViewport;
    const left = v?.offsetLeft || 0;
    const top = v?.offsetTop || 0;
    const w = v?.width || window.innerWidth;
    const h = v?.height || window.innerHeight;
    const pad = 12;
    const gap = 8;
    if (r.bottom < top || r.top > top + h || r.right < left || r.left > left + w) { hide(); return; }
    tip.style.width = Math.max(1, Math.min(380, w - 2 * pad)) + 'px';
    tip.style.maxHeight = Math.max(1, h - 2 * pad) + 'px';
    const below = top + h - pad - r.bottom - gap;
    const above = r.top - top - pad - gap;
    const height = tip.getBoundingClientRect().height;
    let y: number;
    if (height <= below) y = r.bottom + gap;
    else if (height <= above) y = r.top - gap - height;
    else {
      const room = Math.max(below, above);
      if (room >= 120) {
        tip.style.maxHeight = room + 'px';
        y = below >= above ? r.bottom + gap : r.top - gap - tip.getBoundingClientRect().height;
      } else y = top + pad;
    }
    const tw = tip.getBoundingClientRect().width;
    const th = tip.getBoundingClientRect().height;
    tip.style.left = Math.max(left + pad, Math.min(r.left, left + w - pad - tw)) + 'px';
    tip.style.top = Math.max(top + pad, Math.min(y, top + h - pad - th)) + 'px';
  }
  function show(e: HelpEntry, pinned = false) {
    if (blocked || disposed || !entries.has(e.trigger) || e.trigger.disabled || e.trigger.closest('[inert],[hidden]') || !e.trigger.isConnected) return;
    if (active !== e) {
      hide();
      active = e;
      e.tip.hidden = false;
      if (e.native) {
        try { e.tip.showPopover!(); }
        catch { e.native = false; e.tip.removeAttribute('popover'); }
      }
    }
    e.pinned = pinned || e.pinned;
    e.trigger.setAttribute('aria-pressed', String(e.pinned));
    stop();
    place();
  }
  function leave(e: HelpEntry) {
    stop();
    if (!e.pinned) closeTimer = window.setTimeout(() => {
      if (active === e && !e.pinned && !e.trigger.matches(':hover,:focus') && !e.tip.matches(':hover')) hide();
    }, 180);
  }
  function detach(trigger: HTMLButtonElement) {
    const e = entries.get(trigger);
    if (!e) return;
    if (active === e) hide();
    e.abort.abort();
    e.tip.remove();
    for (const [k, v] of Object.entries(e.original)) {
      if (v === null) trigger.removeAttribute(k);
      else trigger.setAttribute(k, v);
    }
    entries.delete(trigger);
  }
  function register(trigger: HTMLButtonElement, descriptor: HelpDescriptor | null): boolean {
    if (disposed || blocked) return false;
    detach(trigger);
    if (
      !(trigger instanceof HTMLButtonElement) || !root.contains(trigger) || trigger.type !== 'button' || trigger.disabled ||
      !descriptor || typeof descriptor.title !== 'string' || typeof descriptor.body !== 'string' ||
      !descriptor.title.trim() || !descriptor.body.trim() ||
      descriptor.title.length > 140 || descriptor.body.length > 650
    ) return false;
    const tip = document.createElement('div') as PopoverTip;
    const heading = document.createElement('strong');
    const body = document.createElement('p');
    tip.className = 'lo-help-tip';
    tip.id = 'lo-help-' + (++serial);
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    heading.textContent = descriptor.title;
    body.textContent = descriptor.body;
    tip.append(heading, body);
    const native = typeof tip.showPopover === 'function';
    if (native) tip.setAttribute('popover', 'manual');
    portal.append(tip);
    const original: Record<string, string | null> = Object.fromEntries(
      ['aria-describedby', 'aria-pressed'].map((k) => [k, trigger.getAttribute(k)]),
    );
    trigger.removeAttribute('title');
    trigger.setAttribute('aria-describedby', [original['aria-describedby'], tip.id].filter(Boolean).join(' '));
    trigger.setAttribute('aria-pressed', 'false');
    const abort = new AbortController();
    const e: HelpEntry = { trigger, tip, native, original, abort, pinned: false };
    entries.set(trigger, e);
    const listen = (el: HTMLElement, t: string, fn: (ev: Event) => void) => el.addEventListener(t, fn as EventListener, { signal: abort.signal });
    listen(trigger, 'pointerenter', (ev) => {
      const p = ev as PointerEvent;
      const moved = !lastPointer || lastPointer.x !== p.clientX || lastPointer.y !== p.clientY;
      if (p.pointerType !== 'touch' && (!active || active === e || (!active.pinned && moved))) show(e);
    });
    listen(trigger, 'pointerleave', () => leave(e));
    listen(trigger, 'focus', () => show(e));
    listen(trigger, 'blur', () => leave(e));
    listen(trigger, 'click', () => { if (active === e && e.pinned) hide(); else show(e, true); });
    listen(tip, 'pointerenter', () => stop());
    listen(tip, 'pointerleave', () => leave(e));
    return true;
  }
  on(document, 'pointermove', (ev) => {
    const p = ev as PointerEvent;
    lastPointer = { x: p.clientX, y: p.clientY };
  }, { capture: true, passive: true });
  on(document, 'pointerdown', (ev) => {
    if (active && !active.trigger.contains(ev.target as Node) && !active.tip.contains(ev.target as Node)) hide();
  }, { capture: true });
  on(document, 'focusin', (ev) => {
    if (active && !active.trigger.contains(ev.target as Node) && !active.tip.contains(ev.target as Node)) hide();
  }, { capture: true });
  on(document, 'keydown', (ev) => {
    if ((ev as KeyboardEvent).key === 'Escape' && active) { hide(); ev.preventDefault(); ev.stopPropagation(); }
  }, { capture: true });
  on(window, 'resize', () => place());
  on(window, 'scroll', () => place(), { capture: true, passive: true });
  if (window.visualViewport) {
    on(window.visualViewport, 'resize', () => place());
    on(window.visualViewport, 'scroll', () => place());
  }
  on(document, 'visibilitychange', () => { if (document.hidden) hide(); });
  const observer = new MutationObserver(() => {
    for (const t of entries.keys()) if (!root.contains(t) || !t.isConnected) detach(t);
    if (active) place();
  });
  observer.observe(root, { childList: true, subtree: true });
  return {
    register,
    detach,
    close: hide,
    setBlocked(value: boolean) {
      blocked = value !== false;
      if (blocked) {
        hide();
        for (const t of [...entries.keys()]) detach(t);
      }
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      hide();
      observer.disconnect();
      global.abort();
      for (const t of [...entries.keys()]) detach(t);
    },
  };
}
