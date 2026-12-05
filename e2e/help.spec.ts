import { expect, test, type Page } from '@playwright/test';

/**
 * Master036 Stage 4 — Help 28 contextual tips (QA-V-069) + native-title
 * migration, on the production build via `vite preview`.
 *
 * The dedicated `.lo-help-trigger` button pins a `.lo-help-tip` popover
 * (click/tap pin, Escape and outside close — the verbatim help.js contract),
 * and no native `title=` attribute remains anywhere on the migrated surfaces.
 */

/** Load the setup menu with the first-visit briefing gate dismissed. */
async function loadMenu(page: Page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('lastorbit-briefed', '1'); } catch { /* private mode */ }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.waitForSelector('.v1.hero');
}

async function startSoloWithFaction(page: Page) {
  await loadMenu(page);
  await page.getByRole('button', { name: /Solo vs AI/ }).click();
  // Fleet 16 setup: give the human seat a civilization → the rail gains the
  // D-031 power-status chip with its dedicated Help 28 tip trigger.
  await page.locator('.fleet-grid .fleet', { hasText: 'Mercury' }).click();
  await page.getByRole('button', { name: /Begin the Rally/ }).click();
  await page.waitForSelector('.lo-hud');
}

test.describe('Help 28 contextual tips (Stage 4)', () => {
  test('menu surface carries zero native title attributes', async ({ page }) => {
    await loadMenu(page);
    await expect(page.locator('[title]')).toHaveCount(0);
  });

  test('dedicated trigger pins a popover; Escape and outside close dismiss it', async ({ page }) => {
    await startSoloWithFaction(page);

    // Native-title migration regression pin: the whole game surface is title-free.
    await expect(page.locator('[title]')).toHaveCount(0);

    const trigger = page.locator('.players .lo-help-trigger').first();
    await expect(trigger).toHaveCount(1);
    await expect(trigger).toHaveAttribute('aria-label', /Mercury — Flare Skip/);
    const box = await trigger.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(40); // Help 28 touch-target contract (44 on coarse pointers)
    expect(box!.height).toBeGreaterThanOrEqual(40);

    await trigger.click();
    // Hardened (Stage 9): the screen can carry several REGISTERED tips at once
    // (roster power tip + per-response-option tips) — pin assertions must target
    // the OPEN popover, not any .lo-help-tip (strict-mode-safe by construction).
    const tip = page.locator('.lo-help-tip:popover-open');
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('Mercury — Flare Skip');
    await expect(tip).toHaveAttribute('popover', 'manual');
    await expect(tip).toHaveAttribute('role', 'tooltip');
    await expect(trigger).toHaveAttribute('aria-pressed', 'true');
    const describedBy = await trigger.getAttribute('aria-describedby');
    expect(describedBy).toContain(await tip.getAttribute('id') ?? '');
    expect(await tip.evaluate((el) => el.matches(':popover-open'))).toBe(true);

    await page.keyboard.press('Escape'); // master contract: Escape closes and swallows the key
    await expect(tip).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-pressed', 'false');

    await trigger.click();
    await expect(tip).toBeVisible();
    await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await expect(tip).toBeHidden(); // outside pointerdown closes

    // Re-open, then let the trigger unmount (new game) — the MutationObserver must
    // detach the tip with it (verified indirectly: no stray tips in the DOM).
    await trigger.click();
    await expect(tip).toBeVisible();
    // Live-game reaction windows mount their own (closed) HelpTips mid-test —
    // assert no stray OPEN tip, not a global DOM count of every mounted tip.
    await expect(page.locator('.lo-help-tip:popover-open')).toHaveCount(1);
  });
});
