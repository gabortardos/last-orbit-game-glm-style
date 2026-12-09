import { expect, test, type Page, type Locator } from '@playwright/test';
import { applyCommand, CARD_INFO, createGame, openRespondents, type CardKind, type Command, type FactionId, type GameState } from '@last-orbit/game-core';
import { loadMenu, clearTurnOverlays } from './r1helpers';

// Recovery-only deterministic real-game route. No application state injection,
// no random bots, no retries of browser assertions. The bounded seed preflight
// computes a legal route before any browser interactions.
const names = ['Mercury', 'Venus'];
const modules = { sunFury: true, derelicts: true };
const make = (seed: number, faction: FactionId | null) =>
  createGame({ playerCount: 2, playerNames: names, modules, seed, factions: [faction, null] });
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
  const seed = 508;
  const commands: Command[] = [
    {type:'PLAY',player:0,cards:['scan']},{type:'END_TURN_DRAW',player:0},
    {type:'PLAY',player:1,cards:['coolant']},{type:'PLAY',player:1,cards:['boarding'],target:0},
    {type:'PLAY',player:1,cards:['slingshot']},{type:'PLAY',player:1,cards:['burn']},
    {type:'PLAY',player:0,cards:['hull']},{type:'END_TURN_DRAW',player:0},
    {type:'END_TURN_DRAW',player:1},{type:'PLAY',player:0,cards:['requisition'],target:1},
    {type:'GIVE',player:1,card:'salvage'},{type:'PLAY',player:0,cards:['ion_surge'],target:1},
    {type:'END_TURN_DRAW',player:0},{type:'END_TURN_DRAW',player:1},
    {type:'PLAY',player:0,cards:['tractor'],target:1},{type:'END_TURN_DRAW',player:0},
    {type:'PLAY',player:1,cards:['flyby']},{type:'PASS',player:0},
    {type:'END_TURN_DRAW',player:0},{type:'END_TURN_DRAW',player:0},
    {type:'STORM_DISCARD',player:0,card:'wind'},
  ];
  let state = make(seed,'rustborn');
  const steps: Step[] = commands.map(cmd => {
    const result = applyCommand(state,cmd);
    if (!result.ok) throw new Error(JSON.stringify(cmd)+': '+result.error);
    state = result.state;
    return {cmd,state};
  });
  expect(state.activePlayer).toBe(0);
  expect(salvageKinds(state)).toEqual(['scan','coolant','boarding','slingshot','burn','hull','requisition','ion_surge','tractor','flyby','wind','storm']);
  return {seed,steps,state};
}
function opening(faction: 'kitbash' | 'deepsight' | 'rustborn') {
  const seed = 9, state = make(seed,faction);
  expect(state.activePlayer).toBe(0);
  return {seed,state};
}

async function start(page: Page, seed: number, powerName: string) {
  await loadMenu(page, { width: 1440, height: 900 });
  await page.getByRole('button', { name: /Pass-and-play/ }).click();
  await page.locator('.v1.setup label.control', { hasText: 'Captains' }).locator('select').selectOption('2');
  await page.locator('.seats .seat').nth(0).click();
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
  } else if (c.type === 'GIVE' || c.type === 'STORM_DISCARD') {
    const card = page.locator('.ov-card[data-card="' + c.card + '"]');
    const select = card.getByRole('button', {name: /^Select one /});
    await select.click({timeout: 5000});
    await expect(select).toHaveAttribute('aria-pressed', 'true', {timeout: 5000});
    const confirm = page.locator('.ov-confirm');
    await expect(confirm).toBeEnabled({timeout: 5000});
    await confirm.click({timeout: 5000});
  } else throw new Error('Unexpected route command: ' + c.type);
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', step.state.phase);
  await clearTurnOverlays(page);
  await comparePublic(page, step.state);
}

// Opt-in local-only visual evidence. Never publish screenshots from CI.
async function captureWp2(page: Page, name: string) {
  if (process.env.WP2_CAPTURE === '1') {
    await page.screenshot({path: 'e2e/.evidence/wp2-' + name + '.png'});
  }
}

async function verifyHit(button: Locator) {
  await button.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await expect.poll(() => button.evaluate(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return r.width > 0 && r.height > 0 && !!hit && (hit === el || el.contains(hit));
  }), { message: 'actual hit-test after scrolling to ' + await button.innerText() }).toBe(true).catch(async error => {
    console.log('WP2 hit-test diagnostics', JSON.stringify(await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      const ancestors = [];
      for(let p: Element | null = el; p; p = p.parentElement) {
        const b=p.getBoundingClientRect(), s=getComputedStyle(p);
        ancestors.push({tag:p.tagName, cls:p.className, rect:{x:b.x,y:b.y,w:b.width,h:b.height},overflow:s.overflow,scrollHeight:p.scrollHeight,clientHeight:p.clientHeight,scrollTop:p.scrollTop});
      }
      return {viewport:[innerWidth,innerHeight],hit:hit?.outerHTML.slice(0,400),ancestors};
    })));
    throw error;
  });
}

test('WP2 Mars: 12-kind real discard pile, adjacent workspace, every option reachable, engine-equivalent salvage', async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(5000);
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
  await expect(hand).toBeVisible();
  expect(await hand.evaluate(el => (el as HTMLElement).inert)).toBe(false);
  for (const [width, height] of [[1536,830], [1440,900], [1280,720], [880,620], [844,390], [640,360], [390,844], [320,568]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.lo-swap')).toHaveAttribute('data-show', 'hand');
    await expect(hand).toBeVisible();
    const h = await hand.boundingBox(), p = await page.locator('.lo-command-power-lane').boundingBox();
    expect(h && p && (h.x+h.width <= p.x+1 || h.y+h.height <= p.y+1)).toBeTruthy();
    await verifyHit(hand.locator('.hand-tile').first());
    await captureWp2(page, 'mars-' + width + 'x' + height + '-hand');
    for (const button of await options.all()) await verifyHit(button);
    await captureWp2(page, 'mars-' + width + 'x' + height + '-options-tail');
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
  const chosen = 'scan' as const;
  const expected = settle(route.state, { type: 'RUST_RUN', player: 0, card: chosen });
  expect(expected).not.toBeNull();
  await options.filter({hasText: CARD_INFO[chosen].name}).click();
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', expected![0].state.phase);
  await clearTurnOverlays(page);
  await comparePublic(page, expected![0].state);
  for (const step of expected!.slice(1)) await playStep(page, step);
  await expect(launcher).toHaveCount(0);
  await expect(page.locator('.players .player').nth(0).locator('.spent')).toContainText('Salvage Run');
  expect(errors).toEqual([]);
});

test('WP2 Earth: cancel is non-spending; target dispatch matches engine', async ({ page }) => {
  const { seed, state } = opening('kitbash');
  console.log('WP2 Earth seed', seed);
  await start(page, seed, 'Kit Bash');
  const launch = page.locator('[data-power-launch="kitbash"]');
  const component = state.players[0].hand.find(k => k === 'coolant' || k === 'hull')!;
  const choice = page.locator('[data-power-option="' + component + '"]');
  await launch.click();
  await captureWp2(page, 'earth-component');
  await choice.click();
  await expect(page.locator('[data-power-target="1"]')).toBeFocused();
  await captureWp2(page, 'earth-target');
  await page.getByRole('button', { name: 'Cancel target selection' }).click();
  await expect(choice).toBeFocused();
  await launch.click();
  await comparePublic(page, state);
  await launch.click();
  await choice.click();
  const expected = settle(state, { type: 'KIT_BASH', player: 0, card: component, target: 1 });
  expect(expected).not.toBeNull();
  await page.locator('[data-power-target="1"]').click();
  await expect(page.locator('.table.r1')).toHaveAttribute('data-phase', expected![0].state.phase);
  await clearTurnOverlays(page);
  await comparePublic(page, expected![0].state);
  for (const step of expected!.slice(1)) await playStep(page, step);
  await expect(launch).toHaveCount(0);
  await expect(page.locator('.players .player').nth(0).locator('.spent')).toContainText('Kit Bash');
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
  await captureWp2(page, 'neptune-private-reveal');
  const result = applyCommand(state, { type: 'DEEP_SIGHT', player: 0 });
  if (!result.ok) throw new Error(result.error);
  await peek.locator('.sc-hide').click();
  await comparePublic(page, result.state);
  await expect(page.locator('[data-power-launch="deepsight"]')).toHaveCount(0);
  const end = settle(result.state, { type: 'END_TURN_DRAW', player: 0 });
  expect(end).not.toBeNull();
  for (const step of end!) await playStep(page, step);
  await expect(page.locator('.players .player.active strong')).toHaveText('Venus');
  await expect(peek).toHaveCount(0);
});

test('WP2 Mars: zero and one legal option', async ({page}) => {
  const {seed,state} = opening('rustborn');
  await start(page,seed,'Salvage Run');
  await expect(page.locator('[data-power-state="unavailable"]')).toContainText('No salvageable discard');
  await captureWp2(page, 'mars-unavailable');
  const steps = settle(state,{type:'PLAY',player:0,cards:['scan']});
  expect(steps).not.toBeNull();
  for(const step of steps!) await playStep(page,step);
  await page.locator('[data-power-launch="rustborn"]').click();
  await expect(page.locator('[data-power-option]')).toHaveCount(1);
  await expect(page.locator('[data-power-option="scan"]')).toBeVisible();
  await captureWp2(page, 'mars-single-option');
});


// Phase-aware opening matrix: every civilization and Classic uses a real
// seeded hotseat game. No injected state, no bots. This supplements (does not
// substitute for) the existing engine tests for reaction/draw powers.
const fleets: Array<{ faction: FactionId | null; label: string; command: 'ready' | 'unavailable' | 'none' }> = [
  { faction: null, label: 'Classic', command: 'none' },
  { faction: 'flareskip', label: 'Flare Skip', command: 'none' },
  { faction: 'courtier', label: 'Court Favor', command: 'none' },
  { faction: 'rustborn', label: 'Salvage Run', command: 'unavailable' },
  { faction: 'stormkin', label: 'Storm Shout', command: 'none' },
  { faction: 'kitbash', label: 'Kit Bash', command: 'ready' },
  { faction: 'ringwall', label: 'Ringwall', command: 'none' },
  { faction: 'axialtilt', label: 'Axial Tilt', command: 'none' },
  { faction: 'deepsight', label: 'Deep Sight', command: 'ready' },
];
for (const fleet of fleets) {
  test('WP2 opening matrix: ' + fleet.label + ' preserves command hand, phase and Help', async ({page}) => {
    test.setTimeout(30_000);
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const state = make(9, fleet.faction);
    expect(state.activePlayer).toBe(0);
    await start(page, 9, fleet.label);
    await comparePublic(page, state);
    const roster = page.locator('.players .player').first();
    const launch = page.locator('[data-power-launch]');
    const status = page.locator('[data-power-state]');
    if (fleet.faction) {
      await expect(roster.locator('.ready')).toContainText(fleet.label);
      const help = roster.locator('.lo-help-trigger');
      await help.click();
      const tip = page.locator('.lo-help-tip:popover-open');
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(fleet.label);
      await page.keyboard.press('Escape');
      await expect(tip).toHaveCount(0);
    } else {
      await expect(roster.locator('.ready, .spent')).toHaveCount(0);
    }
    await expect(page.locator('.lo-command-power-lane')).toHaveCount(0);
    if (fleet.command === 'ready') {
      await expect(status).toHaveAttribute('data-power-state', 'ready');
      await expect(launch).toHaveAttribute('data-power-launch', fleet.faction!);
      await launch.click();
      await expect(page.locator('.lo-command-power-lane')).toBeVisible();
      await expect(page.locator('.main .lo-hand')).toBeVisible();
      const headerHelp = page.locator('.lo-power-head-copy .lo-help-trigger');
      await headerHelp.click();
      await expect(page.locator('.lo-help-tip:popover-open')).toContainText(fleet.label);
      await page.keyboard.press('Escape');
      await expect(page.locator('.lo-help-tip:popover-open')).toHaveCount(0);
    } else {
      await expect(launch).toHaveCount(0);
      if (fleet.command === 'unavailable') {
        await expect(status).toHaveAttribute('data-power-state','unavailable');
        await expect(status).toContainText('No salvageable discard');
      } else {
        await expect(status).toHaveCount(0);
      }
    }
    const tiles = page.locator('.main .hand-tile');
    const ids = [...new Set(state.players[0].hand)];
    expect(await tiles.evaluateAll(els => els.map(el => el.getAttribute('data-card-id')))).toEqual(ids);
    await tiles.first().focus();
    for (let i=0; i<ids.length; i++) {
      if (i) await page.keyboard.press('ArrowRight');
      await expect(tiles.nth(i)).toBeFocused();
      await verifyHit(tiles.nth(i));
    }
    await page.keyboard.press('Enter');
    const inspection = page.locator('.main .lo-inspection');
    await expect(inspection).toBeVisible();
    await expect(page.locator('.lo-command-power-lane')).toHaveCount(0);
    await expect(inspection.locator('.inspect-rules')).not.toBeEmpty();
    const face = inspection.locator('.inspect-face');
    await expect.poll(() => face.evaluate(el => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0)).toBe(true);
    const back = inspection.locator('[data-inspect-back]');
    await expect(back).toBeFocused();
    await back.click();
    await expect(inspection).toHaveCount(0);
    await expect(tiles.last()).toBeFocused();
    await comparePublic(page, state);
    await expect(page.locator('[data-dock="end"]')).toBeEnabled();
    await captureWp2(page, 'opening-' + (fleet.faction ?? 'classic'));
    expect(errors).toEqual([]);
  });
}
