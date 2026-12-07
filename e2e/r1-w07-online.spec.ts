import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { clearTurnOverlays, passReactionIfAny, resolveChoiceIfAny, resolveRuptureIfAny } from './r1helpers';

/**
 * R1-W07 · actual local online gameplay smoke (third owner playtest §6).
 *
 * Boots the REAL authoritative server (apps/server, ws :2567) as a child
 * process, opens TWO browser contexts (host + joiner), creates a room with the
 * room-code flow, starts the rally with server bots filling empty seats, and
 * plays a real command — asserting the OTHER screen receives the advanced
 * state. No mocks: the same production build + the same server the LAN uses.
 */

let server2567: ChildProcess | null = null;
let server2568: ChildProcess | null = null;

// one worker for this file: each test gets its OWN authoritative server (the
// privacy test binds :2568) so no room state can ever be shared across tests
test.describe.configure({ mode: 'serial' });

async function bootServer(port: number): Promise<ChildProcess> {
  const proc = spawn('npx', ['tsx', 'apps/server/src/main.ts'], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const errTail: string[] = [];
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`game server :${port} did not announce listening within 45s (stderr tail: ${errTail.slice(-4).join(' | ')})`)), 45_000);
    proc.stdout!.on('data', (d: Buffer) => {
      if (d.toString().includes('listening')) { clearTimeout(t); resolve(); }
    });
    proc.stderr!.on('data', (d: Buffer) => errTail.push(d.toString().trim().slice(0, 200)));
    proc.on('exit', (code) => { clearTimeout(t); reject(new Error(`game server :${port} exited early (${code})`)); });
  });
  return proc;
}

test.beforeAll(async () => {
  server2567 = await bootServer(2567);
  server2568 = await bootServer(2568);
});
test.afterAll(async () => {
  server2567?.kill('SIGTERM');
  server2568?.kill('SIGTERM');
  server2567 = null;
  server2568 = null;
});

async function enterOnlineForm(page: import('@playwright/test').Page, name: string, endpoint?: string) {
  await page.addInitScript(() => { try { localStorage.setItem('lastorbit-briefed', '1'); } catch { /* private mode */ } });
  await page.goto(endpoint ? `/?server=${encodeURIComponent(endpoint)}` : '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.v1.hero');
  await page.getByRole('button', { name: /Live match over the network/ }).click(); // Setup mode grid → Online
  await page.waitForSelector('#lo-name');
  await page.fill('#lo-name', name);
}

test('two captains join by room code, start the rally, and a real command crosses the network', async ({ browser }) => {
  test.setTimeout(180_000);
  const host = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  try {
    const hp = await host.newPage();
    hp.on('pageerror', (e) => errors.push(`host: ${e}`));
    await enterOnlineForm(hp, 'HostCaptain');
    await hp.getByRole('button', { name: /Open the table/ }).click();
    await hp.waitForSelector('.lb-shell');
    await expect(hp.locator('.lb-code strong'), 'the lobby shows the room code').toBeVisible({ timeout: 15_000 });
    const roomCode = ((await hp.locator('.lb-code strong').textContent()) ?? '').trim();
    expect(roomCode.length, 'room code extracted from the lobby').toBeGreaterThan(3);

    const gp = await guest.newPage();
    gp.on('pageerror', (e) => errors.push(`guest: ${e}`));
    await enterOnlineForm(gp, 'GuestCaptain');
    await gp.getByRole('button', { name: /Join with a code/ }).click();
    await gp.fill('#lo-code', roomCode);
    await gp.getByRole('button', { name: /Join the table/ }).click();
    await gp.waitForSelector('.lb-shell');
    await expect(gp.getByText('HostCaptain')).toBeVisible({ timeout: 15_000 });

    await hp.getByRole('button', { name: /Begin the Rally/ }).click();
    await hp.waitForSelector('.table.r1', { timeout: 30_000 });
    await gp.waitForSelector('.table.r1', { timeout: 30_000 });
    await expect(hp.locator('.lo-log-line').filter({ hasText: 'The Rally begins' }).first()).toBeVisible({ timeout: 15_000 });
    await expect(gp.locator('.lo-log-line').filter({ hasText: 'The Rally begins' })).toBeVisible({ timeout: 15_000 });

    // play a REAL command from whichever human screen holds the con — the OTHER
    // screen must receive the advanced state over the wire
    let played = false;
    let receiver: import('@playwright/test').Page = gp;
    let linesBefore = 0;
    for (let i = 0; i < 100 && !played; i++) {
      for (const [p, other] of [[hp, gp], [gp, hp]] as const) {
        await resolveChoiceIfAny(p);
        await resolveRuptureIfAny(p);
        await passReactionIfAny(p);
        await clearTurnOverlays(p);
        const end = p.locator('[data-dock="end"]:not([disabled])');
        if (await end.isVisible().catch(() => false)) {
          const before = await other.locator('.lo-log-line').count();
          const dispatched = await end.click({ timeout: 2000 }).then(() => true).catch(() => false);
          if (dispatched) { receiver = other; linesBefore = before; played = true; break; }
        }
      }
      if (!played) await hp.waitForTimeout(300);
    }
    expect(played, 'a human command was dispatched on the live online table').toBe(true);
    await expect.poll(async () => receiver.locator('.lo-log-line').count(), { message: 'the OTHER screen received the advanced state over the network', timeout: 15_000 }).toBeGreaterThan(linesBefore);
    expect(errors, `no page errors during the online smoke (${errors.slice(0, 3).join(' | ')})`).toEqual([]);
  } finally {
    await host.close();
    await guest.close();
  }
});

/**
 * Authorized information projection (W09 directive item 2): the per-seat view
 * (apps/server/src/views.ts) seals every other captain's hand, projects only
 * hand SIZES, and filters {only: seat} log entries server-side. This test
 * proves the projection through two REAL screens on the REAL room flow:
 *  - positive: each screen renders its own hand; both screens agree on every
 *    captain's authorized hand size, and the roster count matches the actual
 *    rendered cards on the owning screen;
 *  - negative: no sealed host hand identity renders anywhere on the guest
 *    page, and no {only}-private entry ("You got:", "You saw the top")
 *    addressed to another seat ever renders on the guest screen.
 */
const PRIVATE_MARKERS = ['You got:', 'You saw the top'] as const;

async function handTiles(page: import('@playwright/test').Page) {
  const tiles = page.locator('.lo-hand .hand-rail button[data-card-id]');
  const n = await tiles.count();
  const names: string[] = [];
  let cardTotal = 0;
  for (let i = 0; i < n; i++) {
    const label = (await tiles.nth(i).getAttribute('aria-label')) ?? '';
    const name = label.split(',')[0].trim();
    if (name) names.push(name);
    const m = label.match(/(\d+) cards?/);
    if (m) cardTotal += Number(m[1]);
  }
  return { names, cardTotal };
}

async function rosterCounts(page: import('@playwright/test').Page) {
  const out: Record<string, number> = {};
  const rows = page.locator('.players .player');
  const n = await rows.count();
  for (let i = 0; i < n; i++) {
    const row = rows.nth(i);
    const name = ((await row.locator('strong').first().textContent()) ?? '').trim();
    const m = ((await row.locator('small').textContent()) ?? '').match(/(\d+) cards/);
    if (name && m) out[name] = Number(m[1]);
  }
  return out;
}

function markerLines(text: string): string[] {
  return text.split('\n').filter((l) => PRIVATE_MARKERS.some((m) => l.includes(m)));
}


test('per-seat privacy over the wire: sealed hands, authorized roster counts, no private entries across screens', async ({ browser }) => {
  test.setTimeout(420_000);
  const host = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  try {
    const hp = await host.newPage();
    const gp = await guest.newPage();
    hp.on('pageerror', (e) => errors.push(`host: ${e}`));
    gp.on('pageerror', (e) => errors.push(`guest: ${e}`));

    // same real room flow, but on the test's OWN server instance (:2568) — no
    // room state from the other test can ever collide with this one
    await enterOnlineForm(hp, 'HostCaptain', 'ws://127.0.0.1:2568');
    await hp.getByRole('button', { name: /Open the table/ }).click();
    await hp.waitForSelector('.lb-shell');
    const roomCode = ((await hp.locator('.lb-code strong').textContent()) ?? '').trim();
    expect(roomCode.length, 'room code extracted from the lobby').toBeGreaterThan(3);
    await enterOnlineForm(gp, 'GuestCaptain', 'ws://127.0.0.1:2568');
    await gp.getByRole('button', { name: /Join with a code/ }).click();
    await gp.fill('#lo-code', roomCode);
    await gp.getByRole('button', { name: /Join the table/ }).click();
    await gp.waitForSelector('.lb-shell');
    await hp.getByRole('button', { name: /Begin the Rally/ }).click();
    await hp.waitForSelector('.table.r1', { timeout: 30_000 });
    await gp.waitForSelector('.table.r1', { timeout: 30_000 });
    // fail FAST if a screen lost its seat — a "Live match — no seat" spectator
    // dump means the seat claim was lost; the hand can never exist there
    const spectatorDump = async (p: import('@playwright/test').Page) =>
      p.getByText('Live match — no seat').first().isVisible().catch(() => false);
    await expect.poll(async () => (await spectatorDump(hp)) || (await spectatorDump(gp)), {
      message: 'both screens hold real seats (no spectator dump)',
      timeout: 20_000,
    }).toBe(false);
    // the turn-start draw reveal replaces the hand band until dismissed, and the
    // engine's start pick is seed-random — "Bot 4 takes the first orbit": the
    // host may legitimately sit in the waiting view (no hand band yet, W04) or
    // owe a reaction before its first command phase. Absorb blockers until the
    // host actually holds cards on screen, clearing reveals as a unit (under
    // battery load a second reveal can land after a first clear).
    await expect(async () => {
      await clearTurnOverlays(hp);
      await clearTurnOverlays(gp);
      await passReactionIfAny(hp);
      await resolveChoiceIfAny(hp);
      await resolveRuptureIfAny(hp);
      await expect(hp.locator('.lo-hand .hand-rail button[data-card-id]').first()).toBeVisible();
    }).toPass({ timeout: 300_000, intervals: [1_000, 2_000, 5_000] }); // a missed render costs a 45s server autopilot cycle per reaction

    // POSITIVE projection — the host screen renders the host's own hand
    const hostHand = await handTiles(hp);
    expect(hostHand.cardTotal, 'host screen shows actual cards (authorized own hand)').toBeGreaterThan(0);
    // NEGATIVE privacy — no sealed host identity may render anywhere on the guest
    // page (a hidden hand is not rendered, so subtraction by what the guest can
    // see keeps the check valid in every phase)
    const guestHand = await handTiles(gp);
    const guestSet = new Set(guestHand.names);
    const hostOnly = hostHand.names.filter((n) => !guestSet.has(n));
    const guestText = await gp.locator('body').innerText();
    const leaked = hostOnly.filter((n) => guestText.includes(n));
    expect(leaked, `no sealed host hand identity may cross to the guest screen (${leaked.join(' | ')})`).toEqual([]);
    // NEGATIVE privacy — {only: seat} private entries never project across seats
    expect(markerLines(guestText), 'guest screen renders no foreign private entry').toEqual([]);
    const hostMarkers = markerLines(await hp.locator('body').innerText());
    for (const line of hostMarkers) {
      const m = line.match(/got:\s*(.+?)\./);
      if (m) expect(hostHand.names.includes(m[1].trim()), `host private entry stays within the host's authorized hand ("${line.trim()}")`).toBe(true);
    }

    // drive real turns — the projection must stay correct on live advanced state
    let driven = false;
    for (let i = 0; i < 100 && !driven; i++) {
      for (const p of [hp, gp]) {
        await resolveChoiceIfAny(p);
        await resolveRuptureIfAny(p);
        await passReactionIfAny(p);
        await clearTurnOverlays(p);
        const end = p.locator('[data-dock="end"]:not([disabled])');
        if (await end.isVisible().catch(() => false)) {
          driven = await end.click({ timeout: 2000 }).then(() => true).catch(() => false);
          if (driven) break;
        }
      }
      if (!driven) await hp.waitForTimeout(300);
    }
    expect(driven, 'a turn was driven so the projection can be re-verified on live state').toBe(true);

    // both screens agree on every captain's AUTHORIZED hand size (the same
    // per-seat view numbers), and the owner screen matches its actual cards
    await expect.poll(async () => {
      const hc = await rosterCounts(hp);
      const gc = await rosterCounts(gp);
      const names = Object.keys(hc);
      return names.length > 0 && names.every((n) => hc[n] === gc[n]);
    }, { message: 'both screens project the same authorized hand sizes for every captain', timeout: 15_000 }).toBe(true);
    const hc2 = await rosterCounts(hp);
    const gc2 = await rosterCounts(gp);
    expect(hc2['HostCaptain'], 'roster keeps projecting a live count for the host captain').toBeGreaterThan(0);
    const hostTiles2 = await handTiles(hp);
    if (hostTiles2.cardTotal > 0) {
      expect(hc2['HostCaptain'], 'host roster count equals the actual cards on the host screen').toBe(hostTiles2.cardTotal);
    }
    for (const n of Object.keys(hc2)) {
      expect(gc2[n], `guest projects the same authorized count for ${n}`).toBe(hc2[n]);
    }
    // re-run both negative checks on the advanced state
    const hostHand2 = await handTiles(hp);
    const guestHand2 = await handTiles(gp);
    const gset2 = new Set(guestHand2.names);
    const guestText2 = await gp.locator('body').innerText();
    const leaked2 = hostHand2.names.filter((n) => !gset2.has(n)).filter((n) => guestText2.includes(n));
    expect(leaked2, `no sealed host identity crossed after live turns (${leaked2.join(' | ')})`).toEqual([]);
    expect(markerLines(guestText2), 'guest screen still renders no foreign private entries').toEqual([]);
    expect(errors, `no page errors during the privacy projection smoke (${errors.slice(0, 3).join(' | ')})`).toEqual([]);
  } finally {
    await host.close();
    await guest.close();
  }
});
