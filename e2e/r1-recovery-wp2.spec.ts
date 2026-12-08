import { expect, test, type Page, type Locator } from '@playwright/test';
import { applyCommand, CARD_INFO, createGame, openRespondents, type CardKind, type Command, type FactionId, type GameState } from '@last-orbit/game-core';
import { loadMenu, clearTurnOverlays } from './r1helpers';

// Recovery-only deterministic real-game route. No application state injection,
// no random bots, no retries of browser assertions. The bounded seed preflight
// computes a legal route before any browser interactions.
const names = ['Mercury', 'Venus'];
const modules = { sunFury: true, derelicts: true };
const make = (seed: number, faction: FactionId) =>
  createGame({ playerCount: 2, playerNames: names, modules, seed, factions: [null, faction] });
const salvageKinds = (s: GameState) => [...new Set(s.discard.filter(c => c !== 'rupture' && c !== 'containment'))];
type Step = { cmd: Command; state: GameState };

function settle(initial: GameState, first: Command): Step[] | null {
  let s = initial;
  const steps: Step[] = [];
  let cmd = first;
  for (let n = 0; n < 8; n++) {
    const result = applyCommand(s, cmd);
    if (!result.ok) return null;
    s = result.state;
    steps.push({ cmd, state: s });
    if (s.phase === 'command') return s.players.every(p => p.alive) ? steps : null;
    if (s.phase !== 'reaction') return null;
    const next = openRespondents(s)[0];
    if (next === undefined) return null;
    cmd = { type: 'PASS', player: next };
  }
  return null;
}

function marsRoute() {
  const preferred: CardKind[] = ['coolant', 'hull', 'scan', 'slingshot', 'boarding', 'ion_surge', 'reversal', 'burn', 'flyby'];
  for (let seed = 1; seed <= 512; seed++) {
    let state = make(seed, 'rustborn');
    const steps: Step[] = [];
    for (let turn = 0; turn < 32; turn++) {
      if (state.activePlayer === 1 && salvageKinds(state).length >= 8) return { seed, steps, state };
      const player = state.activePlayer;
      const kinds = salvageKinds(state);
      let next: Step[] | null = null;
      for (const card of preferred) {
        if (!state.players[player].hand.includes(card) || kinds.includes(card)) continue;
        next = settle(state, { type: 'PLAY', player, cards: [card],
          ...(card === 'boarding' || card === 'ion_surge' ? { target: 1 - player } : {}) });
        if (next) break;
      }
      next ??= settle(state, { type: 'END_TURN_DRAW', player });
      if (!next) break;
      steps.push(...next);
      state = next[next.length - 1].state;
    }
  }
  throw new Error('No >=8-kind Mars route in the bounded deterministic preflight');
}

function opening(faction: 'kitbash' | 'deepsight') {
  for (let seed = 1; seed <= 128; seed++) {
    const state = make(seed, faction);
    if (state.activePlayer !== 1) continue;
    if (faction === 'kitbash' && !state.players[1].hand.some(k => k === 'coolant' || k === 'hull')) continue;
    if (faction === 'deepsight' && !settle(state, { type: 'END_TURN_DRAW', player: 1 })) continue;
    return { seed, state };
  }
  throw new Error('No deterministic opening for ' + faction);
}

async function start(page: Page, seed: number, powerName: string) {
  await loadMenu(page, { width: 1440, height: 900 });
  await page.getByRole('button', { name: /Pass-and-play/ }).click();
  await page.locator('.v1.setup label.control', { hasText: 'Captains' }).locator('select').selectOption('2');
  await page.locator('.seats .seat').nth(1).click();
  await page.locator('.fleet-grid .fleet').filter({ hasText: powerName }).click();
  for (const box of await page.locator('.v1.setup input[type="checkbox"]').all()) await box.check();
  await page.locator('.seedrow input').fill(String(seed));
  await page.getByRole('button', { name: /Begin the Rally/ }).click();
  await expect(page.locator('.table.r1')).toBeVisible();
  await clearTurnOverlays(page);
}

async function comparePublic(page: Page, state: GameState) {
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', state.phase);
  const roster = page.locator('.players .player');
  for (const p of state.players) {
    await expect(roster.nth(p.id).locator('small').first()).toContainText(p.hand.length + ' cards');
    if (p.faction) await expect(roster.nth(p.id).locator(p.factionPowerUsed ? '.spent' : '.ready')).toBeAttached();
  }
  const discard = page.locator('.lo-hud .metric').filter({ has: page.locator('.label', { hasText: /^Discard$/ }) });
  await expect(discard.locator('.value')).toHaveText(String(state.discard.length));
  if (state.phase === 'command') await expect(page.locator('.players .player.active strong')).toHaveText(state.players[state.activePlayer].name);
}

async function playStep(page: Page, step: Step) {
  const c = step.cmd;
  await clearTurnOverlays(page);
  if (c.type === 'PLAY') {
    const card = c.cards[0];
    await page.locator('.main .hand-tile[data-card-id="' + card + '"]').click();
    const actions = page.locator('.main .inspect-actions');
    if (c.target !== undefined) {
      await actions.getByRole('button', { name: /choose a target/ }).click();
      await page.locator('.main .inspect-picker button').filter({ hasText: names[c.target] + ' (' }).click();
    } else if (CARD_INFO[card].pairable) {
      await actions.getByRole('button', { name: /Scrap one/ }).click();
    } else {
      await actions.getByRole('button', { name: 'Play ' + CARD_INFO[card].name, exact: true }).click();
    }
  } else if (c.type === 'PASS') {
    await page.locator('.lo-reaction [data-action="PASS"][data-seat="' + c.player + '"]').click();
  } else if (c.type === 'END_TURN_DRAW') {
    await page.locator('[data-dock="end"]').click();
  } else throw new Error('Unexpected route command: ' + c.type);
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', step.state.phase);
  await clearTurnOverlays(page);
  await comparePublic(page, step.state);
}

async function verifyHit(button: Locator) {
  await button.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await expect.poll(() => button.evaluate(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return r.width > 0 && r.height > 0 && !!hit && (hit === el || el.contains(hit));
  }), { message: 'actual hit-test after scrolling to ' + await button.innerText() }).toBe(true);
}

test('WP2 Mars: long real discard pile, exclusive workspace, every option reachable, engine-equivalent salvage', async ({ page }) => {
  test.setTimeout(180_000);
  const route = marsRoute();
  console.log('WP2 Mars route', JSON.stringify({ seed: route.seed, steps: route.steps.length, options: salvageKinds(route.state) }));
  // Independently replay the planned commands and compare the entire deterministic result.
  let replay = make(route.seed, 'rustborn');
  for (const step of route.steps) {
    const result = applyCommand(replay, step.cmd);
    if (!result.ok) throw new Error(result.error);
    expect(result.state).toEqual(step.state);
    replay = result.state;
  }
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await start(page, route.seed, 'Salvage Run');
  for (const step of route.steps) await playStep(page, step);
  const launcher = page.locator('[data-power-launch="rustborn"]');
  const hand = page.locator('.main [data-pane="hand"]');
  const rail = hand.locator('.hand-rail');
  const ids = await hand.locator('.hand-tile').evaluateAll(els => els.map(el => el.getAttribute('data-card-id')));
  const scrollBefore = await rail.evaluate(el => el.scrollLeft);
  await launcher.click();
  const options = page.locator('.lo-power-options [data-power-option]');
  await expect(options).toHaveCount(salvageKinds(route.state).length);
  expect(await options.evaluateAll(els => els.map(el => el.getAttribute('data-power-option')))).toEqual(salvageKinds(route.state));
  await expect(hand).not.toBeVisible();
  expect(await hand.evaluate(el => (el as HTMLElement).inert)).toBe(true);
  for (const [width, height] of [[1440,900], [880,620], [844,390], [640,360], [390,844], [320,568]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'power');
    for (const button of await options.all()) await verifyHit(button);
    await verifyHit(launcher);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    console.log('WP2 Mars viewport', width, height, 'all options hit-testable');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await launcher.click();
  await expect(hand).toBeVisible();
  await expect(launcher).toBeFocused();
  expect(await hand.locator('.hand-tile').evaluateAll(els => els.map(el => el.getAttribute('data-card-id')))).toEqual(ids);
  expect(await rail.evaluate(el => el.scrollLeft)).toBe(scrollBefore);
  await comparePublic(page, route.state);
  await launcher.click();
  const chosen = salvageKinds(route.state).at(-1)!;
  const expected = settle(route.state, { type: 'RUST_RUN', player: 1, card: chosen });
  expect(expected).not.toBeNull();
  await options.last().click();
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', expected![0].state.phase);
  await clearTurnOverlays(page);
  await comparePublic(page, expected![0].state);
  for (const step of expected!.slice(1)) await playStep(page, step);
  await expect(launcher).toHaveCount(0);
  await expect(page.locator('.players .player').nth(1).locator('.spent')).toContainText('Salvage Run');
  expect(errors).toEqual([]);
});

test('WP2 Earth: cancel is non-spending; target dispatch matches engine', async ({ page }) => {
  const { seed, state } = opening('kitbash');
  console.log('WP2 Earth seed', seed);
  await start(page, seed, 'Kit Bash');
  const launch = page.locator('[data-power-launch="kitbash"]');
  const component = state.players[1].hand.find(k => k === 'coolant' || k === 'hull')!;
  const choice = page.locator('[data-power-option="' + component + '"]');
  await launch.click();
  await choice.click();
  await expect(page.locator('[data-power-target="0"]')).toBeFocused();
  await page.getByRole('button', { name: 'Cancel target selection' }).click();
  await expect(choice).toBeFocused();
  await launch.click();
  await comparePublic(page, state);
  await launch.click();
  await choice.click();
  const expected = settle(state, { type: 'KIT_BASH', player: 1, card: component, target: 0 });
  expect(expected).not.toBeNull();
  await page.locator('[data-power-target="0"]').click();
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', expected![0].state.phase);
  await clearTurnOverlays(page);
  await comparePublic(page, expected![0].state);
  for (const step of expected!.slice(1)) await playStep(page, step);
  await expect(launch).toHaveCount(0);
  await expect(page.locator('.players .player').nth(1).locator('.spent')).toContainText('Kit Bash');
});

test('WP2 Neptune: exact private snapshot and no surviving peek on other seat', async ({ page }) => {
  const { seed, state } = opening('deepsight');
  console.log('WP2 Neptune seed', seed);
  await start(page, seed, 'Deep Sight');
  await page.locator('[data-power-launch="deepsight"]').click();
  await page.locator('[data-power-option="look"]').click();
  const peek = page.locator('.lo-scan[data-kind="deep_sight"]');
  await expect(peek).toBeVisible();
  expect(await peek.locator('.sc-card').evaluateAll(els => els.map(el => el.getAttribute('data-card')))).toEqual(state.deck.slice(0, 3));
  const result = applyCommand(state, { type: 'DEEP_SIGHT', player: 1 });
  if (!result.ok) throw new Error(result.error);
  await peek.locator('.sc-hide').click();
  await comparePublic(page, result.state);
  await expect(page.locator('[data-power-launch="deepsight"]')).toHaveCount(0);
  const end = settle(result.state, { type: 'END_TURN_DRAW', player: 1 });
  expect(end).not.toBeNull();
  for (const step of end!) await playStep(page, step);
  await expect(page.locator('.players .player.active strong')).toHaveText('Mercury');
  await expect(peek).toHaveCount(0);
});
