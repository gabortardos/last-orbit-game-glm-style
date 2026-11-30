import { expect, test, type Page } from '@playwright/test';

/**
 * QA-V-079 — main-menu geometry regression (browser-level, real Chrome).
 *
 * Defect (2026-11-30): v1.css hero rules used descendant scopes (.v1 .hero …)
 * while the menu root is ONE element ("screen hero v1 lo-controls") — nothing
 * matched, the Brand013 wordmark rendered at intrinsic 2172×724, cropped past
 * the viewport, with broken background coverage and displaced controls.
 *
 * These tests assert actual rendered geometry (bounding boxes, computed
 * styles, document overflow) — NOT markup strings — at the full width matrix,
 * plus short-height landscape, control interactions, the adjacent table
 * configuration screen, and reduced motion.
 */

const WORDMARK_RATIO = 2172 / 724; // Brand013 intrinsic 2172×724 (import-log #6)
const MAX_COPY_WIDTH = 520; // Menu 12 title-width contract (GAME adaptation, session 25)

const WIDTH_MATRIX = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 540, height: 720 },
  { width: 880, height: 720 },
  { width: 1440, height: 900 },
];

const SHORT_LANDSCAPE = [
  { width: 880, height: 620 }, // ≤700px height + ≥601px width → 135px wordmark cap
  { width: 1440, height: 660 },
];

/** Load the menu with the first-visit briefing gate dismissed. */
async function loadMenu(page: Page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('lastorbit-briefed', '1'); } catch { /* private mode */ }
  });
  await page.goto('/');
  await page.waitForSelector('.v1.hero');
  await page.waitForFunction(() => {
    const img = document.querySelector('h1.hero-title img') as HTMLImageElement | null;
    return !!img && img.complete && img.naturalWidth > 0;
  });
}

/** Read the actual rendered menu geometry in one pass. */
async function readMenuGeometry(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    const img = document.querySelector('h1.hero-title img') as HTMLImageElement;
    const header = document.querySelector('header.lo-nav-shell') as HTMLElement;
    const root = document.querySelector('.v1.hero') as HTMLElement;
    const before = getComputedStyle(root, '::before');
    const copy = document.querySelector('.hero-copy') as HTMLElement;
    const modes = Array.from(document.querySelectorAll('.modes .mode')) as HTMLElement[];
    return {
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      img: {
        ...box(img),
        display: getComputedStyle(img).display,
        objectFit: getComputedStyle(img).objectFit,
      },
      header: box(header),
      root: {
        ...box(root),
        beforePosition: before.position,
        bgHasPlate: before.backgroundImage.includes('LO-UI-MENU-BG-002'),
      },
      copy: box(copy),
      modes: modes.map(box),
    };
  });
}

test.describe('QA-V-079 menu geometry', () => {
  for (const vp of [...WIDTH_MATRIX, ...SHORT_LANDSCAPE]) {
    const shortDesktop = vp.height <= 700 && vp.width >= 601;
    test.describe(`@ ${vp.width}x${vp.height}`, () => {
      test.use({ viewport: vp });

      test('wordmark contained, plate and header full-width, no horizontal overflow', async ({ page }) => {
        await loadMenu(page);
        const g = await readMenuGeometry(page);
        const cap = shortDesktop ? 135 : 200; // master menu.css contract (max-height gates)

        // 1 · no unintended horizontal overflow anywhere
        expect(g.scrollW, 'document scrollWidth must not exceed the viewport').toBeLessThanOrEqual(g.innerW);

        // 2 · the wordmark is contained and never cropped
        expect(g.img.display, 'wordmark must be display:block (containment adaptation)').toBe('block');
        expect(g.img.objectFit).toBe('contain');
        expect(g.img.w).toBeGreaterThan(0);
        expect(g.img.w).toBeLessThanOrEqual(Math.min(MAX_COPY_WIDTH, vp.width) + 0.5);
        expect(g.img.h, `wordmark height must respect the ${cap}px cap`).toBeLessThanOrEqual(cap + 0.5);
        expect(g.img.x).toBeGreaterThanOrEqual(-0.5);
        expect(g.img.right, 'wordmark right edge must be inside the viewport').toBeLessThanOrEqual(g.innerW + 0.5);
        // proportions stay correct whenever the height cap is not engaged
        if (g.img.h < cap - 1) {
          expect(Math.abs(g.img.w / g.img.h - WORDMARK_RATIO)).toBeLessThan(0.02);
        }

        // 3 · header + background plate cover the full viewport width
        expect(g.header.x).toBeLessThanOrEqual(0.5);
        expect(Math.abs(g.header.w - g.innerW)).toBeLessThanOrEqual(0.5);
        expect(g.root.w).toBeGreaterThanOrEqual(g.innerW - 0.5);
        expect(g.root.h, 'menu plate covers the viewport height').toBeGreaterThanOrEqual(g.innerH - 1);
        expect(g.root.beforePosition).toBe('absolute');
        expect(g.root.bgHasPlate, 'Menu12 solar plate must be on .v1.hero::before').toBe(true);

        // 4 · hero copy obeys the 520px contract; all three mode controls present
        expect(g.copy.w).toBeLessThanOrEqual(MAX_COPY_WIDTH + 0.5);
        expect(g.modes.length).toBe(3);
        for (const m of g.modes) {
          expect(m.w).toBeGreaterThan(0);
          expect(m.x).toBeGreaterThanOrEqual(-0.5);
          expect(m.right, 'mode control must not exceed the viewport').toBeLessThanOrEqual(g.innerW + 0.5);
        }

        await page.screenshot({ path: `e2e/.evidence/menu-${vp.width}x${vp.height}.png` });
      });
    });
  }
  test.describe('menu controls + adjacent screens @ desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('briefing gate, header utilities, sound toggle and mode navigation all work', async ({ page }) => {
      await page.goto('/'); // first visit → the briefing gate is visible
      await page.waitForSelector('.v1.hero');
      // Stage 7 (D-051): the authorized Reference 32 dialog replaced the old briefing modal
      const briefing = page.locator('dialog.lo-reference[open][data-view="briefing"]');
      await expect(briefing).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(briefing).toBeHidden();
      // Stage 7: closing the gate marks the captain briefed — a reload must not re-gate
      await page.reload();
      await page.waitForSelector('.v1.hero');
      await expect(briefing).toBeHidden();

      // sound toggle flips its pressed state
      const sound = page.locator('[data-action="sound"]');
      const pressedBefore = await sound.getAttribute('aria-pressed');
      await sound.click();
      expect(await sound.getAttribute('aria-pressed')).not.toBe(pressedBefore);

      // Briefing + Civilizations open from the header and close on Escape
      await page.locator('[data-action="briefing"]').click();
      await expect(briefing).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(briefing).toBeHidden();
      await page.locator('[data-action="civilizations"]').click();
      const civs = page.locator('dialog.lo-reference[open] .r-codex');
      await expect(civs).toBeVisible();
      await page.screenshot({ path: 'e2e/.evidence/menu-1440x900-codex.png' });
      await page.keyboard.press('Escape');
      await expect(civs).toBeHidden();

      // keyboard operation: focus the Solo mode and activate with Enter
      const solo = page.getByRole('button', { name: /Solo vs AI/ });
      await solo.focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('.v1.setup');

      // adjacent table-configuration screen: no overflow, contract surfaces present
      const setup = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      expect(setup.scrollW).toBeLessThanOrEqual(setup.innerW);
      await expect(page.locator('.fleet-grid')).toBeVisible();
      await expect(page.locator('.detail')).toBeVisible();
      await expect(page.locator('button.cta')).toBeVisible();
      await page.screenshot({ path: 'e2e/.evidence/setup-1440x900.png' });

      // header Menu control returns to the hero
      await page.locator('[data-action="menu"]').click();
      await page.waitForSelector('.v1.hero');
    });
  });

  test.describe('menu controls @ mobile', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('pass-and-play reaches table configuration without overflow', async ({ page }) => {
      await loadMenu(page);
      await page.getByRole('button', { name: /Pass-and-play/ }).click();
      await page.waitForSelector('.v1.setup');
      const g = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      expect(g.scrollW).toBeLessThanOrEqual(g.innerW);
      await page.screenshot({ path: 'e2e/.evidence/setup-390x844.png' });
    });
  });

  test.describe('reduced motion @ desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });

    test('the starfield animation is stilled', async ({ page }) => {
      await loadMenu(page);
      const animation = await page.evaluate(
        () => getComputedStyle(document.querySelector('.starfield i') as HTMLElement).animationName,
      );
      expect(animation).toBe('none');
    });
  });
});
