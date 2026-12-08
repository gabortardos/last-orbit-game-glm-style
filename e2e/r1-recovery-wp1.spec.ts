import { expect, test, type Locator, type Page } from '@playwright/test';
import { loadMenu, clearTurnOverlays } from './r1helpers';

// Fixed, engine-verified public seeds. No random solo hunts, no state injection,
// no restart-on-assertion, no AI calls. A failure is an actionable failure.
const cases = [
  { seed: 11, draws: 0, hand: ['deflector', 'override', 'requisition', 'tractor', 'containment'], count: 5 },
  { seed: 591436909, draws: 5, hand: ['coolant', 'tractor', 'deflector', 'containment', 'requisition', 'override', 'flyby'], count: 8 },
];
const views = [{ width: 1536, height: 830 }, { width: 1440, height: 900 }, { width: 1280, height: 720 }];

async function visibleThroughClips(el: Locator, hit = false) {
  return el.evaluate((node, checkHit) => {
    const r = node.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) return false;
    for (let p = node.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p), b = p.getBoundingClientRect();
      if (/hidden|auto|scroll|clip/.test(s.overflowY) && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) return false;
      if (/hidden|auto|scroll|clip/.test(s.overflowX) && (r.left < b.left - 1 || r.right > b.right + 1)) return false;
    }
    if (!checkHit) return true;
    const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!target && (target === node || node.contains(target));
  }, hit);
}

// Check the last non-whitespace character, not just a nonempty DOM node.
async function textTailVisible(text: Locator, region: Locator) {
  const box = await region.boundingBox();
  if (!box) return false;
  return text.evaluate((el, b) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last: Text | null = null;
    let node: Node | null;
    while ((node = walker.nextNode())) if (node.textContent?.trim()) last = node as Text;
    if (!last) return false;
    const end = last.data.trimEnd().length;
    const range = document.createRange();
    range.setStart(last, end - 1); range.setEnd(last, end);
    const r = range.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top >= b.y - 1 && r.bottom <= b.y + b.height + 1
      && r.left >= b.x - 1 && r.right <= b.x + b.width + 1
      && r.top >= 0 && r.bottom <= innerHeight + 1;
  }, box);
}

async function readDetails(region: Locator, text: Locator, pinnedControls: Locator, capturePath?: string) {
  await region.focus();
  await expect(region).toBeFocused();
  const maxScroll = await region.evaluate(el => el.scrollHeight - el.clientHeight);
  if (maxScroll > 1) {
    await region.press('End');
    await expect.poll(() => region.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);
  }
  expect(await textTailVisible(text, region), 'the final rules/explanation text is actually readable').toBe(true);
  for (const btn of await pinnedControls.all()) expect(await visibleThroughClips(btn, true)).toBe(true);
  if (capturePath) await region.page().screenshot({ path: capturePath });
  if (maxScroll > 1) {
    await region.press('Home');
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeLessThanOrEqual(1);
  }
}

async function reachReaction(page: Page, view: { width: number; height: number }, c: typeof cases[number]) {
  await loadMenu(page, view);
  await page.getByRole('button', { name: /Pass-and-play/ }).click();
  await page.locator('.v1.setup label.control', { hasText: 'Captains' }).locator('select').selectOption('2');
  for (const box of await page.locator('.v1.setup input[type="checkbox"]').all()) await box.check();
  await page.locator('.seedrow input').fill(String(c.seed));
  await page.getByRole('button', { name: /Begin the Rally/ }).click();
  await expect(page.locator('.table.r1')).toBeVisible();
  for (let i = 0; i < c.draws; i++) {
    await clearTurnOverlays(page);
    await expect(page.locator('.players .player.active strong')).toHaveText(i % 2 ? 'Venus' : 'Mercury');
    await page.locator('[data-dock="end"]').click({ timeout: 5000 });
  }
  await clearTurnOverlays(page);
  await expect(page.locator('.players .player.active strong')).toHaveText('Venus');
  await expect(page.locator('.players .player').first().locator('small')).toContainText(`${c.count} cards`);
  await page.locator('.main .hand-tile[data-card-id="ion_surge"]').click();
  await page.locator('.inspect-actions button', { hasText: /choose a target/ }).click();
  await page.locator('.inspect-picker button', { hasText: /^Mercury\s*\(/ }).click();
  await clearTurnOverlays(page);
  await expect(page.locator('.lo-reaction h1')).toHaveText('Ion Surge');
  await expect(page.locator('.lo-reaction .rx-event')).toContainText('Venus');
  await expect(page.locator('.lo-reaction .rx-event')).toContainText('Mercury');
  await expect(page.locator('.lo-reaction [data-action="PASS"][data-seat="0"]')).toBeVisible();
  await expect(page.locator('.lo-reaction [data-action="HAND"]')).toContainText(`${c.count} cards`);
}

for (const view of views) for (const c of cases) {
  test(`fixed seed ${c.seed}: ${c.count} cards, reaction review ${view.width}x${view.height}`, async ({ page }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await reachReaction(page, view, c);
    const rx = page.locator('.lo-reaction');
    const log = page.locator('.lo-log-scroll');
    const logBefore = await log.innerText();
    const logTop = await log.evaluate(el => el.scrollTop);
    const docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    const controls = rx.locator('.rx-local button');
    const verifyContext = async () => {
      for (const sel of ['.rx-head h1', '.rx-event h2', '.rx-outcome h2', '.rx-stack']) expect(await visibleThroughClips(rx.locator(sel)), sel).toBe(true);
      for (const btn of await controls.all()) expect(await visibleThroughClips(btn, true), (await btn.textContent()) ?? 'response').toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(docHeight);
      expect(await log.innerText()).toBe(logBefore);
      expect(await log.evaluate(el => el.scrollTop)).toBe(logTop);
    };
    await rx.locator('[data-action="HAND"]').click();
    const hand = rx.locator('.rx-hand');
    const tiles = hand.locator('.hand-tile');
    await expect(tiles).toHaveCount(c.hand.length);
    expect(await tiles.evaluateAll(els => els.map(el => el.getAttribute('data-card-id')))).toEqual(c.hand);
    await expect(hand.locator('.hand-count')).toContainText(`${c.count} cards`);
    if (c.count === 8) await expect(tiles.first().locator('.hand-qty')).toHaveText('×2');
    await verifyContext();
    const links = rx.locator('.rx-links button');
    for (const btn of await links.all()) {
      expect(await visibleThroughClips(btn, true)).toBe(true);
      const marker = await page.locator('.review-footer').boundingBox();
      const b = await btn.boundingBox();
      if (marker && b) expect(b.x >= marker.x + marker.width || b.x + b.width <= marker.x || b.y >= marker.y + marker.height || b.y + b.height <= marker.y, 'review marker must not cover utility controls').toBe(true);
    }
    await readDetails(rx.locator('.rx-scroll'), rx.locator('.rx-outcome .rx-muted'), controls, view.width === 1280 && c.count === 8 ? 'e2e/.evidence/r1-readability-outcome-tail.png' : undefined);
    await verifyContext();
    expect(await hand.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    const rail = hand.locator('.hand-rail');
    const next = hand.locator('[data-browse="next"]');
    const prev = hand.locator('[data-browse="prev"]');
    await expect(next).toBeEnabled();
    const rangeBefore = await hand.locator('.hand-range').textContent();
    await next.click();
    expect(await rail.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await expect(hand.locator('.hand-range')).not.toHaveText(rangeBefore ?? '');
    await prev.click();
    expect(await rail.evaluate(el => el.scrollLeft)).toBeLessThanOrEqual(1);
    // Keyboard traverses the actual authorized rail; prove every face is reachable.
    await tiles.first().focus();
    for (let i = 0; i < c.hand.length; i++) {
      if (i) await page.keyboard.press('ArrowRight');
      await expect(tiles.nth(i)).toBeFocused();
      expect(await visibleThroughClips(tiles.nth(i), true)).toBe(true);
    }
    const scrollBefore = await rail.evaluate(el => el.scrollLeft);
    const last = tiles.last();
    await page.keyboard.press('Enter');
    const inspection = hand.locator('.lo-inspection');
    await expect(inspection).toBeVisible();
    await expect(inspection.locator('[data-inspect-back]')).toBeFocused();
    await expect(inspection.locator('.inspect-actions, .inspect-picker')).toHaveCount(0);
    await expect(inspection.locator('.inspect-rules')).not.toBeEmpty();
    const face = inspection.locator('.inspect-face');
    await expect.poll(() => face.evaluate(el => { const img = el as HTMLImageElement; return img.complete && img.naturalWidth > 0; })).toBe(true);
    const ratio = await face.evaluate(el => { const r = el.getBoundingClientRect(); return r.width / r.height; });
    expect(Math.abs(ratio - 5 / 7)).toBeLessThan(0.02);
    expect(await visibleThroughClips(face)).toBe(true);
    await verifyContext();
    await readDetails(inspection.locator('.inspect-copy'), inspection.locator('.inspect-rules'), controls, view.width === 1280 && c.count === 8 ? 'e2e/.evidence/r1-readability-rules-tail.png' : undefined);
    await verifyContext();
    await page.screenshot({ path: `e2e/.evidence/r1-recovery-${c.seed}-${view.width}x${view.height}-inspect.png` });
    await inspection.locator('[data-inspect-back]').click();
    await expect(inspection).toHaveCount(0);
    await expect(last).toBeFocused();
    expect(Math.abs(await rail.evaluate(el => el.scrollLeft) - scrollBefore)).toBeLessThanOrEqual(1);
    await verifyContext();
    await page.screenshot({ path: `e2e/.evidence/r1-recovery-${c.seed}-${view.width}x${view.height}-hand.png` });
    expect(errors).toEqual([]);
  });
}


// WP1 residual: real responsive reflow and a deterministic three-seat response
// chain. Establish the known live reaction at desktop, then resize the same
// state; this tests reflow, not an entire mobile-first setup/playthrough.
const responsiveViews = [
  { width: 880, height: 620 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 844, height: 390 },
  { width: 640, height: 360 },
];

async function reachControl(el: Locator) {
  await el.scrollIntoViewIfNeeded({ timeout: 4000 });
  await expect(el).toBeVisible({ timeout: 4000 });
  const label = await el.evaluate(node => node.getAttribute('aria-label') || node.textContent?.trim() || node.tagName);
  try {
    await expect.poll(() => visibleThroughClips(el, true), { timeout: 4000, message: label + ': control is reachable through clipping ancestors and takes the hit' }).toBe(true);
  } catch (error) {
    console.error('WP1 reachability diagnostic', JSON.stringify(await el.evaluate(node => {
      const rect = (element: Element) => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const ancestors = [];
      for (let p = node.parentElement; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        ancestors.push({ tag: p.tagName, cls: p.className, rect: rect(p), overflowX: s.overflowX, overflowY: s.overflowY, scrollTop: p.scrollTop, scrollHeight: p.scrollHeight, clientHeight: p.clientHeight });
      }
      const r = node.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { rect: rect(node), viewport: [innerWidth, innerHeight], hit: hit?.outerHTML.slice(0, 300), ancestors };
    })));
    throw error;
  }
}

for (const view of responsiveViews) {
  test('WP1 residual responsive ' + view.width + 'x' + view.height + ': browse, inspect and respond', async ({ page }) => {
    test.setTimeout(35_000);
    page.setDefaultTimeout(4000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const c = cases[1];
    await reachReaction(page, views[0], c);
    await page.setViewportSize(view);
    const rx = page.locator('.lo-reaction');
    const toggle = rx.locator('[data-action="HAND"]');
    const pass = rx.locator('[data-action="PASS"][data-seat="0"]');
    const log = page.locator('.lo-log-scroll');
    const logBefore = await log.innerText();
    await reachControl(toggle);
    await toggle.click();
    const hand = rx.locator('.rx-hand');
    const tiles = hand.locator('.hand-tile');
    await expect(tiles).toHaveCount(c.hand.length);
    expect(await tiles.evaluateAll(els => els.map(el => el.getAttribute('data-card-id')))).toEqual(c.hand);
    await expect(hand.locator('.hand-count')).toContainText('8 cards');
    await expect(tiles.first().locator('.hand-qty')).toHaveText('×2');
    // Narrow or short layouts may intentionally scroll vertically, but every
    // individual tile and legal action must be reachable without clipping.
    const next = hand.locator('[data-browse="next"]');
    await reachControl(next);
    await expect(next).toBeEnabled();
    await next.click();
    const rail = hand.locator('.hand-rail');
    expect(await rail.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await reachControl(tiles.first());
    await tiles.first().focus();
    for (let i = 0; i < c.hand.length; i++) {
      if (i) await page.keyboard.press('ArrowRight');
      await expect(tiles.nth(i)).toBeFocused();
      await reachControl(tiles.nth(i));
    }
    await page.screenshot({ path: 'e2e/.evidence/r1-residual-' + view.width + 'x' + view.height + '-hand.png' });
    await page.keyboard.press('Enter');
    const inspection = hand.locator('.lo-inspection');
    const back = inspection.locator('[data-inspect-back]');
    await expect(back).toBeFocused();
    await expect(inspection.locator('.inspect-actions, .inspect-picker')).toHaveCount(0);
    const face = inspection.locator('.inspect-face');
    await expect.poll(() => face.evaluate(el => { const img = el as HTMLImageElement; return img.complete && img.naturalWidth > 0; })).toBe(true);
    await face.scrollIntoViewIfNeeded({ timeout: 4000 });
    expect(await visibleThroughClips(face), 'complete card face is reachable').toBe(true);
    expect(Math.abs(await face.evaluate(el => { const r = el.getBoundingClientRect(); return r.width / r.height; }) - 5 / 7)).toBeLessThan(0.02);
    await page.screenshot({ path: 'e2e/.evidence/r1-residual-' + view.width + 'x' + view.height + '-inspect.png' });
    const copy = inspection.locator('.inspect-copy');
    await copy.scrollIntoViewIfNeeded({ timeout: 4000 });
    await copy.focus();
    if (await copy.evaluate(el => el.scrollHeight > el.clientHeight + 1)) {
      await copy.press('End');
      await expect.poll(() => copy.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);
    }
    expect(await textTailVisible(inspection.locator('.inspect-rules'), copy), 'rules tail reachable').toBe(true);
    await reachControl(back);
    await back.click();
    await expect(inspection).toHaveCount(0);
    await expect(tiles.last()).toBeFocused();
    expect(await log.innerText()).toBe(logBefore);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal document overflow').toBe(true);
    await reachControl(pass);
    await pass.click();
    await clearTurnOverlays(page);
    await expect(rx).toHaveCount(0);
    await expect(page.locator('.players .player.active strong')).toHaveText('Venus');
    await expect(page.locator('.players .player').first().locator('small')).toContainText('7 cards');
    await expect(page.locator('[data-dock="end"]')).toBeEnabled();
    expect(errors).toEqual([]);
  });
}

// Seed 428, three Classic captains, Sun Fury + Derelicts:
// Venus attacks Mercury. Mercury redirects to Earth; Earth overrides.
// The unmodified engine's expected trace ends in command phase, one deflection,
// one cancellation, no forced discard. Verify authorized view changes in the UI.
test('WP1 residual response chain: review belongs to current responder', async ({ page }) => {
  test.setTimeout(35_000);
  page.setDefaultTimeout(4000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadMenu(page, views[0]);
  await page.getByRole('button', { name: /Pass-and-play/ }).click();
  await page.locator('.v1.setup label.control', { hasText: 'Captains' }).locator('select').selectOption('3');
  for (const box of await page.locator('.v1.setup input[type="checkbox"]').all()) await box.check();
  await page.locator('.seedrow input').fill('428');
  await page.getByRole('button', { name: /Begin the Rally/ }).click();
  await expect(page.locator('.table.r1')).toBeVisible();
  await clearTurnOverlays(page);
  await expect(page.locator('.players .player.active strong')).toHaveText('Venus');
  await page.locator('.main .hand-tile[data-card-id="ion_surge"]').click();
  await page.locator('.inspect-actions button', { hasText: /choose a target/ }).click();
  await page.locator('.inspect-picker button', { hasText: /^Mercury\s*\(/ }).click();
  const rx = page.locator('.lo-reaction');
  await expect(rx.locator('h1')).toHaveText('Ion Surge');
  const toggle = rx.locator('[data-action="HAND"]');
  await toggle.click();
  const hand = rx.locator('.rx-hand');
  const tiles = hand.locator('.hand-tile');
  expect(await tiles.evaluateAll(els => els.map(el => el.getAttribute('data-card-id')))).toEqual(['hull','deflector','tractor','requisition','containment']);
  await tiles.first().click();
  await expect(hand.locator('.lo-inspection')).toBeVisible();
  await expect(hand.locator('.inspect-actions, .inspect-picker')).toHaveCount(0);
  await rx.locator('[data-action="DEFLECT"][data-seat="0"]').click();
  await rx.locator('.rx-picker button.lo-btn', { hasText: /^Earth\s*\(/ }).click();
  await expect(rx.locator('.rx-event')).toContainText('Earth');
  await expect(hand).toHaveCount(0);
  await expect(rx.locator('[data-action="DEFLECT"][data-seat="0"]')).toHaveCount(0);
  await expect(rx.locator('[data-action="OVERRIDE"][data-seat="2"]')).toBeEnabled();
  await toggle.click();
  expect(await tiles.evaluateAll(els => els.map(el => el.getAttribute('data-card-id')))).toEqual(['boarding','flyby','override','reversal','containment']);
  await expect(hand.locator('.lo-inspection')).toHaveCount(0);
  await expect(hand.locator('.hand-tile[data-card-id="hull"]')).toHaveCount(0);
  await page.screenshot({ path: 'e2e/.evidence/r1-residual-chain-earth.png' });
  await rx.locator('[data-action="OVERRIDE"][data-seat="2"]').click();
  await expect(rx).toHaveCount(0);
  await expect(page.locator('.players .player.active strong')).toHaveText('Venus');
  await expect(page.locator('.players .player').nth(0).locator('small')).toContainText('4 cards');
  await expect(page.locator('.players .player').nth(2).locator('small')).toContainText('4 cards');
  await expect(page.locator('[data-dock="end"]')).toBeEnabled();
  expect(errors).toEqual([]);
});
