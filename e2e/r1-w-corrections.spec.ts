import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import {
  boxOf, clearTurnOverlays, endTurn, passReactionIfAny, readShell,
  resolveChoiceIfAny, resolveRuptureIfAny, startPassAndPlay, startSolo, waitForMyTurn, waitForPhase,
} from './r1helpers';

/**
 * R1 THIRD OWNER PLAYTEST — correction acceptance battery (2026-12-06,
 * owner directive embedding QA-V-085/086; contract v3 R1-W01…W05 + W08).
 * Production preview build, REAL engine, no mock controllers.
 *
 *   W01  actual space reclamation: compact header/HUD/help control, stable
 *        systems strip, workspace dominant at both contract heights
 *   W02  height-aware hand⇄inspection: 5:7 art from the workspace budget,
 *        inactive pane contributes zero size, Back/primary action visible,
 *        scroll+focus lifecycle, log reading position untouched
 *   W03  ONE phase-aware active workspace: the reaction renders INSIDE .main
 *        (no separate shell row), roster+log stay reachable, controls pinned
 *        while the secondary hand is open (D-023 reference preserved)
 *   W04  waiting: localized contrast plate + compact roster (4 captains visible)
 *   W05  snag full-rule tips + duplicate-kind exact dispatch; scan caption +
 *        dismissal contrast; results: BOTH actions actually exercised
 *   W08  original viewport matrix: initial rendered screenshot per viewport
 *        BEFORE any helper scrolling; CSS viewport + DPR recorded (Playwright
 *        viewport emulation, NOT true browser zoom — limitation stays recorded)
 *   W08b owner desktop closure (QA-V-086 "Closure and communication"): the
 *        owner's true CSS viewport + device scale (1536x830 CSS, DPR 4/3 =
 *        2048x1280 physical), pre-scroll command/inspection/reaction captures,
 *        evidence after deliberate navigation (Briefing reference, reaction
 *        hand toggle), usability at owner-like short desktop dimensions;
 *        machine-readable geometry in e2e/.evidence/r1-w08b-owner-1536x830.json
 *
 * Screenshots: e2e/.evidence/r1-w*.png (gitignored private evidence).
 */

const REACTION_BUDGET_MS = 240_000;
const SCAN_BUDGET_MS = 240_000;
const SNAG_BUDGET_MS = 420_000;
/**
 * Galaxy seed for the scan hunt — found OFFLINE with the real engine
 * (createGame + Setup's solo defaults: 4 captains, Sun Fury + Derelicts on,
 * classic fleets, human seat 0): Mercury is picked to start, the opening hand
 * holds a Deep-Space Scan and NO bot holds a Comms Override, so nothing can
 * cancel the turn-1 play. The deal is engine-seeded ("Same number, same luck,
 * every time"); only bot decisions are random (App.tsx botRng). Backup: 135.
 * Replaces the passive-rally gamble: 3 scans in 46 cards ≈ 56% per ~8-minute
 * rally (run 3 never drew one; run 4's reveal was dismissed unseen).
 */
const SCAN_SEED = 107;

/**
 * Passive hunts end matches by deck exhaustion (~11 rounds, nobody playing):
 * verify the ACTUAL terminal overlay (renders only on engine game_over) and
 * restart the hunt in a fresh rally — never keep clicking a dead dock
 * (D-053: verify real terminal states before restarting stress flows).
 */
async function restartIfGameOver(page: Page, viewport: { width: number; height: number }, seed?: number) {
  if (!(await page.locator('.lo-victory').isVisible().catch(() => false))) return false;
  await startSolo(page, viewport, seed); // navigates from wherever it is (loadMenu → '/')
  return true;
}

/** Clipping-ancestor intersection + center hit-test (the contract's method). */
async function measure(page: Page, sel: string) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    let visible = r.width > 0 && r.height > 0 && r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1;
    let p = el.parentElement;
    while (p && visible) {
      const cs = getComputedStyle(p);
      if (cs.overflowY !== 'visible') {
        const pr = p.getBoundingClientRect();
        if (r.bottom > pr.bottom + 1 || r.top < pr.top - 1) visible = false;
      }
      if (cs.visibility === 'hidden') visible = false;
      p = p.parentElement;
    }
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { visible, hit: !!hit && (hit === el || el.contains(hit)), rect: { t: r.top, b: r.bottom, w: r.width, h: r.height } };
  }, sel);
}

test.describe('R1-W01 — actual space allocation', () => {
  test('compact chrome, ~72px systems strip, stable strip, workspace dominant; help stays accessible', async ({ page }) => {
    test.setTimeout(150_000);
    await startSolo(page, { width: 1440, height: 900 });
    await waitForMyTurn(page);
    const g = await readShell(page);
    const hud = await boxOf(page, '.lo-hud');
    const systems = await boxOf(page, '.lo-hud .systems');
    const trigger = await boxOf(page, '.lo-hud .lo-help-trigger');
    expect(g.header!.height, 'header compacted (probe before: 84)').toBeLessThanOrEqual(72);
    expect(hud!.height, 'HUD block compacted (probe before: 188.6)').toBeLessThanOrEqual(120);
    expect(systems!.height, 'systems strip single-row height (probe before: 114.6)').toBeLessThanOrEqual(76);
    // Help 28 target KEPT on the hit area (40px) while the visible pill stays
    // compact (24px): the directive's section 1 asks for both ("compact the HUD
    // and its help control" / "preserve accessible tip target"). Pill = ::before.
    expect(trigger!.width, 'Sun Fury help hit area keeps the Help 28 40px target').toBeGreaterThanOrEqual(40);
    expect(trigger!.height).toBeGreaterThanOrEqual(40);
    // the strip clips overflow: a target reaching past it would measure 40px while
    // part of it is not hittable - so the WHOLE target must lie inside the strip
    expect(trigger!.top >= systems!.top - 1 && trigger!.bottom <= systems!.bottom + 1 && trigger!.right <= systems!.right + 1, 'the whole help target lies inside the clipping systems strip').toBe(true);
    const pill = await page.locator('.lo-hud .lo-help-trigger').evaluate((el) => {
      const s = getComputedStyle(el, '::before');
      const r = el.getBoundingClientRect();
      // true hit test: the topmost element at a point must be the button (or its child)
      const at = (dx: number, dy: number) => { const h = document.elementFromPoint(r.left + dx, r.top + dy); return !!h && (h === el || el.contains(h)); };
      const pr = { l: r.width - 4 - parseFloat(s.width) }; // pill = 24px box at top 4 / right 4
      return {
        w: parseFloat(s.width), h: parseFloat(s.height), top: parseFloat(s.top), right: parseFloat(s.right),
        centre: at(r.width / 2, r.height / 2), pillEdge: at(pr.l + 0.5, r.height / 2), // pill's own left edge
        ring: at(2, 2), ringLeft: at(pr.l - 3, r.height / 2), // transparent ring, still the same target
      };
    });
    expect(pill.w, 'visible help pill compact (24px)').toBe(24);
    expect(pill.h).toBe(24);
    expect(pill.top, 'pill at its former position (top 4 / right 4) - zero visual change').toBe(4);
    expect(pill.right).toBe(4);
    expect(pill.centre && pill.pillEdge, 'pill centre and pill edge take the hit').toBe(true);
    expect(pill.ring && pill.ringLeft, 'the transparent ring around the pill is still the same target').toBe(true);
    // the help control still opens the SAME authorized depth rule (Help 28)
    await page.locator('.lo-hud .lo-help-trigger').click();
    const tip = page.locator('.lo-help-tip');
    await expect(tip).toBeVisible({ timeout: 4_000 });
    expect((await tip.textContent()) ?? '', 'depth rule copy survives the compaction').toContain('top 15');
    await page.keyboard.press('Escape');
    // strip width stable across real turns (discard-name / phase churn)
    const w0 = systems!.width;
    for (let i = 0; i < 2; i++) {
      await endTurn(page);
      await waitForMyTurn(page);
      const w = (await boxOf(page, '.lo-hud .systems'))!.width;
      expect(Math.abs(w - w0), `systems strip width stable across turn ${i + 1}`).toBeLessThanOrEqual(1);
    }
    // workspace dominant at both contract heights
    for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(200);
      const s = await readShell(page);
      const layout = await boxOf(page, '.layout');
      expect(s.docH, `${vp.width}x${vp.height}: shell locked`).toBeLessThanOrEqual(vp.height + 2);
      expect(layout!.height, `${vp.width}x${vp.height}: workspace grew with the reclaimed chrome (probe before: 499/319)`).toBeGreaterThanOrEqual(vp.height * 0.47);
      expect(layout!.height).toBeGreaterThan((await boxOf(page, '.lo-hud'))!.height * 3);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'e2e/.evidence/r1-w01-command-1440x900.png' });
  });
});

test.describe('R1-W02 — height-aware hand and inspection', () => {
  for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
    test(`${vp.width}x${vp.height}: initial hand needs no scroll; inspection 5:7 + Back + primary visible; lifecycle`, async ({ page }) => {
      test.setTimeout(150_000);
      await startSolo(page, vp);
      await waitForMyTurn(page);
      const panel = await page.locator('.main > .panel').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
      expect(panel.sh, `${vp.width}x${vp.height}: hand content fits the panel without arbitrary scrolling (sh ${panel.sh} vs ch ${panel.ch})`).toBeLessThanOrEqual(panel.ch + 2);
      const tiles = page.locator('[data-pane="hand"] .hand-tile');
      expect(await tiles.count()).toBeGreaterThanOrEqual(1);
      for (const t of await tiles.all()) {
        const inside = await t.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const p = el.closest('.main > .panel')!.getBoundingClientRect();
          return r.top >= p.top - 1 && r.bottom <= p.bottom + 1;
        });
        expect(inside, `${vp.width}x${vp.height}: tile fully visible through the clipping panel`).toBe(true);
      }
      await page.screenshot({ path: `e2e/.evidence/r1-w02-hand-${vp.width}x${vp.height}.png` });
      const log = page.locator('.logpanel .lo-log-scroll');
      await log.evaluate((el) => { el.scrollTop = Math.max(0, el.scrollHeight / 3); });
      const logTopBefore = await log.evaluate((el) => el.scrollTop);
      // open inspection on the first tile that currently has a LEGAL command —
      // an illegal card legitimately renders its actions disabled; the
      // height-aware requirement is about the ENABLED primary staying visible
      let inspected = -1;
      for (let i = 0; i < await tiles.count(); i++) {
        await tiles.nth(i).click();
        await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'inspect');
        if (await page.locator('.inspect-actions .lo-btn:not([disabled])').count() > 0) { inspected = i; break; }
        await page.locator('[data-inspect-back]').click();
        await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'hand');
      }
      expect(inspected, `${vp.width}x${vp.height}: some opening-hand tile carries a legal command`).toBeGreaterThanOrEqual(0);
      const tile = tiles.nth(inspected);
      const face = await page.evaluate(() => {
        const img = document.querySelector('.inspect-face') as HTMLImageElement;
        const r = img.getBoundingClientRect();
        return { w: r.width, h: r.height, ratio: r.width / r.height, natW: img.naturalWidth };
      });
      expect(face.natW, 'artwork loaded').toBeGreaterThan(0);
      expect(face.ratio, `${vp.width}x${vp.height}: inspection box IS 5:7 (probe before: 0.833)`).toBeGreaterThanOrEqual(0.70);
      expect(face.ratio).toBeLessThanOrEqual(0.73);
      const sizes = await page.evaluate(() => {
        const swap = document.querySelector('.lo-swap')!.getBoundingClientRect();
        const insp = document.querySelector('.lo-inspection')!.getBoundingClientRect();
        const handPane = document.querySelector('[data-pane="hand"]') as HTMLElement;
        return { swapH: swap.height, inspH: insp.height, handPos: getComputedStyle(handPane).position };
      });
      expect(sizes.handPos, 'inactive hand pane is out-of-flow while inspecting').toBe('absolute');
      expect(Math.abs(sizes.swapH - sizes.inspH), 'inactive pane contributes zero size to the active pane').toBeLessThanOrEqual(2);
      const back = await measure(page, '[data-inspect-back]');
      expect(back!.visible && back!.hit, `${vp.width}x${vp.height}: Back visible + hit-testable`).toBe(true);
      const primary = await measure(page, '.inspect-actions .lo-btn:not([disabled])');
      expect(primary, `${vp.width}x${vp.height}: a legal command action exists`).not.toBeNull();
      expect(primary!.visible && primary!.hit, `${vp.width}x${vp.height}: primary action fully visible + hit-testable (Emergency-Burn clipping fixed)`).toBe(true);
      await page.screenshot({ path: `e2e/.evidence/r1-w02-inspect-${vp.width}x${vp.height}.png` });
      const tileId = await tile.getAttribute('data-card-id');
      await page.locator('[data-inspect-back]').click();
      await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'hand');
      const focus = await page.evaluate(() => ({
        card: (document.activeElement as HTMLElement)?.getAttribute?.('data-card-id') ?? null,
        inHand: !!(document.activeElement as HTMLElement)?.closest?.('.lo-hand'),
      }));
      expect(focus.inHand, 'focus returns into the hand').toBe(true);
      expect(focus.card, 'focus returns to the previously inspected tile').toBe(tileId);
      const logTopAfter = await log.evaluate((el) => el.scrollTop);
      expect(Math.abs(logTopAfter - logTopBefore), 'inspection lifecycle never resets flight-log reading position').toBeLessThanOrEqual(2);
      await endTurn(page);
      await waitForMyTurn(page);
      await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'hand');
    });
  }
});

test.describe('R1-W03 — the center workspace IS the reaction', () => {
  test('live reaction renders inside .main; roster+log reachable; controls pinned over the secondary hand', async ({ page }) => {
    test.setTimeout(REACTION_BUDGET_MS + 60_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startSolo(page, { width: 1440, height: 900 });
    const t0 = Date.now();
    let open = false;
    // the local captain is seat 0 = the first roster row; elimination is carried
    // by the .dead row (GameView)
    const localDead = () => page.locator('.players .player').first().evaluate((el) => el.classList.contains('dead')).catch(() => false);
    const reactionOpen = () =>
      page.locator('.lo-reaction [data-action="PASS"]').first().isVisible().catch(() => false) ||
      page.locator('.lo-reaction [data-action="OVERRIDE"]').first().isVisible().catch(() => false);
    while (Date.now() - t0 < REACTION_BUDGET_MS) {
      if (await reactionOpen()) { open = true; break; }
      if (await page.locator('.lo-victory').isVisible().catch(() => false)) { await startSolo(page); continue; }
      if (await localDead()) { await startSolo(page); continue; } // eliminated before any reaction: the dock never returns
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await clearTurnOverlays(page);
      try { await page.locator('[data-dock="end"]:not([disabled])').click({ timeout: 2500 }); } catch { /* racing blocker */ }
      await page.waitForTimeout(300);
    }
    expect(open, 'a live reaction reached the local captain').toBe(true);
    // The turn-end draw reveal is still up by design while the bots start acting
    // behind it (App sets `reveal` on END_TURN_DRAW and shows a live OverlayTimer);
    // a bot action that needs our response opens UNDERNEATH it. A player dismisses
    // the private reveal first — full parallel run 1: the hit-test hit the stacked
    // reveal ("Mercury drew …") instead of the response control. Same flow here:
    // dismiss, prove nothing is stacked, THEN capture and measure (still before
    // any reaction resolution).
    await clearTurnOverlays(page);
    await expect(page.locator('.lo-overlays'), 'no private reveal stacked over the live reaction at measurement time').toHaveCount(0);
    expect(await reactionOpen(), 'the live reaction survived the reveal dismissal (nothing resolved it)').toBe(true);
    await page.screenshot({ path: 'e2e/.evidence/r1-w03-reaction-1440x900.png' }); // BEFORE any resolution
    // ONE coherent workspace: the table keeps its 3 command-phase rows — there
    // is NO separate reaction row (the old structure measured a 486px reaction
    // row with the workspace crushed to 87px).
    const rows = await page.evaluate(() => getComputedStyle(document.querySelector('.table.r1')!).gridTemplateRows.split(' ').length);
    expect(rows, 'no separate reaction grid row — table keeps 3 tracks (dock hidden)').toBe(3);
    const geo = await page.evaluate(() => {
      const box = (s: string) => { const el = document.querySelector(s)!; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, h: r.height }; };
      return { main: box('.main'), reaction: box('.lo-reaction'), rail: box('.rail'), log: box('.logpanel'), layout: box('.layout') };
    });
    expect(geo.reaction.l >= geo.main.l - 1 && geo.reaction.r <= geo.main.r + 1, 'the reaction renders INSIDE the center column').toBe(true);
    expect(geo.layout.h, 'workspace row keeps the dominant height (probe before: 87px)').toBeGreaterThanOrEqual(500);
    expect(geo.rail.w > 100 && geo.log.w > 100, 'captain roster AND flight log columns stay rendered').toBe(true);
    // event identity + outcome + response controls together in the viewport
    const head = await measure(page, '.lo-reaction .rx-head');
    const outcome = await measure(page, '.lo-reaction .rx-outcome');
    expect(head!.visible, 'event identity (head) fully visible').toBe(true);
    expect(outcome!.visible, 'provisional outcome fully visible').toBe(true);
    const ctl = await measure(page, '.lo-reaction [data-action="PASS"], .lo-reaction [data-action="OVERRIDE"]');
    expect(ctl!.visible && ctl!.hit, 'primary response control visible + takes the click at its center').toBe(true);
    expect(await page.getByText('The active decision is open below.').count(), 'redundant placeholder panel removed').toBe(0);
    expect(await page.locator('.lo-dock').evaluate((el) => getComputedStyle(el).display === 'none' || el.getBoundingClientRect().height === 0), 'no disabled End-Turn row during the reaction').toBe(true);
    // secondary hand: deliberate toggle; controls stay pinned while browsing
    const toggle = page.locator('.lo-reaction [data-action="HAND"]');
    await expect(toggle, 'intentional secondary hand access offered (authorized hand present)').toBeVisible();
    expect(await page.locator('.lo-reaction .rx-hand').count(), 'hand closed by default — controls keep the primary space').toBe(0);
    await toggle.click();
    await expect(page.locator('.lo-reaction .rx-hand')).toBeVisible();
    const ctl2 = await measure(page, '.lo-reaction [data-action="PASS"], .lo-reaction [data-action="OVERRIDE"]');
    expect(ctl2!.visible, 'response controls stay visible while inspecting the authorized hand').toBe(true);
    const head2 = await measure(page, '.lo-reaction .rx-head');
    expect(head2!.visible, 'event identity stays visible while browsing the hand (no loss of context)').toBe(true);
    // W08b finding carried to the contract reference size: the event body is the
    // clipping ancestor, so the provisional-outcome VERDICT itself is measured -
    // a hidden verdict under the open hand is a loss of event context.
    const verdict2 = await measure(page, '.lo-reaction .rx-outcome h2');
    expect(verdict2!.visible, 'provisional-outcome verdict stays visible while browsing the hand').toBe(true);
    await page.screenshot({ path: 'e2e/.evidence/r1-w03-reaction-hand-1440x900.png' });
    await toggle.click(); // hide
    await expect(page.locator('.lo-reaction .rx-hand')).toHaveCount(0);
    // D-023 reference stays reachable mid-reaction
    await page.locator('[data-action="briefing"]').click();
    await expect(page.locator('dialog.lo-reference[open]')).toBeVisible({ timeout: 5_000 });
    await page.keyboard.press('Escape');
    // resolve with the real command — legality/callbacks untouched
    const passBtn = page.locator('.lo-reaction [data-action="PASS"]').first();
    if (await passBtn.isVisible().catch(() => false)) await passBtn.click();
    else await page.locator('.lo-reaction [data-action="OVERRIDE"]').first().click();
    // State-honest ending (same as W08b, run 5): a reaction that ELIMINATES the
    // local captain leaves no command turn to wait for - record the terminal
    // state instead of timing out on a dock that can never come back.
    let afterResolve: 'dock-restored' | 'local-captain-eliminated' = 'dock-restored';
    for (let i = 0; i < 110; i++) {
      if (await localDead()) { afterResolve = 'local-captain-eliminated'; break; }
      if (await page.locator('[data-dock="end"]:not([disabled])').isVisible().catch(() => false)) break;
      await passReactionIfAny(page); // a FOLLOW-UP reaction may be pending for the local captain (W08b run 6)
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await clearTurnOverlays(page);
      await page.waitForTimeout(400);
    }
    expect(afterResolve === 'local-captain-eliminated' || (await page.locator('[data-dock="end"]').isEnabled().catch(() => false)), 'dock restored after the reaction (or the reaction eliminated the local captain)').toBe(true);
    expect(errors, 'no page errors during the reaction flow').toEqual([]);
  });
});

test.describe('R1-W04 — waiting presentation', () => {
  test('localized contrast plate; compact roster shows all captains at 1280x720', async ({ page }) => {
    test.setTimeout(120_000);
    await startSolo(page, { width: 1280, height: 720 });
    await waitForMyTurn(page);
    await endTurn(page);
    await waitForPhase(page, 'waiting');
    // Our own end-turn draw pops the private reveal OVER the waiting table.
    // Screenshot inspection found the evidence showing that reveal instead of
    // the waiting state (geometry reads pass through overlays): dismiss it and
    // prove nothing covers the waitcard before measuring or capturing.
    await page.waitForTimeout(600); // let the end-turn draw reveal mount
    await clearTurnOverlays(page);
    await expect(page.getByRole('button', { name: 'Got it · hide' }), 'no draw-reveal overlay covers the waiting table').toHaveCount(0);
    const wc = await measure(page, '.waitcard');
    expect(wc!.visible && wc!.hit, 'waitcard fully visible ON TOP — its center hit-test lands on it (nothing covers the waiting state)').toBe(true);
    const plate = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('.waitcard')!);
      return { bg: cs.backgroundColor, img: cs.backgroundImage, border: cs.borderTopWidth };
    });
    const hasPlate = plate.bg !== 'rgba(0, 0, 0, 0)' || plate.img !== 'none';
    expect(hasPlate && plate.border !== '0px', 'waitcard carries a LOCALIZED contrast plate (readable over bright artwork)').toBe(true);
    const roster = await page.evaluate(() => {
      const rail = document.querySelector('.rail')!.getBoundingClientRect();
      const players = [...document.querySelectorAll('.rail .player')].map((p) => p.getBoundingClientRect());
      return { allVisible: players.every((r) => r.top >= rail.top - 1 && r.bottom <= rail.bottom + 1), n: players.length };
    });
    expect(roster.n, '4 captains in the solo match').toBe(4);
    expect(roster.allVisible, '4-captain roster fully visible without scrolling at 1280x720').toBe(true);
    expect(await page.locator('.bigslot').count(), 'no oversized generic scenario panel').toBe(0);
    const g = await readShell(page);
    expect(g.docH, 'shell locked while waiting').toBeLessThanOrEqual(g.vh + 2);
    await page.screenshot({ path: 'e2e/.evidence/r1-w04-waiting-1280x720.png' });
    await waitForMyTurn(page);
  });
});

test.describe('R1-W05 — mandatory decisions + scan + results actions', () => {
  test('snag: full-rule tip per candidate, duplicate-kind selection, exact-once dispatch', async ({ page }) => {
    test.setTimeout(SNAG_BUDGET_MS + 60_000);
    await startSolo(page, { width: 1440, height: 900 });
    await clearTurnOverlays(page);
    const t0 = Date.now();
    let found = false;
    let needed = 0;
    let dupAvail = 0;
    const snag = page.locator('.lo-discard[data-kind="snag_discard"]');
    let dupCard: string | null = null;
    let restarts = 0;
    while (Date.now() - t0 < SNAG_BUDGET_MS && !found) {
      if (await restartIfGameOver(page, { width: 1440, height: 900 })) { restarts++; continue; }
      if (await snag.isVisible().catch(() => false)) {
        const cards = await snag.locator('.dc-card').evaluateAll((els) =>
          els.map((el) => ({ card: el.getAttribute('data-card')!, qty: el.querySelector('.dc-qty')?.textContent ?? '' })));
        // "{picked} / {count} selected · {remaining} remaining"
        const summary = (await snag.locator('.dc-summary').textContent()) ?? '';
        needed = Number(summary.match(/\d+\s*\/\s*(\d+)\s*selected/)?.[1] ?? 0);
        const dup = cards.find((c) => Number(c.qty.split('/')[1]) >= 2);
        if (dup && needed >= 2) {
          found = true;
          dupCard = dup.card;
          dupAvail = Number(dup.qty.split('/')[1]);
          break;
        }
        await resolveChoiceIfAny(page); // no duplicate in this one — resolve and keep hunting
        continue;
      }
      await resolveChoiceIfAny(page, { skipSnag: true });
      await resolveRuptureIfAny(page);
      await passReactionIfAny(page);
      await clearTurnOverlays(page);
      // tight poll: never burn seconds waiting on a dock that is not ours yet
      const ours = await page.locator('[data-dock="end"]:not([disabled])').isVisible().catch(() => false);
      if (ours) await page.locator('[data-dock="end"]').click({ timeout: 1200 }).catch(() => {});
      await page.waitForTimeout(150);
    }
    expect(found, 'a live snag with a duplicated candidate kind reached the human captain').toBe(true);
    test.info().annotations.push({ type: 'hunt', description: `rally restarts on verified game_over: ${restarts}` });
    // accessible full-rule inspection: every candidate carries a Help 28 tip
    const tips = await snag.locator('.dc-card .lo-help-trigger').count();
    const cardsN = await snag.locator('.dc-card').count();
    expect(tips, 'every candidate card carries the full-rule help tip').toBe(cardsN);
    expect(await snag.locator(`.dc-card[data-card="${dupCard}"] .lo-help-trigger`).getAttribute('aria-label'), 'tip is an accessible named control').toContain('Full rule');
    // Descriptions: an INTENTIONAL clamp (line-clamp; the full rule is one tip away).
    // Real geometry — the former `scrollHeight >= clientHeight - 1` form was vacuous
    // (scrollHeight is never smaller than clientHeight), so it proved nothing.
    const desc = await snag.locator('.dc-rule').evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      const c = el.closest('.dc-card')!.getBoundingClientRect();
      const clamp = getComputedStyle(el).webkitLineClamp;
      return {
        inside: r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.left >= c.left - 1 && r.right <= c.right + 1,
        intentional: el.scrollHeight <= el.clientHeight + 1 || (clamp !== 'none' && Number(clamp) >= 1),
      };
    }));
    expect(desc.length, 'every candidate carries a concise description').toBe(cardsN);
    expect(desc.every((d) => d.inside), 'description boxes render whole inside their cards').toBe(true);
    expect(desc.every((d) => d.intentional), 'truncated text is only the deliberate line-clamp').toBe(true);
    await page.screenshot({ path: 'e2e/.evidence/r1-w05-snag-1440x900.png' });
    // The contract names BOTH viewports. The full-rule tips were restored to the
    // Help 28 40px touch target (full-run review: the first W05 pass shrank them
    // to 22px) — prove the decision still stays contained at 1280x720 with them.
    const tipBoxes = await snag.locator('.dc-card .lo-help-trigger').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; }));
    expect(tipBoxes.length).toBe(cardsN);
    expect(tipBoxes.every((b) => b.w >= 40 && b.h >= 40), 'full-rule tips keep the Help 28 40px touch target').toBe(true);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(300);
    // Contract R1-A05b acceptance at 1280x720: "heading, facts, selection rail and
    // confirm control are all viewport-intersecting; stepper and artwork for the same
    // candidate live in one card" — over an "intentional scrolling selection body".
    // A large snag (12 kinds, "choose exactly 9") cannot show every card at once, so
    // the proof is containment + vertical wholeness + REAL paging reach. (The first
    // form demanded every card on screen at once and failed on a 12-kind snag:
    // an over-strict assertion, not a product defect.)
    const at720 = await page.evaluate(() => {
      const m = document.querySelector('.lo-discard')!.getBoundingClientRect();
      const rr = document.querySelector('.lo-discard .dc-rail')!.getBoundingClientRect();
      const c = document.querySelector('.lo-discard .dc-confirm') as HTMLElement;
      const cr = c.getBoundingClientRect();
      const hit = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2);
      const cards = [...document.querySelectorAll('.lo-discard .dc-card')].map((el) => {
        const r = el.getBoundingClientRect();
        const art = el.querySelector('.dc-art')!.getBoundingClientRect();
        const plus = el.querySelector('button[aria-label^="One more"]')!.getBoundingClientRect();
        return {
          top: r.top, bottom: r.bottom, w: r.width,
          oneCard: art.left >= r.left - 1 && art.right <= r.right + 1 && plus.left >= r.left - 1 && plus.right <= r.right + 1
            && art.bottom <= r.bottom + 1 && plus.top >= r.top - 1,
        };
      });
      return {
        m: { top: m.top, bottom: m.bottom, left: m.left, right: m.right }, vw: innerWidth, vh: innerHeight,
        railIn: rr.top >= m.top - 1 && rr.bottom <= m.bottom + 1 && rr.left >= m.left - 1 && rr.right <= m.right + 1,
        cardsWholeY: cards.every((r) => r.top >= -1 && r.bottom <= innerHeight + 1),
        cardsFitRail: cards.every((r) => r.w <= rr.width + 1),
        oneCard: cards.every((r) => r.oneCard),
        confirmVisible: cr.top >= -1 && cr.bottom <= innerHeight + 1, confirmHit: !!hit && c.contains(hit),
      };
    });
    expect(at720.m.top >= -1 && at720.m.bottom <= at720.vh + 1 && at720.m.left >= -1 && at720.m.right <= at720.vw + 1, 'snag decision contained at 1280x720').toBe(true);
    expect(at720.railIn, 'selection rail contained in the decision (viewport-intersecting)').toBe(true);
    expect(at720.cardsWholeY && at720.cardsFitRail, 'every candidate card is vertically whole and narrower than the rail').toBe(true);
    expect(at720.oneCard, 'stepper and artwork for the same candidate live in one card').toBe(true);
    expect(at720.confirmVisible && at720.confirmHit, 'confirm reachable + takes the click at 1280x720').toBe(true);
    await page.screenshot({ path: 'e2e/.evidence/r1-w05-snag-1280x720.png' });
    // real paging (one card per step): every candidate must become fully visible
    const seen = new Set<string>();
    const collect = async () => {
      for (const c of await page.evaluate(() => {
        const rail = document.querySelector('.lo-discard .dc-rail')!;
        const rr = rail.getBoundingClientRect();
        return [...rail.querySelectorAll('.dc-card')].map((el) => {
          const r = el.getBoundingClientRect();
          return { card: el.getAttribute('data-card')!, whole: r.left >= rr.left - 1 && r.right <= rr.right + 1 };
        });
      })) if (c.whole) seen.add(c.card);
    };
    const nextBtn = snag.getByRole('button', { name: 'Browse next cards' });
    const prevBtn = snag.getByRole('button', { name: 'Browse previous cards' });
    await collect();
    for (let i = 0; i < cardsN && !(await nextBtn.isDisabled()); i++) { await nextBtn.click(); await collect(); }
    expect(seen.size, 'every candidate becomes fully visible through the real paging controls').toBe(cardsN);
    expect(await nextBtn.isDisabled(), 'paging reaches the end of the rail').toBe(true);
    await page.screenshot({ path: 'e2e/.evidence/r1-w05-snag-1280x720-lastpage.png' });
    for (let i = 0; i < cardsN && !(await prevBtn.isDisabled()); i++) { await prevBtn.click(); }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);
    // duplicate-kind selection: + twice on the SAME kind, exactly-once dispatch
    const plus = snag.locator(`.dc-card[data-card="${dupCard}"] button[aria-label^="One more"]`);
    const useDup = Math.min(needed, dupAvail);
    expect(useDup, 'the duplicated kind absorbs at least two picks').toBeGreaterThanOrEqual(2);
    for (let i = 0; i < useDup; i++) await plus.click();
    for (let i = useDup; i < needed; i++) {
      await snag.locator('button[aria-label^="One more"]:not([disabled])').first().click();
    }
    await expect(snag.locator('.dc-confirm')).toBeEnabled({ timeout: 5_000 });
    await snag.locator('.dc-confirm').click();
    await expect(snag, 'exactly one confirm dispatches and closes the decision').toHaveCount(0);
    const tail = await page.locator('.lo-log-line').evaluateAll((els) => els.slice(-3).map((e) => e.textContent ?? ''));
    expect(tail.find((t) => t.includes('lets go of')) ?? '', 'the dispatch produced its single authoritative snag_discard entry').toContain('lets go of');
    expect(await page.locator('.lo-discard').count(), 'no second decision instance spawned').toBe(0);
  });

  test('scan: deck order + identities + strong-contrast dismissal; results: BOTH actions exercised', async ({ page }) => {
    test.setTimeout(SCAN_BUDGET_MS + 280_000 + 60_000);
    const VP = { width: 1280, height: 720 };
    await startSolo(page, VP, SCAN_SEED);
    const t0 = Date.now();
    let scanned = false;
    let restarts = 0;
    while (Date.now() - t0 < SCAN_BUDGET_MS && !scanned) {
      if (await restartIfGameOver(page, VP, SCAN_SEED)) { restarts++; continue; }
      await clearTurnOverlays(page);
      const scanTile = page.locator('[data-pane="hand"] .hand-tile[data-card-id="scan"]');
      if (await scanTile.isVisible().catch(() => false)) {
        // bounded clicks: a blocker must surface in seconds, never eat the budget
        if (!(await scanTile.click({ timeout: 8_000 }).then(() => true, () => false))) continue;
        const playBtn = page.locator('.inspect-actions .lo-btn:not([disabled])', { hasText: /Play Deep-Space Scan/ });
        if (await playBtn.isVisible().catch(() => false)) {
          if (!(await playBtn.click({ timeout: 8_000 }).then(() => true, () => false))) continue;
          // The play opens an override window FIRST (each override ~1s): the
          // private reveal only mounts after it resolves — poll for it. (Run 4:
          // a single immediate check missed it, and the next iteration's
          // clearTurnOverlays dismissed the reveal through its own "Got it ·
          // hide" — all 3 copies then spent, the hunt dead for 400s.)
          const tScan = Date.now();
          while (Date.now() - tScan < 15_000) {
            if (await page.locator('.lo-scan').isVisible().catch(() => false)) { scanned = true; break; }
            await page.waitForTimeout(150);
          }
          if (scanned) break;
          // no reveal → the scan is spent: same seed, same opening hand, retry
          restarts++;
          await startSolo(page, VP, SCAN_SEED);
          continue;
        }
        await page.locator('[data-inspect-back]').click().catch(() => {});
      }
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await passReactionIfAny(page);
      const ours = await page.locator('[data-dock="end"]:not([disabled])').isVisible().catch(() => false);
      if (ours) await page.locator('[data-dock="end"]').click({ timeout: 1200 }).catch(() => {});
      await page.waitForTimeout(150);
    }
    expect(scanned, 'our own Deep-Space Scan opened the private reveal').toBe(true);
    test.info().annotations.push({ type: 'hunt', description: `same-seed restarts: ${restarts}` });
    const scan = page.locator('.lo-scan');
    // The faces decode asynchronously — the run-7 evidence caught one blank
    // (complete=false at capture time). Evidence and assertions wait for it.
    const facesDecoded = () => page.evaluate(() => [...document.querySelectorAll('.lo-scan img.sc-art')].every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0));
    await expect.poll(facesDecoded, 'every revealed face decoded before capture').toBe(true);
    await page.screenshot({ path: 'e2e/.evidence/r1-w05-scan-1280x720.png' });
    const positions = await scan.locator('.sc-position').allTextContents();
    expect(positions[0], 'top card first — deck order unchanged').toContain('TOP OF THE DECK');
    for (let i = 1; i < positions.length; i++) expect(positions[i]).toContain(`POSITION ${i + 1}`);
    const names = await scan.locator('.sc-caption h2').allTextContents();
    expect(names.every((n) => n.trim().length > 0), 'readable card identities').toBe(true);
    // Caption fully readable — CLIP-AWARE. A raw bounding rect passes even when
    // an ancestor clips the text (run 7 evidence: 55px of rule text hidden in a
    // vertical scroll of the horizontal rail while the old check was green).
    // Per card, once scrolled into view: caption inside its card, no overflow,
    // and the LAST text line hit-tests to the rule element itself.
    const captionReport = async () => {
      const out: { card: string; inside: boolean; noClip: boolean; lastLineHit: boolean }[] = [];
      for (const card of await scan.locator('.sc-card').all()) {
        await card.scrollIntoViewIfNeeded();
        out.push(await card.evaluate((el) => {
          const cap = el.querySelector('.sc-caption') as HTMLElement;
          const rule = el.querySelector('.sc-rule') as HTMLElement;
          const c = el.getBoundingClientRect();
          const r = cap.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(rule);
          const lines = range.getClientRects();
          const last = lines[lines.length - 1];
          const hit = last ? document.elementFromPoint(last.left + Math.min(8, last.width / 2), last.bottom - Math.min(6, last.height / 2)) : null;
          return {
            card: el.getAttribute('data-card') ?? '?',
            inside: r.bottom <= c.bottom + 1,
            noClip: el.scrollHeight <= el.clientHeight + 1,
            lastLineHit: !!hit && rule.contains(hit),
          };
        }));
      }
      return out;
    };
    expect(await facesDecoded(), 'faces still decoded after layout').toBe(true);
    const caps720 = await captionReport();
    expect(caps720.length, 'a full three-card reveal').toBe(3);
    for (const c of caps720) expect(c, `1280x720 ${c.card}: caption fully readable (inside the card, nothing clipped, last line on top)`).toEqual({ card: c.card, inside: true, noClip: true, lastLineHit: true });
    expect(await scan.locator('.sc-rail').evaluate((el) => el.scrollHeight <= el.clientHeight + 1), 'the horizontal rail hides no vertical overflow').toBe(true);
    const fit = await scan.evaluate((el) => ({ ch: el.clientHeight, sh: el.scrollHeight }));
    test.info().annotations.push({ type: 'layout', description: `reveal 1280x720: overlay client ${fit.ch} / scroll ${fit.sh}${fit.sh > fit.ch + 1 ? ' (scrolls vertically)' : ' (fits without scrolling)'}` });
    // Narrow portrait: the same reveal must stay fully readable by scrolling
    // (no clipping) — resize the open overlay, no second hunt.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'e2e/.evidence/r1-w05-scan-390x844.png', fullPage: false });
    const caps390 = await captionReport();
    expect(caps390.length).toBe(3);
    for (const c of caps390) expect(c, `390x844 ${c.card}: caption fully readable by scrolling`).toEqual({ card: c.card, inside: true, noClip: true, lastLineHit: true });
    await page.setViewportSize(VP);
    await page.waitForTimeout(250);
    const contrast = await scan.locator('.sc-hide').evaluate((el) => {
      const cs = getComputedStyle(el);
      const lum = (c: string) => {
        const m = c.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0'];
        const [r, g, b] = m.slice(0, 3).map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      return { bgLum: lum(cs.backgroundColor), fgLum: lum(cs.color) };
    });
    expect(contrast.bgLum < 0.35 && contrast.fgLum > 0.55, 'Got-it button: solid dark background + light text (contrast-strong)').toBe(true);
    await scan.locator('.sc-hide').click();
    await expect(scan, 'dismissal closes the reveal').toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement !== null && document.activeElement.isConnected), 'focus remains on a connected element after dismissal').toBe(true);

    // results: drive a REAL match to game_over and exercise BOTH actions.
    // 2-seat pass-and-play (no AI pacing): a passive solo rally was still at
    // turn 22 after 480s (run 4) and can never fit the budget; P&P ends in
    // ~1–2 minutes (same mechanics as r1-completion's ceremony test).
    await startPassAndPlay(page, 2, { width: 1280, height: 720 });
    await clearTurnOverlays(page);
    const t1 = Date.now();
    let done = false;
    while (Date.now() - t1 < 280_000 && !done) {
      if (await page.locator('.lo-victory').isVisible().catch(() => false)) { done = true; break; }
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await passReactionIfAny(page);
      await clearTurnOverlays(page);
      try { await endTurn(page); } catch { /* rally over */ }
      await page.waitForTimeout(250);
    }
    expect(done, 'the real match reached game_over').toBe(true);
    // The final draw can pop its private reveal ON TOP of the ceremony (run 6:
    // .ov-reveal intercepted the Export click until the whole test timed out).
    await clearTurnOverlays(page);
    await expect(page.locator('.lo-overlays'), 'no private reveal covers the results ceremony').toHaveCount(0);
    const dl = page.waitForEvent('download', { timeout: 10_000 }).catch(() => null);
    await page.getByRole('button', { name: /Export metrics JSON/ }).click({ timeout: 15_000 });
    const download = await dl;
    expect(download, 'Export downloads the metrics JSON').not.toBeNull();
    expect(download!.suggestedFilename(), 'export carries the seed-named report').toMatch(/^last-orbit-match-.*\.json$/);
    await page.locator('.lo-victory').getByRole('button', { name: 'New game' }).click({ timeout: 15_000 }); // ceremony action — the header carries a same-named nav control
    await expect(page.locator('.v1.hero, .v1.setup'), 'New game returns to the menu/setup flow').toBeVisible({ timeout: 10_000 });
  });
});

test.describe('R1-W08 — original viewport matrix, initial rendered evidence', () => {
  const MATRIX = [
    { width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 2560, height: 1440 },
    { width: 880, height: 620 }, { width: 390, height: 844 }, { width: 320, height: 568 },
    { width: 844, height: 390 }, { width: 640, height: 360 },
  ];
  for (const vp of MATRIX) {
    test(`${vp.width}x${vp.height}: initial hand rendered + contained (screenshot BEFORE any scrolling)`, async ({ page }) => {
      test.setTimeout(150_000);
      await startSolo(page, vp);
      await waitForMyTurn(page);
      // W08 screenshot finding pinned as assertions (readability, not just
      // boxes): the direction word stacked one character per line at ≤540px
      // (HUD 290px of a 568px screen) and the sixth metric was clipped at 320.
      const hud = await page.evaluate(() => {
        const sys = document.querySelector('.lo-hud .systems')!;
        const s = sys.getBoundingClientRect();
        const dir = document.querySelector('.lo-hud .metric.direction .value')!;
        const cs = getComputedStyle(dir);
        const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
        return {
          vw: innerWidth, sLeft: s.left, sRight: s.right,
          dirLines: Math.round(dir.getBoundingClientRect().height / lh), dirText: dir.textContent ?? '',
          cells: [...sys.querySelectorAll('.metric')].map((m) => { const r = m.getBoundingClientRect(); return { l: r.left, r: r.right }; }),
        };
      });
      const tag = `${vp.width}x${vp.height}`;
      expect(hud.sLeft, `${tag}: systems strip starts inside the viewport`).toBeGreaterThanOrEqual(-1);
      expect(hud.sRight, `${tag}: systems strip ends inside the viewport (no clipped metric)`).toBeLessThanOrEqual(hud.vw + 1);
      expect(hud.cells.length, `${tag}: all six public metrics rendered`).toBe(6);
      for (const c of hud.cells) {
        expect(c.l, `${tag}: every metric cell starts inside the strip`).toBeGreaterThanOrEqual(hud.sLeft - 1);
        expect(c.r, `${tag}: every metric cell ends inside the strip`).toBeLessThanOrEqual(hud.sRight + 1);
      }
      expect(hud.dirLines, `${tag}: direction value on at most two lines — never a one-character column ("${hud.dirText}")`).toBeLessThanOrEqual(2);
      const info = await page.evaluate(() => ({
        cssW: innerWidth, cssH: innerHeight, dpr: devicePixelRatio,
        docH: document.documentElement.scrollHeight,
      }));
      // Playwright viewport emulation ≠ true browser zoom — recorded limitation.
      expect(info.cssW).toBe(vp.width);
      expect(info.cssH).toBe(vp.height);
      // ≤500px height: the shell intentionally REFLOWS (R1-A06 — reflow over
      // unreadable scaling): the document may grow, the dock stays reachable.
      if (vp.height > 500) {
        expect(info.docH, `${vp.width}x${vp.height}: shell contained (≤ viewport + 2)`).toBeLessThanOrEqual(vp.height + 2);
      }
      if (vp.width < 1024) {
        await expect(page.locator('.lo-tabs')).toBeVisible();
        await expect(page.locator('.lo-tabs .lo-btn[aria-pressed="true"]')).toHaveText(/Action/);
      }
      await page.screenshot({ path: `e2e/.evidence/r1-w08-hand-${vp.width}x${vp.height}.png` });
      if (vp.height <= 500) {
        // sweep semantics: in the short reflow the dock is sticky — reachable after scroll
        await page.evaluate(() => document.querySelector('[data-dock="end"]')?.scrollIntoView({ block: 'center' }));
      }
      const g = await readShell(page);
      expect(g.end, `${vp.width}x${vp.height}: dock End action rendered`).not.toBeNull();
      expect(g.end!.bottom, `${vp.width}x${vp.height}: End action inside the viewport (sticky dock in the short reflow)`).toBeLessThanOrEqual(vp.height + 1);
    });
  }
});


test.describe('R1-W08b — owner desktop closure (QA-V-086 "Closure and communication")', () => {
  /** Owner capture set: 2048×1280 physical on a 1536×960 logical display (133 %
   *  scale). The directive records the browser page beginning at y≈130 (below
   *  the tab/address bars), so the CSS viewport was ≈1536×830. deviceScaleFactor
   *  4/3 reproduces the physical density (captures come out 2048 px wide like
   *  the owner's). True browser zoom is still not reproducible — the same
   *  recorded limitation as W08; the owner's zoom stays unknown. */
  const OWNER = { width: 1536, height: 830 };
  const DPR = 2048 / 1536;
  const TAG = `${OWNER.width}x${OWNER.height}`;

  test('command, inspection, briefing and a live reaction usable at the owner dimensions; every capture BEFORE any helper scroll', async ({ browser }) => {
    test.setTimeout(REACTION_BUDGET_MS + 240_000);
    const ctx = await browser.newContext({ viewport: OWNER, deviceScaleFactor: DPR });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const evidence: Record<string, unknown> = {
      directive: 'QA-V-086 closure: true CSS viewport / device scale, pre-scroll command/inspection/reaction captures, evidence after deliberate navigation, usability at owner-like short desktop dimensions',
      viewport: { ...OWNER, deviceScaleFactor: DPR, derivation: '2048x1280 physical / 1536x960 logical (133%); browser page begins y130 -> CSS viewport ~1536x830; browser zoom unknown (Playwright cannot emulate true zoom)' },
    };
    const shot = (name: string) => page.screenshot({ path: `e2e/.evidence/r1-w08b-owner-${name}-${TAG}.png` });

    await startSolo(page, OWNER);
    await waitForMyTurn(page);
    await clearTurnOverlays(page);
    await expect(page.locator('.lo-overlays'), 'no private reveal stacked over the command phase at capture time').toHaveCount(0);

    // 1. COMMAND — painted evidence BEFORE any scroll, then the chrome budget
    await shot('command');
    const g = await readShell(page);
    const hud = await boxOf(page, '.lo-hud');
    const systems = await boxOf(page, '.lo-hud .systems');
    const layout = await boxOf(page, '.layout');
    const trigger = await boxOf(page, '.lo-hud .lo-help-trigger');
    const env = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, docH: document.documentElement.scrollHeight }));
    evidence.command = {
      cssViewport: [env.w, env.h], dpr: env.dpr, docH: env.docH,
      headerH: g.header!.height, hudTop: hud!.top, hudH: hud!.height, systemsH: systems!.height, systemsW: systems!.width,
      workspaceTop: layout!.top, gapBelowHud: layout!.top - hud!.bottom, workspaceH: layout!.height,
      helpTarget: { w: trigger!.width, h: trigger!.height }, phase: g.phase, events: g.events,
    };
    expect([env.w, env.h], `${TAG}: the owner CSS viewport`).toEqual([OWNER.width, OWNER.height]);
    expect(env.dpr, `${TAG}: the owner device scale (2048 physical = 1536 CSS)`).toBeCloseTo(DPR, 6);
    expect(g.header!.height, `${TAG}: header compacted`).toBeLessThanOrEqual(72);
    expect(hud!.height, `${TAG}: HUD compacted`).toBeLessThanOrEqual(120);
    expect(systems!.height, `${TAG}: systems strip single row`).toBeLessThanOrEqual(76);
    expect(env.docH, `${TAG}: shell locked at the owner dimensions (no page scroll)`).toBeLessThanOrEqual(OWNER.height + 2);
    expect(layout!.height, `${TAG}: workspace dominant`).toBeGreaterThanOrEqual(OWNER.height * 0.47);
    expect(layout!.height, `${TAG}: workspace > 3x HUD`).toBeGreaterThan(hud!.height * 3);
    expect(trigger!.width, `${TAG}: help target keeps the Help 28 size`).toBeGreaterThanOrEqual(40);
    expect(trigger!.top >= systems!.top - 1 && trigger!.bottom <= systems!.bottom + 1 && trigger!.right <= systems!.right + 1, `${TAG}: whole help target inside the clipping strip`).toBe(true);
    // hand complete without any scroll; roster and log reachable
    const panel = await page.locator('.main > .panel').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
    expect(panel.sh, `${TAG}: hand content fits the panel without scrolling (sh ${panel.sh} vs ch ${panel.ch})`).toBeLessThanOrEqual(panel.ch + 2);
    const tiles = page.locator('[data-pane="hand"] .hand-tile');
    expect(await tiles.count(), `${TAG}: opening hand rendered`).toBeGreaterThanOrEqual(1);
    for (const t of await tiles.all()) {
      const inside = await t.evaluate((el) => { const r = el.getBoundingClientRect(); const p = el.closest('.main > .panel')!.getBoundingClientRect(); return r.top >= p.top - 1 && r.bottom <= p.bottom + 1; });
      expect(inside, `${TAG}: tile fully visible through the clipping panel`).toBe(true);
    }
    evidence.hand = { tiles: await tiles.count(), panelSH: panel.sh, panelCH: panel.ch };
    const roster = await page.evaluate(() => {
      const rail = document.querySelector('.rail')!.getBoundingClientRect();
      const players = [...document.querySelectorAll('.rail .player')].map((p) => p.getBoundingClientRect());
      return { allVisible: players.every((r) => r.top >= rail.top - 1 && r.bottom <= rail.bottom + 1), n: players.length };
    });
    expect(roster.n, `${TAG}: 4 captains in the solo match`).toBe(4);
    expect(roster.allVisible, `${TAG}: 4-captain roster fully visible without scrolling`).toBe(true);
    const log = await measure(page, '.logpanel .lo-log-scroll');
    expect(log!.visible && log!.hit, `${TAG}: flight log visible + hit-testable`).toBe(true);
    const endBtn = await measure(page, '[data-dock="end"]');
    expect(endBtn!.visible && endBtn!.hit, `${TAG}: End-turn action visible + hit-testable`).toBe(true);


    // 2. INSPECTION — deliberate navigation into a card, capture before any scroll
    let inspected = -1;
    for (let i = 0; i < await tiles.count(); i++) {
      await tiles.nth(i).click();
      await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'inspect');
      if (await page.locator('.inspect-actions .lo-btn:not([disabled])').count() > 0) { inspected = i; break; }
      await page.locator('[data-inspect-back]').click();
      await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'hand');
    }
    expect(inspected, `${TAG}: some opening-hand tile carries a legal command`).toBeGreaterThanOrEqual(0);
    const face = await page.evaluate(() => { const img = document.querySelector('.inspect-face') as HTMLImageElement; const r = img.getBoundingClientRect(); return { w: r.width, h: r.height, ratio: r.width / r.height, natW: img.naturalWidth }; });
    expect(face.natW, 'artwork loaded').toBeGreaterThan(0);
    expect(face.ratio, `${TAG}: inspection box IS 5:7`).toBeGreaterThanOrEqual(0.70);
    expect(face.ratio).toBeLessThanOrEqual(0.73);
    const back = await measure(page, '[data-inspect-back]');
    const primary = await measure(page, '.inspect-actions .lo-btn:not([disabled])');
    expect(back!.visible && back!.hit, `${TAG}: Back visible + hit-testable`).toBe(true);
    expect(primary!.visible && primary!.hit, `${TAG}: primary legal action fully visible + hit-testable`).toBe(true);
    await shot('inspect');
    evidence.inspect = { tile: inspected, faceW: face.w, faceH: face.h, ratio: face.ratio, primaryRect: primary!.rect, backRect: back!.rect };
    const tileId = await tiles.nth(inspected).getAttribute('data-card-id');
    await page.locator('[data-inspect-back]').click();
    await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'hand');
    expect(await page.evaluate((id) => (document.activeElement as HTMLElement)?.getAttribute?.('data-card-id') === id, tileId), `${TAG}: focus returns to the inspected tile`).toBe(true);

    // 3. Deliberate navigation: the D-023 Briefing reference stays reachable
    await page.locator('[data-action="briefing"]').click();
    await expect(page.locator('dialog.lo-reference[open]')).toBeVisible({ timeout: 5_000 });
    await shot('briefing');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.lo-reference[open]'), 'Briefing closes on Escape').toHaveCount(0);
    evidence.briefing = { opened: true, closedOnEscape: true };

    // 4. LIVE REACTION — real engine, bounded hunt; capture BEFORE any resolution
    const t0 = Date.now();
    let open = false;
    let restarts = 0;
    let eliminatedRestarts = 0;
    // the local captain is seat 0 = the first roster row; elimination is carried
    // by the .dead row (GameView). An eliminated captain gets no ordinary
    // reaction (empty hand) and the dock never becomes ours again.
    const localDead = () => page.locator('.players .player').first().evaluate((el) => el.classList.contains('dead')).catch(() => false);
    const reactionOpen = () => page.locator('.lo-reaction [data-action="PASS"]').first().isVisible().catch(() => false) || page.locator('.lo-reaction [data-action="OVERRIDE"]').first().isVisible().catch(() => false);
    while (Date.now() - t0 < REACTION_BUDGET_MS) {
      if (await reactionOpen()) { open = true; break; }
      if (await restartIfGameOver(page, OWNER)) { restarts++; continue; }
      if (await localDead()) { await startSolo(page, OWNER); eliminatedRestarts++; continue; } // run 5: spun on a dead dock
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await clearTurnOverlays(page);
      try { await page.locator('[data-dock="end"]:not([disabled])').click({ timeout: 2500 }); } catch { /* racing blocker */ }
      await page.waitForTimeout(300);
    }
    test.info().annotations.push({ type: 'hunt', description: `reaction reached after ${Math.round((Date.now() - t0) / 1000)}s; rally restarts - verified game_over: ${restarts}, local captain eliminated: ${eliminatedRestarts}` });
    expect(open, `${TAG}: a live reaction reached the local captain`).toBe(true);
    await clearTurnOverlays(page);
    await expect(page.locator('.lo-overlays'), 'no private reveal stacked over the live reaction at measurement time').toHaveCount(0);
    expect(await reactionOpen(), 'the live reaction survived the reveal dismissal').toBe(true);
    await shot('reaction');

    const rgeo = await page.evaluate(() => {
      const box = (s: string) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, h: r.height }; };
      return { rows: getComputedStyle(document.querySelector('.table.r1')!).gridTemplateRows.split(' ').length, main: box('.main'), reaction: box('.lo-reaction'), rail: box('.rail'), log: box('.logpanel'), layout: box('.layout') };
    });
    expect(rgeo.rows, 'no separate reaction grid row — table keeps 3 tracks').toBe(3);
    expect(rgeo.reaction.l >= rgeo.main.l - 1 && rgeo.reaction.r <= rgeo.main.r + 1, 'the reaction renders INSIDE the center column').toBe(true);
    expect(rgeo.rail.w > 100 && rgeo.log.w > 100, 'captain roster AND flight log columns stay rendered').toBe(true);
    const head = await measure(page, '.lo-reaction .rx-head');
    const outcome = await measure(page, '.lo-reaction .rx-outcome');
    expect(head!.visible, `${TAG}: event identity fully visible`).toBe(true);
    expect(outcome!.visible, `${TAG}: provisional outcome fully visible`).toBe(true);
    const ctl = await measure(page, '.lo-reaction [data-action="PASS"], .lo-reaction [data-action="OVERRIDE"]');
    expect(ctl!.visible && ctl!.hit, `${TAG}: primary response control visible + takes the click`).toBe(true);
    expect(await page.locator('.lo-dock').evaluate((el) => getComputedStyle(el).display === 'none' || el.getBoundingClientRect().height === 0), 'no disabled End-Turn row during the reaction').toBe(true);
    evidence.reaction = { rows: rgeo.rows, layoutH: rgeo.layout.h, headRect: head!.rect, outcomeRect: outcome!.rect, controlRect: ctl!.rect };
    // deliberate navigation: the authorized hand while deciding — controls stay pinned
    const toggle = page.locator('.lo-reaction [data-action="HAND"]');
    if (await toggle.isVisible().catch(() => false)) {
      await toggle.click();
      await expect(page.locator('.lo-reaction .rx-hand')).toBeVisible();
      const ctl2 = await measure(page, '.lo-reaction [data-action="PASS"], .lo-reaction [data-action="OVERRIDE"]');
      const head2 = await measure(page, '.lo-reaction .rx-head');
      expect(ctl2!.visible && head2!.visible, `${TAG}: controls + event identity stay visible over the secondary hand`).toBe(true);
      // owner-viewport finding (run 4): the hand band squeezed the event body to a
      // ~30px window and the verdict fell below the fold - the verdict itself is
      // now measured through the clipping ancestor (rx-scroll), not just the box.
      const verdict2 = await measure(page, '.lo-reaction .rx-outcome h2');
      expect(verdict2!.visible, `${TAG}: provisional-outcome verdict stays visible over the secondary hand (no loss of event context)`).toBe(true);
      const bands = await page.evaluate(() => {
        const h = (s: string) => document.querySelector(s)!.getBoundingClientRect().height;
        const sc = document.querySelector('.lo-reaction .rx-scroll')!;
        return { reactionH: h('.lo-reaction'), scrollClientH: sc.clientHeight, scrollContentH: sc.scrollHeight, scrollTop: Math.round(sc.scrollTop), localH: h('.lo-reaction .rx-local'), handBandH: h('.lo-reaction .rx-hand') };
      });
      // deterministic floor (r1-shell.css: the event body keeps >=120px while the
      // hand is open at >=700px viewport height) - independent of which random
      // reaction the hunt found.
      expect(bands.scrollClientH, `${TAG}: event body keeps its floor under the open hand`).toBeGreaterThanOrEqual(119);
      await shot('reaction-hand');
      // A/B on the SAME live reaction: the pre-fix rule (hand band flex:none, no
      // floor) re-applied through a same-specificity override, measured, removed.
      // Recorded, not asserted - a short-chrome reaction can survive the old rule
      // too (run 4's did not: ~30px window, verdict below the fold).
      const preFix = await page.addStyleTag({ content: '.r1 .lo-reaction .rx-hand{flex:none}.r1 .lo-reaction:has(> .rx-hand) .rx-scroll{min-height:0}' });
      const verdictOld = await measure(page, '.lo-reaction .rx-outcome h2');
      const scrollOldH = await page.locator('.lo-reaction .rx-scroll').evaluate((el) => el.clientHeight);
      await preFix.evaluate((el) => (el as HTMLStyleElement).remove());
      evidence.reactionHand = { offered: true, controlRect: ctl2!.rect, headRect: head2!.rect, verdictRect: verdict2!.rect, ...bands, preFixRule: { verdictVisible: verdictOld!.visible, scrollClientH: scrollOldH } };
      await toggle.click();
      await expect(page.locator('.lo-reaction .rx-hand')).toHaveCount(0);
    } else {
      // honest record: this reaction offered no authorized hand (nothing to toggle)
      evidence.reactionHand = { offered: false, note: 'no authorized hand offered for this reaction' };
    }
    // resolve with the real command — legality/callbacks untouched
    const passBtn = page.locator('.lo-reaction [data-action="PASS"]').first();
    if (await passBtn.isVisible().catch(() => false)) await passBtn.click();
    else await page.locator('.lo-reaction [data-action="OVERRIDE"]').first().click();
    // The resolved reaction may ELIMINATE the local captain (run 5: Mercury went
    // derelict - no further command turn exists, the dock can never come back).
    // Record the real terminal state instead of waiting for a turn that will
    // not come (D-053: verify actual terminal states).
    let afterResolve: 'dock-restored' | 'local-captain-eliminated' = 'dock-restored';
    const tEnd = Date.now();
    while (Date.now() - tEnd < 45_000) {
      if (await localDead()) { afterResolve = 'local-captain-eliminated'; break; }
      if (await page.locator('[data-dock="end"]:not([disabled])').isVisible().catch(() => false)) break;
      await passReactionIfAny(page); // run 6: a FOLLOW-UP reaction was pending for the local captain
      await resolveChoiceIfAny(page);
      await resolveRuptureIfAny(page);
      await clearTurnOverlays(page);
      await page.waitForTimeout(300);
    }
    const dockEnabled = await page.locator('[data-dock="end"]').isEnabled().catch(() => false);
    expect(afterResolve === 'local-captain-eliminated' || dockEnabled, `${TAG}: dock restored after the reaction (or the reaction eliminated the local captain)`).toBe(true);
    evidence.afterResolve = { state: afterResolve, dockEnabled, seconds: Math.round((Date.now() - tEnd) / 1000) };
    expect(errors, 'no page errors during the owner-desktop flow').toEqual([]);
    evidence.pageErrors = errors;
    writeFileSync(`e2e/.evidence/r1-w08b-owner-${TAG}.json`, JSON.stringify(evidence, null, 2));
    await ctx.close();
  });
});
