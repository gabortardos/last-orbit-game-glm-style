import { expect, test } from '@playwright/test';
import {
  clearTurnOverlays, endTurn, loadLogFixture, passReactionIfAny, readFixtureChrome, readShell,
  resolveChoiceIfAny, resolveRuptureIfAny, startPassAndPlay, startSolo, waitForMyTurn,
} from './r1helpers';

/**
 * R1-W07 — outstanding QA-V-085 evidence gaps (contract v3). Each test closes a
 * named gap from the third owner playtest directive §6:
 *
 *   1. mounted log-container LIVE growth 8→60→150→800 WITHOUT page reloads
 *      (per-n page loads never exercised real appends on one mounted container)
 *   2. genuine user scrolling DURING the 250ms programmatic-scroll guard is
 *      honored (no yank back to the bottom)
 *   3. rapid appends keep the chrome stable and the reader unpinned
 *   4. touch scrolling (CDP touch events) moves the log container
 *   5. mobile log tab navigation: close/reopen preserves reading position
 *   6. real-match reader change after deliberate browsing lands following
 *   7. authorized projection: private { only: seat } entries never render for
 *      another reader ('You got:' / 'You saw the top' are thief/scanner-only)
 *   8. rupture log-access transition (Flight log ↓ inside .lo-rupture works)
 *   9. approved asset integrity at runtime: every rendered table image loaded
 */

test.describe('R1-W07 · 1-3 — live growth, guard-window scroll, rapid appends (fixture)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('one mounted container grows 8→60→150→800 without reload; chrome stable ±1px', async ({ page }) => {
    test.setTimeout(120_000);
    await loadLogFixture(page, 8);
    // reload detector: a window marker survives React re-renders but NOT a reload
    await page.evaluate(() => { (window as unknown as { __mountMarker: number }).__mountMarker = 1234567; });
    const base = await readFixtureChrome(page);
    expect(base.count).toBe(8);
    for (const n of [60, 150, 800]) {
      await page.getByTestId(`grow-${n}`).click();
      await expect.poll(async () => (await readFixtureChrome(page)).count, { message: `live growth to exactly ${n} entries`, timeout: 15_000 }).toBe(n);
      const c = await readFixtureChrome(page);
      for (const k of ['header', 'dock', 'log'] as const) {
        expect(Math.abs(c[k]!.height - base[k]!.height), `${k} height identical after live growth to ${n}`).toBeLessThanOrEqual(1);
        expect(Math.abs(c[k]!.top - base[k]!.top), `${k} top identical after live growth to ${n}`).toBeLessThanOrEqual(1);
      }
      expect((c.logTop + c.logCH) - (c.logSH - 64), `n=${n}: near-bottom following holds through live appends`).toBeGreaterThanOrEqual(0);
    }
    expect(await page.evaluate(() => (window as unknown as { __mountMarker: number }).__mountMarker), 'no page reload happened across the whole growth (marker survived)').toBe(1234567);
    expect(await page.evaluate(() => performance.getEntriesByType('navigation').length), 'exactly one navigation').toBe(1);
  });

  test('user scroll DURING the 250ms guard window is honored (no yank); rapid appends stable', async ({ page }) => {
    test.setTimeout(120_000);
    await loadLogFixture(page, 150);
    const log = page.locator('.logpanel .lo-log-scroll');
    const lb = (await log.boundingBox())!;
    await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
    // append, then scroll UP immediately — INSIDE the 250ms programmatic guard
    await page.getByTestId('grow-40').click();
    await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2); // the button click moved the pointer — bring it back over the log
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(500); // well past the guard window
    const c = await readFixtureChrome(page);
    expect(c.logSH - c.logCH - c.logTop, 'the reader was yanked back to the bottom').toBeGreaterThan(100);
    const topAfterGuard = c.logTop;
    await page.waitForTimeout(600);
    expect(Math.abs((await readFixtureChrome(page)).logTop - topAfterGuard), 'position holds (no late yank)').toBeLessThanOrEqual(2);
    // rapid appends: 8 back-to-back growths, chrome identical, reader NOT yanked
    const base = await readFixtureChrome(page);
    for (let i = 0; i < 8; i++) await page.getByTestId('grow-40').click();
    await page.waitForTimeout(600);
    const after = await readFixtureChrome(page);
    expect(after.count, 'rapid appends all rendered').toBe(base.count + 8 * 40);
    for (const k of ['header', 'dock', 'log'] as const) {
      expect(Math.abs(after[k]!.height - base[k]!.height), `${k} height identical after rapid appends`).toBeLessThanOrEqual(1);
    }
    expect(after.logTop, 'deliberate browsing position survives rapid appends').toBeLessThanOrEqual(topAfterGuard + 2);
  });
});

test.describe('R1-W07 · 4-5 — touch scroll + mobile log tab navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('touch swipe scrolls the log; tab close/reopen preserves reading position', async ({ page }) => {
    test.setTimeout(180_000);
    // the REAL app at mobile size (the log-stress fixture renders no working
    // tab bar) — a few real turns build enough history to scroll back through
    await startSolo(page, { width: 390, height: 844 });
    await waitForMyTurn(page);
    for (let i = 0; i < 4; i++) { await endTurn(page); await waitForMyTurn(page); }
    await page.getByRole('button', { name: 'Flight log' }).click();
    await expect(page.locator('.logpanel')).toBeVisible();
    const log = page.locator('.logpanel .lo-log-scroll');
    const lb = (await log.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const x = lb.x + lb.width / 2;
    // finger drags DOWN from near the top → the content follows toward older entries
    const y0 = lb.y + lb.height * 0.2;
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 10; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + i * 35 }] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(600);
    const c1 = await readShell(page);
    expect(c1.logSH - c1.logCH - c1.logTop, 'touch scroll moved the reader back through history').toBeGreaterThan(80);
    // close (Action) and reopen (Flight log) — reading position preserved
    await page.getByRole('button', { name: 'Action', exact: true }).click();
    await expect(page.locator('.logpanel')).toBeHidden();
    await page.getByRole('button', { name: 'Flight log' }).click();
    await expect(page.locator('.logpanel')).toBeVisible();
    const c2 = await readShell(page);
    expect(Math.abs(c2.logTop - c1.logTop), 'reading position survives tab close/reopen').toBeLessThanOrEqual(4);
  });
});

test.describe('R1-W07 · 6-9 — real-match reader change, projection, rupture log access, assets', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('reader change lands following; private entries never leak; rupture Flight-log works; images load', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // PASS-AND-PLAY: the only mode where the LogFeed reader really changes
    // (solo pins the viewer to our seat — see LogFeed's readerChanged effect)
    await startPassAndPlay(page, 2);
    await waitForMyTurn(page);
    // build some history, then deliberately browse BACK (stop following)
    for (let i = 0; i < 2; i++) { await endTurn(page); await waitForMyTurn(page); }
    const log = page.locator('.logpanel .lo-log-scroll');
    await log.evaluate((el) => { el.scrollTop = 0; });
    await page.waitForTimeout(150);
    expect(await log.evaluate((el) => el.scrollTop), 'reader deliberately browsing history (scrollTop 0)').toBeLessThanOrEqual(2);
    // the reader CHANGES when command passes to the next captain — the feed must
    // re-pin to the newest entry for the incoming reader even though the previous
    // reader walked away. (Pass-and-play: end the turn, then pass the privacy
    // gate to reveal the incoming captain's screen.)
    await endTurn(page);
    await clearTurnOverlays(page);
    await expect.poll(async () => {
      const g = await readShell(page);
      return (g.logTop + g.logCH) - (g.logSH - 80);
    }, { message: 'reader change re-pins the feed to the newest entry', timeout: 10_000 }).toBeGreaterThanOrEqual(0);
    // projection: thief/scanner-only lines must never render for THIS reader
    // (we never played a steal or a scan in this drive).
    const text = await page.locator('.lo-log-line').allTextContents();
    const leaked = text.filter((t) => t.includes('You got:') || t.includes('You saw the top'));
    expect(leaked, `no private { only: seat } entries rendered for an unauthorized reader (${leaked.join(' | ')})`).toEqual([]);
    // rupture log-access transition: catch a live .lo-rupture BEFORE resolving,
    // then use ITS Flight log control (the R1 regression fix surface).
    let caught = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 150_000 && !caught) {
      if (await page.locator('.lo-rupture').isVisible().catch(() => false)) { caught = true; break; }
      await resolveChoiceIfAny(page);
      await passReactionIfAny(page);
      await clearTurnOverlays(page);
      try { await page.locator('[data-dock="end"]:not([disabled])').click({ timeout: 2000 }); } catch { /* not ours */ }
      await page.waitForTimeout(300);
    }
    expect(caught, 'a live contained-rupture decision reached this screen').toBe(true);
    await page.locator('.lo-rupture .rp-links button', { hasText: 'Flight log' }).click();
    await expect.poll(async () => {
      const g = await readShell(page);
      return (g.logTop + g.logCH) - (g.logSH - 80);
    }, { message: 'rupture Flight-log control brings the authorized history into view', timeout: 8_000 }).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.activeElement?.classList.contains('lo-log-scroll')), 'the log scroller receives focus').toBe(true);
    await resolveRuptureIfAny(page);
    await waitForMyTurn(page);
    // approved asset integrity at runtime: every rendered table image is real
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll('.table.r1 img')].filter((i) => !(i as HTMLImageElement).complete || (i as HTMLImageElement).naturalWidth === 0).map((i) => i.getAttribute('src')));
    expect(bad, `every rendered table image loaded (${bad.join(', ')})`).toEqual([]);
    expect(errors, 'no page errors during the evidence drive').toEqual([]);
  });
});
