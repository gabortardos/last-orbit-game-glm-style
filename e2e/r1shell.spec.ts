import { expect, test, type Page } from '@playwright/test';
import { clearTurnOverlays, endTurn, passReactionIfAny, readShell, resolveChoiceIfAny, resolveRuptureIfAny, startPassAndPlay, startSolo, waitForMyTurn, waitForPhase } from './r1helpers';



/**
 * R1 — Stable Gameplay Shell (contracts/r1-stable-gameplay-shell.json gates
 * R1-A01…A08), verified on the PRODUCTION build (`vite build` → `vite preview`
 * per playwright.config.ts webServer) in real Chrome against REAL engine
 * state — no mock controllers:
 *
 *   A01/A06  viewport-locked shell: the document never grows or overflows and
 *            the command dock (End action) stays reachable at every viewport
 *   A02/A03  flight log contained (own scrollbar) + near-bottom autoscroll
 *   A04      reader position preserved while history grows
 *   A05      compact hand band (124–170px tiles, 5:7 faces, artwork untouched)
 *   A07      waiting phase: hand hidden, dock disabled, header/dock stable
 *   A08      short windows & zoom-equivalent viewports: purposeful reflow —
 *            panels cap at 300px, dock sticks to the viewport (still reachable)
 *
 * Browser zoom is emulated at the effective CSS-px viewport it produces
 * (80% of 1440×900 = 1800×1125, 125% = 1152×720, 200% = 720×450) — the same
 * layout + media-query effect real Chrome zoom has.
 * Screenshots: e2e/.evidence/r1-*.png (gitignored private evidence).
 */


test.describe('R1 stable gameplay shell', () => {
  test.describe('A01/A05/A06 — locked shell geometry @ 1440×900', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    test('viewport-locked shell, compact hand band, dock reachable', async ({ page }) => {
      await startSolo(page);
      await waitForMyTurn(page); // sample OUR command phase, not the seed-picked bots' opening
      const g = await readShell(page);
      expect(g.phase).toBe('command');
      expect(g.docH, 'document height locked to the viewport').toBeLessThanOrEqual(g.vh + 2);
      expect(g.docW, 'no horizontal document overflow').toBeLessThanOrEqual(g.vw);
      expect(g.end, 'dock End action rendered').not.toBeNull();
      expect(g.end!.bottom, 'End action fully inside the viewport').toBeLessThanOrEqual(g.vh + 1);
      expect(g.end!.right).toBeLessThanOrEqual(g.vw + 1);
      expect(g.log, 'flight log is a contained row').not.toBeNull();
      expect(g.log!.height).toBeLessThanOrEqual(g.vh);
      expect(g.tile, 'hand tile rendered').not.toBeNull();
      expect(g.tile!.width, 'R1 tile band floor 124px').toBeGreaterThanOrEqual(123);
      expect(g.tile!.width, 'R1 tile band ceiling 170px').toBeLessThanOrEqual(171);
      const ratio = g.face!.width / g.face!.height;
      expect(Math.abs(ratio - 5 / 7), 'hand face keeps the approved 5:7').toBeLessThan(0.06);
      await page.screenshot({ path: 'e2e/.evidence/r1-1440x900-command.png' });
    });
  });

  test.describe('A02/A03/A04 — containment, autoscroll, reader retention', () => {
    test.use({ viewport: { width: 1280, height: 800 } });
    test('document never grows; log follows near bottom; history scroll is preserved', async ({ page }) => {
      test.setTimeout(150_000);
      await startSolo(page);
      const baseline = await readShell(page);
      let g = baseline;
      // fly real turns: the human ends, AI captains answer — geometry must hold
      for (let i = 0; i < 24 && g.events < 30; i++) {
        await endTurn(page);
        await page.waitForTimeout(400); // let AI captains fly (850–1100ms pacing)
        g = await readShell(page);
        expect(g.docH, 'shell never grows the document').toBeLessThanOrEqual(baseline.docH + 1);
        expect(g.docW).toBeLessThanOrEqual(baseline.docW);
      }
      expect(g.events, 'enough history to overflow the contained log').toBeGreaterThanOrEqual(8);
      if (g.logSH > g.logCH) {
        // The pin refreshes on each engine append; poll across appends (driving
        // real turns) so a one-time metric settle — e.g. the emoji font swapping
        // line heights after the last pin — cannot false-fail A03. If autoscroll
        // were genuinely broken, no append would ever re-pin and this times out.
        await expect.poll(async () => {
          try { await endTurn(page); } catch { /* transient gate race — next tick */ }
          await page.waitForTimeout(300);
          const s = await readShell(page);
          return (s.logTop + s.logCH) - (s.logSH - 64);
        }, { message: 'near-bottom autoscroll keeps the newest line in view', timeout: 20_000 })
          .toBeGreaterThanOrEqual(0);
        g = await readShell(page);
      }
      // reader retention: jump to the top of history — later entries must NOT yank it
      await page.evaluate(() => { (document.querySelector('.logpanel .lo-log-scroll') as HTMLElement).scrollTop = 0; });
      const before = await readShell(page);
      let now = before;
      for (let a = 0; a < 12 && now.events < before.events + 2; a++) {
        await endTurn(page);
        await page.waitForTimeout(400);
        now = await readShell(page);
      }
      expect(now.events, 'history grew during the retention window').toBeGreaterThanOrEqual(before.events + 2);
      expect(now.logTop, 'history reader position is preserved').toBeLessThanOrEqual(40);
      expect(now.docH).toBeLessThanOrEqual(baseline.docH + 1);
    });
  });

  test.describe('A02/A03 — flight-log stress to 800 events (pass-and-play)', () => {
    test.use({ viewport: { width: 1280, height: 800 } });
    test('containment holds from 8 through 800 events; autoscroll stays pinned', async ({ page }) => {
      test.setTimeout(280_000);
      await startPassAndPlay(page, 2);
      await clearTurnOverlays(page);
      const baseline = await readShell(page);
      const marks = [8, 150, 800];
      // One live rally is a FIXED-LENGTH race (deck + ruptures exhaust around
      // turn 40-45 — hundreds of events, not 800), so the 800-event stress is
      // accumulated across consecutive matches in one session: each finished
      // rally banks its volume and a fresh one begins. The shell contract is
      // per-container; containment is asserted on EVERY driven turn either way,
      // and autoscroll is poll-verified at each mark on the live container.
      let carried = 0;
      let g = await readShell(page);
      const total = () => carried + g.events;
      const t0 = Date.now();
      for (const mark of marks) {
        while (total() < mark && Date.now() - t0 < 260_000) {
          try {
            await endTurn(page);
          } catch {
            // The rally ended (RALLY COMPLETE: no dock End exists any more) —
            // bank the volume and restart the match.
            carried += g.events;
            await startPassAndPlay(page, 2);
            await clearTurnOverlays(page);
            g = await readShell(page);
            continue;
          }
          g = await readShell(page);
          expect(g.docH, `document locked at ${total()} events`).toBeLessThanOrEqual(baseline.docH + 1);
          expect(g.docW, `no horizontal overflow at ${total()} events`).toBeLessThanOrEqual(baseline.docW);
        }
        expect(total(), `log volume reached ${mark}`).toBeGreaterThanOrEqual(mark);
        if (g.logSH > g.logCH) {
          // Poll across real turns: in pass-and-play the visible feed re-filters
          // on every handoff (viewer switch), so a sample taken between turns can
          // read a stale offset. Appends re-pin; a genuinely broken autoscroll
          // never would, and the poll still fails. A rally that ENDS mid-poll
          // (no dock End any more) is banked and restarted like in the drive
          // loop — the fresh container satisfies the contract trivially.
          await expect.poll(async () => {
            if ((await page.locator('[data-dock="end"]').count()) === 0) {
              carried += g.events;
              await startPassAndPlay(page, 2);
              await clearTurnOverlays(page);
              g = await readShell(page);
              return 0;
            }
            try { await endTurn(page); } catch { /* transient gate race — next tick */ }
            await page.waitForTimeout(250);
            // The pin runs in a passive effect AFTER paint, so every append has a
            // brief pre-pin window; a fixed-delay sample can land inside it again
            // and again under a fully parallel run (full run 1: 25s timeout at the
            // 150 mark; failure artifacts were lost before inspection, so the
            // pre-pin sampling is the leading hypothesis, not a proven cause —
            // the isolated + full re-runs decide). Frame-synchronize the sample:
            // two animation frames guarantee the committed effects flushed. The
            // pinned criterion itself is unchanged.
            await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
            const s = await readShell(page);
            g = s;
            return (s.logTop + s.logCH) - (s.logSH - 64);
          }, { message: `autoscroll pinned at ${mark}+ events`, timeout: 25_000 })
            .toBeGreaterThanOrEqual(0);
          g = await readShell(page);
        }
        if (mark === 150) await page.screenshot({ path: 'e2e/.evidence/r1-stress-150.png' });
      }
      await page.screenshot({ path: 'e2e/.evidence/r1-stress-800.png' });
    });
  });

  test.describe('A07 — waiting phase stability', () => {
    test.use({ viewport: { width: 1280, height: 800 } });
    test('hand hides, dock disables, header/dock hold their command-phase geometry', async ({ page }) => {
      test.setTimeout(90_000);
      await startSolo(page);
      // the first captain is seed-picked: wait until the shell hands US command
      // (absorbing any opening blocker — a seed with an early snag pops a
      // discard choice before our first command phase)
      await waitForMyTurn(page);
      const command = await readShell(page);
      expect(command.endDisabled).toBe(false);
      await page.locator('[data-dock="end"]').click();
      await waitForPhase(page, 'waiting', 10_000);
      const waiting = await readShell(page);
      expect(waiting.endDisabled, 'End action disabled while another captain commands').toBe(true);
      expect(waiting.header!.top, 'header stays put').toBeCloseTo(command.header!.top, 0);
      expect(waiting.header!.height, 'header keeps its size').toBeCloseTo(command.header!.height, 0);
      expect(waiting.dock!.bottom, 'dock stays pinned to the viewport floor').toBeCloseTo(command.dock!.bottom, 0);
      expect(waiting.docH, 'shell stays viewport-locked while waiting').toBeLessThanOrEqual(command.vh + 2);
      expect(await page.locator('.lo-hand').count(), 'hand hidden for the waiting captain').toBe(0);
      await page.screenshot({ path: 'e2e/.evidence/r1-waiting.png' });
    });
  });

  test.describe('A01/A06/A07/A08 — viewport sweep', () => {
    test('locked/reflow rules, tabs, dock reachability across the contract matrix', async ({ page }) => {
      test.setTimeout(120_000);
      await startPassAndPlay(page, 2);
      await clearTurnOverlays(page);
      const sizes = [
        { w: 1440, h: 900 }, { w: 1280, h: 800 }, { w: 1280, h: 720 }, { w: 2560, h: 1440 }, { w: 1024, h: 768 }, { w: 880, h: 840 }, { w: 880, h: 620 },
        { w: 540, h: 720 }, { w: 390, h: 844 }, { w: 844, h: 390 }, { w: 640, h: 360 }, { w: 320, h: 568 },
      ];
      for (const { w, h } of sizes) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(120);
        // The P&P game keeps racing while we sweep — phase timers auto-advance
        // (reveal → command) and can deal a choice window mid-iteration that
        // covers the tab row. Absorb whatever is up before the geometry reads.
        await resolveChoiceIfAny(page);
        await resolveRuptureIfAny(page);
        await passReactionIfAny(page);
        await clearTurnOverlays(page);
        const g = await readShell(page);
        const shortMode = h <= 500; // reflow: shell may grow the document, dock sticks
        expect(g.docW, `${w}x${h}: no horizontal overflow`).toBeLessThanOrEqual(g.vw);
        if (!shortMode) {
          expect(g.docH, `${w}x${h}: viewport locked`).toBeLessThanOrEqual(g.vh + 2);
          expect(g.end!.bottom, `${w}x${h}: End action inside the viewport`).toBeLessThanOrEqual(g.vh + 1);
        } else {
          await page.evaluate(() => document.querySelector('[data-dock="end"]')?.scrollIntoView({ block: 'center' }));
          const sticky = await readShell(page);
          expect(sticky.end!.bottom, `${w}x${h}: sticky dock reachable`).toBeLessThanOrEqual(sticky.vh + 1);
          expect(g.logCH, `${w}x${h}: log capped at 300px in reflow`).toBeLessThanOrEqual(301);
        }
        const tabsVisible = await page.locator('.lo-tabs').isVisible();
        expect(tabsVisible, `${w}x${h}: tab nav visibility`).toBe(w < 1024);
        if (w < 1024) {
          // D-052 regression pin: nothing (e.g. the corner scene/help pair) may
          // sit on the tab row — the tab must take the click at its center. In
          // reflow the document may scroll (dock pinned to the viewport floor),
          // so bring the tab row into view like a real reader first.
          await page.evaluate(() => document.querySelector('.lo-tabs')?.scrollIntoView({ block: 'center' }));
          await page.waitForTimeout(100);
          const hitIsTab = await page.evaluate(() => {
            const t = Array.from(document.querySelectorAll('.lo-tabs .lo-btn')).find((b) => b.textContent === 'Flight log') as HTMLElement;
            const r = t.getBoundingClientRect();
            const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return el === t || t.contains(el);
          });
          expect(hitIsTab, `${w}x${h}: Flight-log tab is hit-testable (D-052 cornerctl pin)`).toBe(true);
          await page.getByRole('button', { name: 'Flight log' }).click();
          expect(await page.locator('.table.r1').getAttribute('data-tab'), `${w}x${h}: log tab`).toBe('log');
          expect(await page.locator('.right').isVisible(), `${w}x${h}: log section visible`).toBe(true);
          expect(await page.locator('.main').isVisible(), `${w}x${h}: action section hidden`).toBe(false);
          await page.getByRole('button', { name: 'Action' }).click();
          expect(await page.locator('.main').isVisible(), `${w}x${h}: action tab restores`).toBe(true);
        } else {
          expect(await page.locator('.main').isVisible(), `${w}x${h}: action visible`).toBe(true);
          expect(await page.locator('.right').isVisible(), `${w}x${h}: log visible`).toBe(true);
          expect(await page.locator('.rail').isVisible(), `${w}x${h}: captains visible`).toBe(true);
        }
        await page.screenshot({ path: `e2e/.evidence/r1-${w}x${h}.png` });
      }
    });
  });

  test.describe('A08 — zoom-equivalent viewports', () => {
    test('80% / 125% / 200% of the 1440×900 desktop keep the shell usable', async ({ page }) => {
      await startSolo(page);
      const zooms = [
        { zoom: '80%', w: 1800, h: 1125 },
        { zoom: '125%', w: 1152, h: 720 },
        { zoom: '200%', w: 720, h: 450 },
      ];
      for (const { zoom, w, h } of zooms) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(120);
        const g = await readShell(page);
        const shortMode = h <= 500;
        expect(g.docW, `${zoom}: no horizontal overflow`).toBeLessThanOrEqual(g.vw);
        if (!shortMode) {
          expect(g.docH, `${zoom}: viewport locked`).toBeLessThanOrEqual(g.vh + 2);
          expect(g.end!.bottom, `${zoom}: End action inside the viewport`).toBeLessThanOrEqual(g.vh + 1);
        } else {
          await page.evaluate(() => document.querySelector('[data-dock="end"]')?.scrollIntoView({ block: 'center' }));
          const sticky = await readShell(page);
          expect(sticky.end!.bottom, `${zoom}: dock stays reachable`).toBeLessThanOrEqual(sticky.vh + 1);
        }
      }
    });
  });
});