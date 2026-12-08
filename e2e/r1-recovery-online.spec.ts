import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { CARD_INFO } from '@last-orbit/game-core';

// Fixed real-engine route: seed 276, two Classic human seats, guest starts.
// Ion Surge / host Pass / Scan / host Pass / guest draw. No random hunts,
// no injected game state, no production seed/timer changes, no retries.
const endpoint = 'ws://127.0.0.1:2579';
let server: ChildProcess | undefined;
let tail = '';
async function stopServer() {
  const child = server;
  server = undefined;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>(resolve => {
    const done = () => { clearTimeout(kill); clearTimeout(limit); resolve(); };
    const kill = setTimeout(() => child.kill('SIGKILL'), 1000);
    const limit = setTimeout(done, 3000);
    child.once('close', done);
    child.kill('SIGTERM');
  });
}
async function bootServer() {
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/server/test-fixtures/r1-fixed-online-server.ts'], {
    env: { ...process.env, LO_FIXED_ONLINE_TEST: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  server = child;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Fixed server startup timed out: ${tail}`)), 12_000);
    child.stdout!.on('data', chunk => {
      tail = (tail + String(chunk)).slice(-3000);
      if (tail.includes('R1_FIXED_ONLINE_READY')) { clearTimeout(timer); resolve(); }
    });
    child.stderr!.on('data', chunk => { tail = (tail + String(chunk)).slice(-3000); });
    child.once('error', err => { clearTimeout(timer); reject(err); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Fixed server exited ${code}: ${tail}`)); });
  });
}
async function form(page: Page, name: string) {
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => { localStorage.setItem('lastorbit-briefed', '1'); });
  await page.goto(`/?server=${encodeURIComponent(endpoint)}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Live match over the network/ }).click();
  await page.locator('#lo-name').fill(name);
}
async function ownHand(page: Page, expected: string[], lane = '.main') {
  const tiles = page.locator(`${lane} .hand-tile:visible`);
  // Overflowed horizontal tiles still have rendered boxes; hidden hand panes do not.
  await expect(tiles).toHaveCount(expected.length);
  expect(await tiles.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-card-id')))).toEqual(expected);
  for (const tile of await tiles.all()) await expect(tile).toHaveAttribute('aria-label', /, 1 card,/);
}
async function roster(page: Page, host: number, guest: number) {
  const rows = page.locator('.players .player');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ has: page.locator('strong', { hasText: /^HostCaptain$/ }) }).locator('small')).toContainText(`${host} cards`);
  await expect(rows.filter({ has: page.locator('strong', { hasText: /^GuestCaptain$/ }) }).locator('small')).toContainText(`${guest} cards`);
}
async function pass(page: Page) {
  const button = page.locator('.lo-reaction [data-action="PASS"][data-seat="0"]');
  await expect(button).toBeVisible();
  await button.click();
}
async function timerSeconds(page: Page) {
  return Number.parseInt((await page.locator('.lo-reaction .rx-timer strong').textContent()) ?? '', 10);
}

test('fixed online route: sealed hands, private scan and draw, live reaction review countdown and real responses', async ({ browser }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  try {
    await bootServer();
    const hp = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const gp = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      hp.on('pageerror', e => errors.push(`host: ${e}`));
      gp.on('pageerror', e => errors.push(`guest: ${e}`));
      await form(hp, 'HostCaptain');
      await hp.locator('#lo-players').selectOption('2');
      await hp.locator('#lo-humans').selectOption('2');
      await hp.getByRole('button', { name: /Open the table/ }).click();
      const code = hp.locator('.lb-code strong');
      await expect(code).toBeVisible();
      const room = (await code.innerText()).trim();
      expect(room.length).toBeGreaterThan(3);
      await form(gp, 'GuestCaptain');
      await gp.getByRole('button', { name: /Join with a code/ }).click();
      await gp.locator('#lo-code').fill(room);
      await gp.getByRole('button', { name: /Join the table/ }).click();
      await expect(gp.locator('.lb-shell')).toBeVisible();
      await expect(hp.locator('.lb-seat').filter({ hasText: 'GuestCaptain' })).toBeVisible();
      await hp.getByRole('button', { name: /Begin the Rally/ }).click();
      await expect(hp.locator('.table.r1')).toHaveAttribute('data-phase', 'waiting');
      await expect(gp.locator('.table.r1')).toHaveAttribute('data-phase', 'command');
      await roster(hp, 5, 5); await roster(gp, 5, 5);
      await ownHand(gp, ['scan', 'salvage', 'requisition', 'ion_surge', 'containment']);
      await expect(hp.locator('.main .hand-tile')).toHaveCount(0);
      for (const id of ['override', 'reversal'] as const) expect(await gp.locator('body').innerText()).not.toContain(CARD_INFO[id].name);
      await gp.locator('.main .hand-tile[data-card-id="ion_surge"]').click();
      await gp.locator('.inspect-actions button', { hasText: /choose a target/ }).click();
      await gp.locator('.inspect-picker button', { hasText: /^HostCaptain\s*\(/ }).click();
      const rx = hp.locator('.lo-reaction');
      await expect(rx.locator('h1')).toHaveText('Ion Surge');
      await expect(rx.locator('.rx-timer')).toBeVisible();
      await expect(rx.locator('.rx-timer')).toContainText('your call');
      await expect(gp.locator('.table.r1')).toHaveAttribute('data-phase', 'reaction');
      await expect(gp.locator('.lo-reaction [data-action="HAND"], .lo-reaction .rx-local button[data-seat="0"]')).toHaveCount(0);
      await rx.locator('[data-action="HAND"]').click();
      await ownHand(hp, ['override', 'requisition', 'reversal', 'scan', 'containment'], '.rx-hand');
      const first = await timerSeconds(hp);
      expect(first).toBeGreaterThan(10); expect(first).toBeLessThanOrEqual(45);
      await rx.locator('.hand-tile[data-card-id="override"]').click();
      const inspect = rx.locator('.lo-inspection');
      await expect(inspect).toBeVisible();
      await expect(inspect.locator('.inspect-actions, .inspect-picker')).toHaveCount(0);
      await expect.poll(() => timerSeconds(hp), { timeout: 3500 }).toBeLessThan(first);
      const beforeBack = await timerSeconds(hp);
      await inspect.locator('[data-inspect-back]').click();
      expect(await timerSeconds(hp)).toBeLessThanOrEqual(beforeBack);
      await pass(hp); // real command while review is open
      await expect(hp.locator('.lo-reaction')).toHaveCount(0);
      await expect(gp.locator('.table.r1')).toHaveAttribute('data-phase', 'command');
      await roster(hp, 4, 4); await roster(gp, 4, 4);
      await ownHand(gp, ['scan', 'salvage', 'requisition', 'containment']);
      await gp.locator('.main .hand-tile[data-card-id="scan"]').click();
      await gp.locator('.inspect-actions button', { hasText: /Play Deep-Space Scan/ }).click();
      await expect(hp.locator('.lo-reaction h1')).toHaveText('Deep-Space Scan');
      await pass(hp);
      const scan = gp.locator('.lo-scan');
      await expect(scan).toBeVisible();
      expect(await scan.locator('.sc-card').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-card')))).toEqual(['burn', 'slingshot', 'hull']);
      await expect(hp.locator('.table.r1')).toHaveAttribute('data-phase', 'waiting');
      await expect(hp.locator('.lo-scan')).toHaveCount(0);
      await expect(hp.locator('.lo-log-line', { hasText: 'You saw the top' })).toHaveCount(0);
      await expect(gp.locator('.lo-log-line', { hasText: 'You saw the top 3 cards' })).toHaveCount(1);
      await scan.getByRole('button', { name: 'Got it · hide' }).click();
      await expect(scan).toHaveCount(0);
      await roster(hp, 4, 3); await roster(gp, 4, 3);
      await ownHand(gp, ['salvage', 'requisition', 'containment']);
      await gp.locator('[data-dock="end"]').click();
      const draw = gp.locator('.lo-overlays[data-kind="draw"]');
      await expect(draw).toBeVisible();
      await expect(draw.locator('h2')).toHaveText(CARD_INFO.burn.name);
      await expect(hp.locator('.table.r1')).toHaveAttribute('data-phase', 'command');
      await expect(hp.locator('.lo-overlays[data-kind="draw"]')).toHaveCount(0);
      await expect(hp.locator('.lo-log-line', { hasText: 'GuestCaptain draws a card' })).toHaveCount(1);
      await ownHand(hp, ['override', 'reversal', 'scan', 'containment']);
      await roster(hp, 4, 4); await roster(gp, 4, 4);
      await expect(hp.locator('.lo-log-line', { hasText: 'You saw the top' })).toHaveCount(0);
      await draw.getByRole('button', { name: 'Got it · hide' }).click();
      await expect(draw).toHaveCount(0);
      expect(errors).toEqual([]);
    } finally { await Promise.all([hp.close(), gp.close()]); }
  } finally { await stopServer(); }
});
