import { expect, test } from '@playwright/test';
import {
  boxOf, clearTurnOverlays, endTurn, loadLogFixture, passReactionIfAny,
  readFixtureChrome, readShell, resolveChoiceIfAny, resolveRuptureIfAny,
  startPassAndPlay, startSolo, waitForMyTurn, waitForPhase,
} from './r1helpers';

/**
 * R1 completion battery — the QA-V-080…084 corrective requirements that the
 * original shell spec did not pin. Runs on the PRODUCTION preview build
 * (playwright.config.ts webServer, VITE_TEST_FIXTURES=1 — the log-stress
 * fixture chunk is dead code in normal builds) against the REAL engine.
 *
 *   A01  coherent single source of truth: legacy surfaces gone, Sun Fury tip
 *        once (HUD), timer honesty, HUD width stable across discard names
 *   A02  phase-aware scenic budget: compact scene-space during command,
 *        bounded while waiting, workspace dominant, hand never cropped
 *   A03  single-container log stress at exact 8/60/150/800 entries: identical
 *        chrome (±1px), opaque dark panel, wheel/keyboard reading, reader
 *        switch re-pin
 *   A04  hand⇄inspection replacement view: artwork complete, Back restores
 *        focus and rail position, hand evidence shots
 *   A05  waiting: compact truthful panel, no ghost slots; live reaction:
 *        dock gone, controls hit-testable, Flight-log jump, evidence BEFORE
 *        resolution; reference reachable mid-reaction (D-023)
 *   A05b live 🧲 snag: contained modal, legal selection path, confirm resolves
 *   A05c draw reveal (evidence before dismissal) + results ceremony reachability
 *   A07  console hygiene across a real match drive
 *
 * Screenshots: e2e/.evidence/r1-*.png (gitignored private evidence).
 */

const REACTION_BUDGET_MS = 240_000;
const SNAG_BUDGET_MS = 260_000;
const MATCH_END_BUDGET_MS = 280_000;

test.describe('R1-A01 — coherent single source of truth', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('legacy surfaces are gone; Sun Fury tip lives once in the HUD; timer honesty', async ({ page }) => {
    await startSolo(page);
    await waitForMyTurn(page); // sample OUR command phase on the live table
    expect(await page.locator('.systems').count(), 'exactly ONE systems strip — the HUD (rail panel removed)').toBe(1);
    expect(await page.locator('.cornerctl').count(), 'cornerctl removed (D-052 pin)').toBe(0);
    expect(await page.locator('.statgrid').count()).toBe(0);
    expect(await page.locator('.furybox').count(), 'old fury box gone — public metric + tip instead').toBe(0);
    expect(await page.locator('[aria-label="About Sun Fury"]').count(), 'Sun Fury depth rule survives exactly once (Help 28)').toBe(1);
    expect(await page.locator('.timercell').count(), 'no engine timer in hotseat → no timer metric rendered').toBe(0);
    expect(await page.locator('.top-discard').count(), 'public top-discard chip present').toBe(1);
    await page.screenshot({ path: 'e2e/.evidence/r1-a01-hud.png' });
  });

  test('HUD keeps its width while the top-discard name changes (no geometry pump)', async ({ page }) => {
    test.setTimeout(120_000); // full startSolo + turn cycling needs more than the 45s default under load
    await startSolo(page);
    await waitForMyTurn(page);
    const hud = () => page.evaluate(() => {
      const s = document.querySelector('.systems');
      const t = document.querySelector('.top-discard');
      const cs = t ? getComputedStyle(t) : null;
      return {
        w: s ? s.getBoundingClientRect().width : -1,
        nowrap: cs?.whiteSpace === 'nowrap',
        ellipsis: cs?.textOverflow === 'ellipsis',
        clip: cs?.overflowX === 'hidden' || cs?.overflow === 'hidden',
        name: t?.textContent ?? '',
      };
    });
    const first = await hud();
    expect(first.nowrap && first.ellipsis && first.clip, 'chip clips with ellipsis, never wraps').toBe(true);
    const seen = new Set([first.name]);
    for (let i = 0; i < 3; i++) {
      await endTurn(page);
      await waitForMyTurn(page);
      const s = await hud();
      seen.add(s.name);
      expect(Math.abs(s.w - first.w), `HUD width stable after turn ${i + 1} (${first.name} → ${s.name})`).toBeLessThanOrEqual(2);
    }
    expect(seen.size, 'the discard name actually changed across the turns').toBeGreaterThanOrEqual(2);
  });
});

test.describe('R1-A02 — phase-aware scenic budget, workspace dominance', () => {
  test('scene-space compact during command, bounded while waiting; workspace dominant at contract heights', async ({ page }) => {
    test.setTimeout(120_000);
    await startSolo(page);
    await waitForMyTurn(page);
    const sceneH = () => page.evaluate(() => document.querySelector('.scene-space')?.getBoundingClientRect().height ?? -1);
    expect(await sceneH(), 'command phase: scenic slot stays compact (≤26px)').toBeLessThanOrEqual(26);
    for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(150);
      const g = await readShell(page);
      const layout = await boxOf(page, '.layout');
      const hud = await boxOf(page, '.lo-hud');
      expect(layout, 'workspace rendered').not.toBeNull();
      expect(g.docH, `${vp.width}x${vp.height}: shell stays viewport-locked (no page scroll)`).toBeLessThanOrEqual(vp.height + 2);
      expect(await sceneH(), `${vp.width}x${vp.height}: scenic slot compact`).toBeLessThanOrEqual(26);
      // contract R1-A02: the workspace receives the DOMINANT share at ordinary
      // desktop sizes — strictly the tallest shell region, with a starvation
      // floor at 40% of the viewport (measured shares recorded in the ledger;
      // the height-aware hand budget keeps the row inside the locked shell).
      expect(layout!.height, `${vp.width}x${vp.height}: workspace is the tallest region (vs HUD)`).toBeGreaterThan(hud!.height);
      expect(layout!.height, `${vp.width}x${vp.height}: workspace taller than the header`).toBeGreaterThan(g.header!.height);
      expect(layout!.height, `${vp.width}x${vp.height}: workspace taller than the dock`).toBeGreaterThan(g.dock!.height);
      expect(layout!.height, `${vp.width}x${vp.height}: dominant share (≥40% of viewport)`).toBeGreaterThanOrEqual(vp.height * 0.4);
      // every hand tile fully visible inside the workspace panel — no cropped tops/bottoms (owner screenshot defect)
      const panel = await boxOf(page, '.main .panel');
      expect(panel, 'hand panel rendered').not.toBeNull();
      const tiles = await page.locator('[data-pane="hand"] .hand-tile').all();
      expect(tiles.length, 'hand tiles rendered (3 is a legal hand size — the opening choice may absorb a card)').toBeGreaterThanOrEqual(1);
      for (const t of tiles) {
        const b = await t.boundingBox();
        expect(b, 'tile has a box').not.toBeNull();
        expect(b!.y, `${vp.width}x${vp.height}: tile top inside the panel`).toBeGreaterThanOrEqual(panel!.top - 1);
        expect(b!.y + b!.height, `${vp.width}x${vp.height}: tile bottom inside the panel (not cropped by the dock)`).toBeLessThanOrEqual(panel!.bottom + 1);
      }
    }
    // third matrix entry 880×620 — short-height budget: the HUD compacts, the
    // workspace stays the tallest region, the shell stays locked, and the hand
    // content (tiles + guidance) stays reachable through the panel's own
    // contained scroll — the document never grows, nothing is clipped away.
    await page.setViewportSize({ width: 880, height: 620 });
    await page.waitForTimeout(150);
    const g620 = await readShell(page);
    const layout620 = await boxOf(page, '.layout');
    const hud620 = await boxOf(page, '.lo-hud');
    expect(g620.docH, '880x620: shell stays viewport-locked').toBeLessThanOrEqual(620 + 2);
    expect(await sceneH(), '880x620: scenic slot compact').toBeLessThanOrEqual(26);
    expect(layout620!.height, '880x620: workspace is the tallest region (height-aware HUD budget)').toBeGreaterThan(hud620!.height);
    expect(layout620!.height, '880x620: workspace row not collapsed').toBeGreaterThanOrEqual(170);
    const panel620 = await boxOf(page, '.main .panel');
    const tiles620 = await page.locator('[data-pane="hand"] .hand-tile').all();
    expect(tiles620.length, '880x620: hand tiles rendered').toBeGreaterThanOrEqual(1);
    const first620 = await tiles620[0].boundingBox();
    expect(first620!.y, '880x620: hand band starts inside the panel').toBeGreaterThanOrEqual(panel620!.top - 1);
    await page.evaluate(() => { const p = document.querySelector('.main .panel') as HTMLElement; p.scrollTop = p.scrollHeight; });
    await page.waitForTimeout(120);
    const last620 = await tiles620[tiles620.length - 1].boundingBox();
    expect(last620!.y + last620!.height, '880x620: tile reachable via the panel scroll (nothing clipped)').toBeLessThanOrEqual(panel620!.bottom + 1);
    await page.setViewportSize({ width: 1280, height: 800 });
    await endTurn(page);
    await waitForPhase(page, 'waiting');
    expect(await sceneH(), 'waiting phase: scenic gap grows but stays bounded (≤165px)').toBeLessThanOrEqual(165);
    expect(await page.evaluate(() => document.documentElement.scrollHeight), 'shell still viewport-locked in waiting phase').toBeLessThanOrEqual(800 + 2);
    await waitForMyTurn(page);
    expect(await sceneH(), 'command phase again: scenic slot compact once more').toBeLessThanOrEqual(26);
  });
});

test.describe('R1-A03 — single-container log stress (fixture: exact 8/60/150/800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('n=8 baseline: exact entry count, opaque dark panel, chrome sample', async ({ page }) => {
    await loadLogFixture(page, 8);
    const c = await readFixtureChrome(page);
    expect(c.count, 'exactly 8 rendered entries').toBe(8);
    expect(c.panelBgAlpha, 'log panel is opaque (QA-V-080: no page bleed-through)').toBe(1);
    expect(c.header, 'header rendered').not.toBeNull();
    expect(c.dock, 'dock rendered').not.toBeNull();
    await page.screenshot({ path: 'e2e/.evidence/r1-a03-fixture-8.png' });
  });

  test('n=60/150/800: identical chrome (±1px), wheel + keyboard reading stay in-container', async ({ page }) => {
    test.setTimeout(120_000);
    await loadLogFixture(page, 8);
    const base = await readFixtureChrome(page);
    for (const n of [60, 150, 800]) {
      await loadLogFixture(page, n);
      const c = await readFixtureChrome(page);
      expect(c.count, `exactly ${n} rendered entries — one container, no paging`).toBe(n);
      for (const k of ['header', 'dock', 'log'] as const) {
        expect(Math.abs(c[k]!.height - base[k]!.height), `${k} height identical at n=${n}`).toBeLessThanOrEqual(1);
        expect(Math.abs(c[k]!.top - base[k]!.top), `${k} top identical at n=${n}`).toBeLessThanOrEqual(1);
        expect(Math.abs(c[k]!.bottom - base[k]!.bottom), `${k} bottom identical at n=${n}`).toBeLessThanOrEqual(1);
      }
      // wheel: scrolling the log never scrolls the document
      const log = page.locator('.logpanel .lo-log-scroll');
      const lb = await log.boundingBox();
      await page.mouse.move(lb!.x + lb!.width / 2, lb!.y + lb!.height / 2);
      const docBefore = await page.evaluate(() => document.documentElement.scrollTop);
      await page.mouse.wheel(0, -600);
      await page.waitForTimeout(250);
      expect(c.logCH < c.logSH, `n=${n}: log actually overflows its own container`).toBe(true);
      const after = await readFixtureChrome(page);
      expect(after.logTop, `n=${n}: wheel scrolls the log container`).toBeGreaterThan(0);
      expect(await page.evaluate(() => document.documentElement.scrollTop), `n=${n}: wheel never moves the document`).toBe(docBefore);
      // keyboard: the scroller is a real reader surface. Key effects are
      // driven against the SETTLED container floor with bounded re-presses:
      // the feed's own pinned autoscroll (or a re-pin within the same beat)
      // can swallow one keypress, so what must hold is that reading keys MOVE
      // the container to the newest entry and back — not one exact frame.
      const logTop = () => readFixtureChrome(page).then((c) => c.logTop);
      await log.focus();
      let floor: number | null = null;
      for (let i = 0; i < 6 && floor === null; i++) {
        await page.keyboard.press('End');
        await page.waitForTimeout(200);
        const c = await readFixtureChrome(page);
        if (c.logTop >= c.logSH - c.logCH - 2) floor = c.logTop; // End reached the container floor
      }
      expect(floor, `n=${n}: End key reaches the newest entry (container floor)`).not.toBeNull();
      let readBack = false;
      for (let i = 0; i < 6 && !readBack; i++) {
        await page.keyboard.press('ArrowUp');
        await page.waitForTimeout(200);
        readBack = (await logTop()) <= floor! - 20; // reading moved meaningfully backwards
      }
      expect(readBack, `n=${n}: ArrowUp reads backwards from the floor`).toBe(true);
      if (n === 150) await page.screenshot({ path: 'e2e/.evidence/r1-a03-fixture-150.png' });
      if (n === 800) await page.screenshot({ path: 'e2e/.evidence/r1-a03-fixture-800.png' });
    }
  });

  test('reader switch re-pins autoscroll on the overflowing container (n=800)', async ({ page }) => {
    await loadLogFixture(page, 800);
    await page.evaluate(() => { (document.querySelector('.logpanel .lo-log-scroll') as HTMLElement).scrollTop = 0; });
    expect((await readFixtureChrome(page)).logTop).toBeLessThanOrEqual(1);
    await page.getByTestId('switch-reader').click();
    await expect.poll(async () => {
      const c = await readFixtureChrome(page);
      return (c.logTop + c.logCH) - (c.logSH - 64);
    }, { message: 'reader change re-pins the feed to the newest entry', timeout: 8_000 })
      .toBeGreaterThanOrEqual(0);
  });
});

test.describe('R1-A04 — hand⇄inspection replacement view', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('inspection replaces the hand in-place; artwork complete; Back restores focus and rail position', async ({ page }) => {
    test.setTimeout(120_000);
    await startSolo(page);
    await waitForMyTurn(page);
    const handTiles = page.locator('[data-pane="hand"] .hand-tile');
    expect(await handTiles.count(), 'opening hand dealt (3 is legal after the opening choice resolves)').toBeGreaterThanOrEqual(1);
    await page.screenshot({ path: 'e2e/.evidence/r1-a04-hand-small.png' });
    expect(await page.locator('.lo-swap').getAttribute('data-show'), 'swap starts on the hand pane').toBe('hand');

    // browse the rail to the end first — the round trip must not reset it
    await page.evaluate(() => {
      const r = document.querySelector('.hand-rail') as HTMLElement;
      r.scrollLeft = r.scrollWidth;
    });
    await handTiles.last().click();
    const swap = page.locator('.lo-swap');
    await expect(swap).toHaveAttribute('data-show', 'inspect');
    const handHidden = await page.evaluate(() => {
      const p = document.querySelector('[data-pane="hand"]') as HTMLElement;
      return { hidden: p.hidden, visibility: getComputedStyle(p).visibility, inert: (p as any).inert === true };
    });
    expect(handHidden.visibility, 'hand pane hidden while inspecting (visibility keeps rail scroll + DOM state)').toBe('hidden');
    // full artwork, complete and uncropped: the 5:7 inspect frame LETTERBOXES
    // the face with object-fit: contain (the design contract — r1-shell.css /
    // inspection.css), so the rendered box is the frame's ratio by design and
    // may differ from the art's natural ratio. What must hold: the image is
    // real, the fit is contain (crop is impossible), and the frame stays
    // inside the workspace above the dock.
    const face = await page.evaluate(() => {
      const img = document.querySelector('[data-pane="inspect"] .inspect-face') as HTMLImageElement;
      const r = img.getBoundingClientRect();
      return { natW: img.naturalWidth, natH: img.naturalHeight, w: r.width, h: r.height, bottom: r.bottom, right: r.right, fit: getComputedStyle(img).objectFit };
    });
    expect(face.natW, 'artwork actually loaded').toBeGreaterThan(0);
    expect(face.natH, 'artwork actually loaded (height)').toBeGreaterThan(0);
    expect(face.fit, 'face is letterboxed with object-fit: contain (nothing cropped)').toBe('contain');
    // contract R1-A04: the displayed face preserves the natural aspect ratio —
    // assert the artwork family is 5:7 (~0.714, tolerance ±0.1) and that the
    // object-fit:contain painted rectangle keeps that ratio inside the frame,
    // so the painting cannot be cropped or stretched by the frame geometry.
    const natRatio = face.natW / face.natH;
    expect(natRatio, 'approved 5:7 artwork family (natural aspect ~0.714 ±0.1, contract R1-A04)').toBeGreaterThanOrEqual(0.614);
    expect(natRatio, 'natural aspect within the approved family (upper bound ~0.714 ±0.1)').toBeLessThanOrEqual(0.814);
    const paintedH = Math.min(face.h, face.w / natRatio);
    const paintedW = paintedH * natRatio;
    expect(paintedW, 'painted face fits the frame width (no crop)').toBeLessThanOrEqual(face.w + 0.5);
    expect(paintedH, 'painted face fits the frame height (no crop)').toBeLessThanOrEqual(face.h + 0.5);
    const g = await readShell(page);
    expect(face.bottom, 'inspection fits above the dock — nothing cropped under it').toBeLessThanOrEqual(g.vh + 1);
    await page.screenshot({ path: 'e2e/.evidence/r1-a04-inspect.png' });
    const railInInspect = await page.evaluate(() => (document.querySelector('.hand-rail') as HTMLElement).scrollLeft);

    await page.locator('[data-inspect-back]').click();
    await expect(swap).toHaveAttribute('data-show', 'hand');
    const restored = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const rail = document.querySelector('.hand-rail') as HTMLElement;
      return {
        inHand: !!el && (!!el.closest('.lo-hand') || el === rail),
        tile: el?.classList.contains('hand-tile') ?? false,
        railLeft: rail.scrollLeft,
      };
    });
    expect(restored.inHand, 'focus returns into the hand after Back').toBe(true);
    expect(Math.abs(restored.railLeft - railInInspect), 'rail browse position survives the inspection round trip').toBeLessThanOrEqual(2);
  });

  test('a grown hand stays in the authorized band and fully visible', async ({ page }) => {
    test.setTimeout(150_000);
    await startSolo(page);
    await waitForMyTurn(page);
    // drive one round trip; the hand may legally SHRINK as well as grow here
    // (surges and snags spend cards), so no growth assumption is asserted —
    // the band/crop assertions below are the contract.
    await endTurn(page);
    await waitForMyTurn(page);
    expect(await page.locator('[data-pane="hand"] .hand-tile').count(), 'hand rendered and non-empty after the round trip').toBeGreaterThanOrEqual(1);
    // the deal animation staggers tiles in from below the panel — measure only
    // after the rail has settled (two consecutive samples with identical boxes)
    const settle = () => page.evaluate(() => {
      const rail = document.querySelector('.hand-rail');
      const tiles = rail ? [...rail.querySelectorAll('.hand-tile')] : [];
      return tiles.map((t) => { const b = t.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)}`; }).join('|');
    });
    let last = await settle();
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(250);
      const now = await settle();
      if (now === last && now.length > 0) break;
      last = now;
    }
    const panel = await boxOf(page, '.main .panel');
    const tiles = await page.locator('[data-pane="hand"] .hand-tile').all();
    for (const t of tiles) {
      const b = await t.boundingBox();
      expect(b!.y + b!.height, 'grown hand: tiles stay fully inside the panel').toBeLessThanOrEqual(panel!.bottom + 1);
      expect(b!.width, 'tile band floor 124px').toBeGreaterThanOrEqual(123);
      expect(b!.width, 'tile band ceiling 170px').toBeLessThanOrEqual(171);
    }
    await page.screenshot({ path: 'e2e/.evidence/r1-a04-hand-grown.png' });
  });
});

test.describe('R1-A05 — waiting truthfulness + live reaction workspace', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('waiting: compact truthful panel, no ghost slots', async ({ page }) => {
    test.setTimeout(90_000);
    await startSolo(page);
    await waitForMyTurn(page);
    await endTurn(page);
    await waitForPhase(page, 'waiting');
    expect(await page.locator('.bigslot').count(), 'no oversized scenario panel / ghost slots while waiting').toBe(0);
    const card = await boxOf(page, '.waitcard');
    expect(card, 'compact waitcard rendered with the real captain').not.toBeNull();
    expect(card!.height, 'waitcard stays compact (≤280px)').toBeLessThanOrEqual(280);
    const g = await readShell(page);
    expect(g.docH, 'shell stays viewport-locked while waiting').toBeLessThanOrEqual(g.vh + 2);
    expect(await page.locator('.lo-hand').count(), 'hand hidden for the waiting captain').toBe(0);
    await page.screenshot({ path: 'e2e/.evidence/r1-a05-waiting.png' });
  });

  test('live reaction: dock gone, controls hit-testable, Flight-log jump, reference stays reachable (D-023)', async ({ page }) => {
    test.setTimeout(REACTION_BUDGET_MS + 60_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startSolo(page);

    // Drive real turns until WE hold a live response decision (budget-bounded:
    // a fresh match re-deals response cards; restarts only on a real game over).
    // Every blocking decision is resolved with a legal default — an unanswered
    // give/storm/snag/rupture freezes the dock and would starve the hunt.
    // passReactionIfAny is deliberately NOT in this loop: a reaction window is
    // exactly what we are waiting to catch for the local captain.
    const t0 = Date.now();
    let open = false;
    const reactionOpen = () =>
      page.locator('.lo-reaction [data-action="PASS"]').first().isVisible().catch(() => false) ||
      page.locator('.lo-reaction [data-action="OVERRIDE"]').first().isVisible().catch(() => false);
    while (Date.now() - t0 < REACTION_BUDGET_MS) {
      if (await reactionOpen()) { open = true; break; }
      if (await page.locator('.lo-victory').isVisible().catch(() => false)) {
        await startSolo(page); // rally ended — fresh deal, keep hunting
        continue;
      }
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await clearTurnOverlays(page);
      try {
        await page.locator('[data-dock="end"]:not([disabled])').click({ timeout: 2500 });
      } catch { /* handoff gate or a just-opened decision racing — next tick */ }
      await page.waitForTimeout(300);
    }
    expect(open, 'a live reaction window reached the local captain (response card in hand)').toBe(true);

    // Evidence FIRST — the state must be captured before we resolve it.
    await page.screenshot({ path: 'e2e/.evidence/r1-a05-reaction-live.png' });
    // The dock stays MOUNTED through the reaction (visible-but-disabled is the
    // app's reference behavior while another captain commands — GameView.tsx);
    // what must hold: the End action is not clickable during the reaction and
    // the decision's own controls are the live hit-test targets (below).
    expect(await page.locator('.lo-dock').count(), 'dock stays mounted (single source of truth — hidden, not unmounted)').toBe(1);
    expect(await page.locator('.lo-dock').evaluate((el) => getComputedStyle(el).display === 'none' || el.getBoundingClientRect().height === 0),
      'the disabled End dock row does not consume layout space during the reaction (contract R1-A05)').toBe(true);
    await expect(page.locator('[data-dock="end"]'), 'End action not clickable during the reaction').toBeDisabled();
    expect(await page.getByText('REACTION WINDOW').count(), 'HUD says REACTION WINDOW').toBeGreaterThanOrEqual(1);
    expect(await page.locator('.rx-chip').count(), 'per-captain public response status').toBeGreaterThanOrEqual(2);
    expect(await page.locator('.lo-reaction').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth;
    }), 'reaction frame contained in the viewport').toBe(true);

    // hit-test: our response control is actually the click target at its center
    const hit = await page.evaluate(() => {
      const btn = document.querySelector('.lo-reaction [data-action="PASS"], .lo-reaction [data-action="OVERRIDE"]') as HTMLElement;
      const r = btn.getBoundingClientRect();
      const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return el === btn || btn.contains(el);
    });
    expect(hit, 'response control takes the click at its center').toBe(true);

    // Flight log ↓: the authorized journey out of a mid-reaction state
    await page.locator('.rx-links button', { hasText: 'Flight log' }).click();
    await expect.poll(async () => {
      const g = await readShell(page);
      return (g.logTop + g.logCH) - (g.logSH - 64);
    }, { message: 'Flight-log jump lands the reader at the newest entry', timeout: 8_000 })
      .toBeGreaterThanOrEqual(0);

    // D-023: the reference dialog opens on the top layer mid-reaction
    await page.locator('[data-action="briefing"]').click();
    await expect(page.locator('dialog.lo-reference[open]')).toBeVisible({ timeout: 5_000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.lo-reference[open]')).toHaveCount(0);

    // Resolve: stand down — command returns, dock re-enables
    const passBtn = page.locator('.lo-reaction [data-action="PASS"]').first();
    if (await passBtn.isVisible().catch(() => false)) await passBtn.click();
    else await page.locator('.lo-reaction [data-action="OVERRIDE"]').first().click();
    await waitForMyTurn(page); // stand-down hands command back to us
    await expect(page.locator('[data-dock="end"]'), 'dock restored (End clickable) after the reaction').toBeEnabled();
    expect(errors, 'no page errors during the live reaction flow').toEqual([]);
  });
});

test.describe('R1-A05b — live 🧲 snag decision containment', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('snag modal stays contained, takes a legal selection, confirm resolves it', async ({ page }) => {
    test.setTimeout(SNAG_BUDGET_MS + 60_000);
    await startSolo(page);
    await clearTurnOverlays(page);

    // Drive real turns WITHOUT resolving the snag (skipSnag — resolveChoiceIfAny
    // would swallow our specimen) but WITH every other blocking decision
    // resolved, until a PLAYED 🧲 Tractor Snag opens its discard decision for
    // the human captain. Solo bots play snags into our fleet (the run-1/2
    // evidence); a no-card-play P&P loop provably never deals one, so the
    // hunt rides a live solo match.
    const t0 = Date.now();
    let snagged = false;
    const snag = page.locator('.lo-discard[data-kind="snag_discard"]');
    while (Date.now() - t0 < SNAG_BUDGET_MS) {
      if (await snag.isVisible().catch(() => false)) { snagged = true; break; }
      if (await page.locator('.lo-victory').isVisible().catch(() => false)) {
        // the rally ended before a snag reached a human — fresh deal, keep
        // hunting (same restart discipline as the reaction hunt above)
        await startSolo(page);
        await clearTurnOverlays(page);
        continue;
      }
      await resolveChoiceIfAny(page, { skipSnag: true });
      await resolveRuptureIfAny(page);
      await passReactionIfAny(page);
      await clearTurnOverlays(page);
      try {
        await page.locator('[data-dock="end"]:not([disabled])').click({ timeout: 2500 });
      } catch { /* handoff gate or blocker racing — next tick */ }
      await page.waitForTimeout(350);
    }
    expect(snagged, 'a live Tractor Snag decision reached a human captain (budget-bounded)').toBe(true);

    const box = await boxOf(page, '.lo-discard[data-kind="snag_discard"]');
    const g = await readShell(page);
    expect(box!.top, 'snag modal top inside the viewport').toBeGreaterThanOrEqual(-1);
    expect(box!.bottom, 'snag modal bottom inside the viewport').toBeLessThanOrEqual(g.vh + 1);
    expect(box!.right, 'snag modal right inside the viewport').toBeLessThanOrEqual(g.vw + 1);
    await page.screenshot({ path: 'e2e/.evidence/r1-a05b-snag-pending.png' });

    // legal selection path: step up until confirm enables, then dispatch
    for (let i = 0; i < 8 && await snag.locator('.dc-confirm').isDisabled().catch(() => true); i++) {
      const plus = snag.locator('button[aria-label^="One more"]:not([disabled])').first();
      if (!(await plus.isVisible().catch(() => false))) break;
      await plus.click({ timeout: 1500 }).catch(() => {});
    }
    await expect(snag.locator('.dc-confirm')).toBeEnabled({ timeout: 5_000 });
    await page.screenshot({ path: 'e2e/.evidence/r1-a05b-snag-selected.png' });
    await snag.locator('.dc-confirm').click();
    await expect(snag, 'confirm dispatches and the decision closes').toHaveCount(0);
  });
});

test.describe('R1-A05c — private reveal + results ceremony', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('draw reveal: evidence before dismissal; the drawn card reaches our hand', async ({ page }) => {
    test.setTimeout(120_000);
    await startSolo(page);
    await waitForMyTurn(page);
    await endTurn(page);
    const reveal = page.locator('.lo-overlays[data-kind="draw"]');
    await expect(reveal).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: 'e2e/.evidence/r1-a05c-reveal-live.png' });
    expect(await reveal.locator('.ov-art').count(), 'the drawn card face is shown (private, read only)').toBe(1);
    // Identity: the reveal's face alt names the drawn card, and that card is
    // authorized into our hand after dismissal (count deltas race with legal
    // hand churn — identity is the honest assertion).
    const drawn = ((await reveal.locator('.ov-art').getAttribute('alt')) ?? '').trim();
    expect(drawn.length, 'the reveal names the drawn card').toBeGreaterThan(0);
    await reveal.getByRole('button', { name: 'Got it · hide' }).click();
    await expect(reveal, 'dismissal closes the reveal').toHaveCount(0);
    await waitForMyTurn(page);
    const names = await page.locator('[data-pane="hand"] .hand-tile').allTextContents();
    expect(names.length, 'hand rendered after the draw').toBeGreaterThanOrEqual(1);
    expect(names.some((t) => t.includes(drawn)), `the drawn card "${drawn}" is authorized into our hand (hand: ${names.map((n) => n.trim().slice(0, 22)).join(' · ')})`).toBe(true);
  });

  test('results ceremony: verdict rendered, actions visible after scroll and keyboard-focusable', async ({ page }) => {
    test.setTimeout(MATCH_END_BUDGET_MS + 60_000);
    await startPassAndPlay(page, 2);
    await clearTurnOverlays(page);
    const t0 = Date.now();
    let done = false;
    while (Date.now() - t0 < MATCH_END_BUDGET_MS) {
      if (await page.locator('.lo-victory').isVisible().catch(() => false)) { done = true; break; }
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await passReactionIfAny(page);
      await clearTurnOverlays(page);
      try {
        await endTurn(page);
      } catch { /* rally over — ceremony should be up; loop re-checks */ }
      await page.waitForTimeout(250);
    }
    expect(done, 'a real match reached game_over and the ceremony rendered').toBe(true);
    const victory = page.locator('.lo-victory');
    const verdict = (await victory.textContent()) ?? '';
    expect(verdict.length, 'verdict text rendered').toBeGreaterThan(0);
    await page.evaluate(() => document.querySelector('.lo-victory')?.scrollIntoView({ block: 'start' }));
    const btn = victory.locator('button').first();
    await btn.scrollIntoViewIfNeeded();
    await expect(btn).toBeVisible();
    await btn.focus();
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.tagName), 'primary action keyboard-focusable').toBe('BUTTON');
    // locator.boundingBox() proved flaky here (null mid-transition) — read the
    // ceremony's live rect from the DOM instead.
    const vrect = await page.evaluate(() => {
      const el = document.querySelector('.lo-victory');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });
    const g = await readShell(page);
    expect(vrect, 'ceremony rendered with a measurable box').not.toBeNull();
    expect(vrect!.left, 'ceremony horizontally contained').toBeGreaterThanOrEqual(-1);
    expect(vrect!.right, 'ceremony horizontally contained').toBeLessThanOrEqual(g.vw + 1);
    await page.screenshot({ path: 'e2e/.evidence/r1-a05c-results.png' });
  });
});

test.describe('R1-A07 — console hygiene across a real match drive', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('zero console errors / page errors while flying real turns', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await startSolo(page);
    await waitForMyTurn(page);
    for (let i = 0; i < 4; i++) {
      await endTurn(page);
      // resume when OUR dock returns — but a rally end or our captain going
      // derelict mid-drive is a LEGAL ending (W09 run 3: bots flew to turn 28
      // while Mercury was gone; the old unbounded wait spun to its bound).
      let ours = false;
      let diag = '';
      try {
        await expect(async () => {
          // absorb every blocker a live match can raise — a pending Snag
          // (W09 evidence: choice=1, dock hidden, Mercury alive at turn 27)
          // is resumable only if we actually resolve it, not just wait
          await resolveChoiceIfAny(page);
          await resolveRuptureIfAny(page);
          await passReactionIfAny(page);
          await clearTurnOverlays(page);
          if (await page.locator('[data-dock="end"]:not([disabled])').isVisible().catch(() => false)) { ours = true; return; }
          if (await page.locator('.lo-victory').isVisible().catch(() => false)) return; // rally completed
          const row = (await page.locator('.players .player', { hasText: 'Mercury' }).textContent().catch(() => '')) ?? '';
          if (/derelict/i.test(row)) return; // our captain fell mid-rally
          diag = `consoleErrors=${JSON.stringify(errors.slice(0, 3))} turn=${await page.locator('.lo-hud, .systems').first().textContent().catch(() => '')} dock=${await page.locator('[data-dock="end"]').count()} reaction=${await page.locator('.lo-reaction').count()} choice=${await page.locator('.lo-discard').count()} overlay=${await page.locator('.lo-overlays').count()} mercuryRow="${row.slice(0, 80)}"`;
          throw new Error('turn still resolving');
        }).toPass({ timeout: 120_000, intervals: [500, 1_000, 2_000] });
      } catch {
        throw new Error(`A07 drive stalled without a legal ending — live state: ${diag}`);
      }
      if (!ours) break;
      await waitForMyTurn(page);
    }
    expect(errors, `no console/page errors across the drive (${errors.slice(0, 3).join(' | ')})`).toEqual([]);
  });
});
