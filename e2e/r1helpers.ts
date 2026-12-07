import { expect, test, type Page } from '@playwright/test';

/**
 * Shared drivers for the R1 shell batteries (r1shell.spec.ts, r1-completion.spec.ts).
 * Real engine, production preview build — no mock controllers.
 */

/** Load the menu with the first-visit briefing gate dismissed (menu.spec ritual). */
export async function loadMenu(page: Page, viewport?: { width: number; height: number }) {
  await page.addInitScript(() => {
    try { localStorage.setItem('lastorbit-briefed', '1'); } catch { /* private mode */ }
  });
  await page.setViewportSize(viewport ?? { width: 1280, height: 800 });
  await page.goto('/', { waitUntil: 'domcontentloaded' }); // production preview per playwright.config webServer
  await page.waitForSelector('.v1.hero');
}

export async function startSolo(page: Page, viewport?: { width: number; height: number }, seed?: number) {
  await loadMenu(page, viewport);
  await page.getByRole('button', { name: /Solo vs AI/ }).click();
  await page.waitForSelector('.v1.setup');
  if (seed !== undefined) {
    // Galaxy seed ("Same number, same luck, every time"): the deal — shuffle and
    // start pick — is engine-seeded, so a chosen seed reproduces the opening
    // hands. Bot decisions are NOT seeded (App.tsx botRng = Math.random).
    await page.locator('.seedrow input').fill(String(seed));
  }
  await page.getByRole('button', { name: /Begin the Rally/ }).click(); // classic fleets default
  await page.waitForSelector('.table.r1');
}

export async function startPassAndPlay(page: Page, seats: number, viewport?: { width: number; height: number }) {
  await loadMenu(page, viewport);
  await page.getByRole('button', { name: /Pass-and-play/ }).click();
  await page.waitForSelector('.v1.setup');
  await page.locator('select').first().selectOption(String(seats));
  for (const cb of await page.locator('input[type="checkbox"]').all()) {
    if (await cb.isChecked()) await cb.uncheck(); // classic deck — storms stay the only modal choice
  }
  await page.getByRole('button', { name: /Begin the Rally/ }).click();
  await page.waitForSelector('.table.r1');
}

/** Both turn-overlay buttons may stack; dismiss whichever is on top until clear. */
export async function clearTurnOverlays(page: Page) {
  for (let i = 0; i < 6; i++) {
    const reveal = page.getByRole('button', { name: 'Got it · hide' }).first();
    const gate = page.getByRole('button', { name: 'Ready · show my screen' });
    const revealUp = await reveal.isVisible().catch(() => false);
    const gateUp = await gate.isVisible().catch(() => false);
    if (!revealUp && !gateUp) return;
    if (revealUp) await reveal.click({ timeout: 2500 }).catch(() => {});
    if (gateUp) await gate.click({ timeout: 2500 }).catch(() => {});
  }
}

/**
 * Any blocking decision modal. Families (Modals in Overlays.tsx):
 *  - give/storm: .lo-overlays + .ov-card ("Select one …" button) + .ov-confirm
 *  - snag:       .lo-discard + .dc-step "One more …" steppers + .dc-confirm
 *  - reinsert:   .lo-rupture — the default slider position is the deepest legal
 *                one, so confirming without touching it is always legal.
 * Selection is provisional; the confirm click is the only game action.
 */
export async function resolveChoiceIfAny(page: Page, opts: { skipSnag?: boolean } = {}) {
  const ov = page.locator('.lo-overlays:has(.ov-confirm)').first();
  if (await ov.isVisible().catch(() => false)) {
    for (let i = 0; i < 12; i++) {
      const confirm = ov.locator('.ov-confirm');
      if (await confirm.isEnabled().catch(() => false)) break;
      const card = ov.locator('.ov-card:not([data-selected="true"])').first();
      if (!(await card.isVisible().catch(() => false))) break;
      const sel = card.locator('button[aria-label^="Select one"]').first();
      await (await sel.isVisible().catch(() => false) ? sel : card).click({ timeout: 1200 }).catch(() => {});
    }
    await ov.locator('.ov-confirm').click({ timeout: 2000 }).catch(() => {});
    return;
  }
  if (opts.skipSnag) return; // R1-A05b: the snag decision is the specimen — never auto-resolve it
  const snag = page.locator('.lo-discard[data-kind="snag_discard"]');
  if (await snag.isVisible().catch(() => false)) {
    // the required discard count scales with the hand — a late-game 10+ card
    // hand can need far more than a handful of "One more" clicks (W09 stalls:
    // a snag left open at turn 27 with the confirm still disabled froze the
    // dock until the test bound; 24 covers every legal hand size)
    for (let i = 0; i < 24; i++) {
      const confirm = snag.locator('.dc-confirm');
      if (await confirm.isEnabled().catch(() => false)) break;
      const plus = snag.locator('button[aria-label^="One more"]:not([disabled])').first();
      if (!(await plus.isVisible().catch(() => false))) break;
      await plus.click({ timeout: 1200 }).catch(() => {});
    }
    await snag.locator('.dc-confirm').click({ timeout: 2000 }).catch(() => {});
  }
}

/** Contained rupture: reinsert at the default (deepest legal) position. */
export async function resolveRuptureIfAny(page: Page) {
  const btn = page.getByRole('button', { name: /Reinsert & end turn/ });
  if (await btn.isVisible().catch(() => false)) {
    await btn.click({ timeout: 2000 }).catch(() => {});
  }
}

/** Live reaction window: stand the local captain down so the race resumes.
 *  PASS is the default; when PASS is absent the window is a D-022 bounce-back
 *  (a deflected-back initiator may ONLY deflect — PASS/OVERRIDE are illegal
 *  for it): open the redirect picker and send it to the first engine-filtered
 *  legal target. Solo mode has no timers — an unanswerable window would stall
 *  the dock forever (W09 battery evidence). */
export async function passReactionIfAny(page: Page) {
  const pass = page.locator('.lo-reaction [data-action="PASS"]').first();
  if (await pass.isVisible().catch(() => false)) {
    await pass.click({ timeout: 2500 }).catch(() => {});
    return;
  }
  const deflect = page.locator('.lo-reaction [data-action="DEFLECT"]').first();
  if (await deflect.isVisible().catch(() => false)) {
    await deflect.click({ timeout: 2500 }).catch(() => {});
    const target = page.locator('.rx-picker .rx-actions button.lo-btn:not([data-tone="quiet"])').first();
    if (await target.isVisible().catch(() => false)) {
      await target.click({ timeout: 2500 }).catch(() => {});
    }
  }
}

/** First active captain is seed-picked (engine.ts startPick) — wait out the
 *  opening bots. The opening can also deal the human a blocking choice (an
 *  early 🧲 Tractor Snag discard pops before our first command phase), so
 *  absorb blockers while waiting; a passive enabled-wait would stall forever. */
export async function waitForMyTurn(page: Page) {
  for (let i = 0; i < 60; i++) {
    await resolveChoiceIfAny(page);
    await resolveRuptureIfAny(page);
    await passReactionIfAny(page);
    await clearTurnOverlays(page);
    const ours = await page.locator('[data-dock="end"]:not([disabled])').isVisible().catch(() => false);
    if (ours) {
      await expect(page.locator('[data-dock="end"]')).toBeEnabled({ timeout: 5_000 });
      return;
    }
    await page.waitForTimeout(400);
  }
  throw new Error('dock never became ours — opening blockers never resolved');
}

/**
 * End the human captain's turn and absorb every race along the way (see
 * r1shell.spec.ts header: gates, choices, reactions, hit-test races).
 */
export async function endTurn(page: Page) {
  for (let i = 0; i < 15; i++) {
    await resolveChoiceIfAny(page);
    await resolveRuptureIfAny(page);
    await passReactionIfAny(page);
    await clearTurnOverlays(page);
    try {
      await page.locator('[data-dock="end"]:not([disabled])').click({ timeout: 2500 });
      return;
    } catch { /* turn not ours yet, or an overlay raced the hit-test */ }
  }
  throw new Error('dock End action never became clickable');
}

/**
 * Wait for the table's derived header phase (`data-phase`), absorbing blockers on
 * the way. The phase legitimately flips away while a mandatory decision interrupts
 * it: full parallel runs 1–2 caught a ☄️ Micrometeoroid Storm choice stacked over
 * the waiting view (random deal) — `data-phase` left "waiting" and the passive
 * wait timed out in r1-completion A02 and r1shell A07. Blockers get legal answers;
 * the asserted phase itself is never faked — it must still be reached.
 */
export async function waitForPhase(page: Page, phase: 'waiting' | 'command' | 'reaction' | 'choice', timeoutMs = 15_000) {
  const t0 = Date.now();
  const sel = `.table.r1[data-phase="${phase}"]`;
  while (Date.now() - t0 < timeoutMs) {
    if (await page.locator(sel).isVisible().catch(() => false)) return;
    await resolveChoiceIfAny(page);
    await resolveRuptureIfAny(page);
    await passReactionIfAny(page);
    await clearTurnOverlays(page);
    await page.waitForTimeout(200);
  }
  await expect(page.locator(sel), `table reached the "${phase}" phase`).toBeVisible({ timeout: 1_000 });
}

export async function readShell(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const d = document.documentElement;
    const table = document.querySelector('.table.r1');
    const log = document.querySelector('.logpanel .lo-log-scroll') as HTMLElement | null;
    const meta = document.querySelector('.logpanel .lo-meta')?.textContent ?? '';
    return {
      phase: table?.getAttribute('data-phase') ?? null,
      tab: table?.getAttribute('data-tab') ?? null,
      docH: Math.max(d.scrollHeight, d.offsetHeight),
      docW: Math.max(d.scrollWidth, d.offsetWidth),
      vw: window.innerWidth,
      vh: window.innerHeight,
      header: box(document.querySelector('.lo-nav-shell')),
      dock: box(document.querySelector('.lo-dock')),
      end: box(document.querySelector('[data-dock="end"]')),
      endDisabled: (document.querySelector('[data-dock="end"]') as HTMLButtonElement | null)?.disabled ?? true,
      log: box(log),
      logTop: log?.scrollTop ?? 0,
      logSH: log?.scrollHeight ?? 0,
      logCH: log?.clientHeight ?? 0,
      events: Number(meta.match(/\d+/)?.[0] ?? 0),
      tile: box(document.querySelector('.lo-hand .hand-tile')),
      face: box(document.querySelector('.lo-hand .hand-face')),
    };
  });
}

/** Bounding box of the first element matching `sel` (null when absent). */
export async function boxOf(page: Page, sel: string) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, sel);
}

/** Log-stress fixture (R1-A03): ?logstress&n=<entries> — real LogFeed in the
 *  real shell chrome, built only under VITE_TEST_FIXTURES=1. */
export async function loadLogFixture(page: Page, n: number) {
  await page.goto(`/?logstress&n=${n}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="fixture-count"]');
}

export async function readFixtureChrome(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const log = document.querySelector('.logpanel .lo-log-scroll') as HTMLElement | null;
    const panel = document.querySelector('.logpanel') as HTMLElement | null;
    const bg = panel ? getComputedStyle(panel).backgroundColor : 'rgba(0, 0, 0, 0)';
    const alpha = bg.startsWith('rgba') ? Number(bg.split(',')[3]?.replace(')', '') ?? 0) : 1;
    return {
      count: document.querySelectorAll('.lo-log-line').length,
      header: box(document.querySelector('[data-testid="header"]')),
      dock: box(document.querySelector('[data-testid="dock"]')),
      log: box(log),
      logTop: log?.scrollTop ?? 0,
      logSH: log?.scrollHeight ?? 0,
      logCH: log?.clientHeight ?? 0,
      panelBgAlpha: alpha,
    };
  });
}
