import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const playwright = process.env.PLAYWRIGHT_PACKAGE ??
  require.resolve('playwright', { paths: [root, resolve(root, '../tools')] });
const { chromium } = require(playwright);
const origin = 'http://localhost:8080';
const offline = process.argv.includes('--offline');
const existingServer = process.argv.includes('--existing-server');
const server = (offline || existingServer) ? null : spawn(process.execPath, ['serve.ts'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  if (server) await new Promise((ready, reject) => {
    server.stdout.once('data', ready);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Static server exited with status ${code}`)));
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const failures = [];
  const seen = new Set();
  const game = resolve(root, 'game');
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = resolve(game, `.${path}`);
    if (url.origin !== origin || !file.startsWith(game + sep)) {
      failures.push(`Unexpected request ${url.href}`);
      return route.abort();
    }
    seen.add(path);
    if (!offline) return route.continue();
    try {
      await route.fulfill({ body: await readFile(file), contentType:
        extname(file) === '.html' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8' });
    } catch (error) {
      failures.push(String(error));
      await route.abort();
    }
  });
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('requestfailed', request => failures.push(`${request.url()} ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });

  const gameState = () => page.evaluate(async () => {
    const { match } = await import('/src/main.js');
    return { phase: match.phase, clock: match.clock, score: match.score, ball: { x: match.ball.x, z: match.ball.z },
      player: { x: match.control.x, y: match.control.y, stamina: match.control.stamina, number: match.control.number },
      owner: match.ball.owner?.number, action: match.action?.text };
  });
  await page.goto(origin);
  assert.equal((await gameState()).phase, 'menu');
  await page.keyboard.press('Enter');
  await page.waitForFunction(async () => (await import('/src/main.js')).match.phase === 'play');
  const initial = await gameState();
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(460);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Shift');
  const running = await gameState();
  assert.ok(running.player.x > initial.player.x + 30, 'keyboard moves player');
  assert.ok(running.player.stamina < initial.player.stamina, 'sprinting consumes stamina');
  assert.ok(running.clock < initial.clock, 'clock counts down');
  await page.evaluate(async () => {
    const { match:m } = await import('/src/main.js');
    const p = m.control;
    const mate = m.players.find(q => q.team === 0 && !q.keeper && q !== p);
    Object.assign(mate,{ x: p.x + 147, y: p.y - 35 });
    m.players.filter(q => q.team === 1).forEach((q,i) => Object.assign(q,{ x: 1020+i*20, y: 590 }));
    m.ball.owner = p;
    m.ball.lock = 1;
  });
  const target = await page.evaluate(async () => {
    const { match:m } = await import('/src/main.js');
    const p = m.players.find(q => q.team === 0 && !q.keeper && q !== m.control);
    return { x:p.x, y:p.y, number:p.number };
  });
  await page.mouse.click(target.x,target.y);
  await page.waitForFunction(async () => (await import('/src/main.js')).match.action?.text === 'THROUGH PASS');
  const pass = await gameState();
  assert.equal(pass.player.number,target.number,'pass switches control');
  await page.waitForTimeout(85);
  assert.ok((await gameState()).ball.x > pass.ball.x + 15,'pass travels');

  await page.evaluate(async () => {
    const { match:m } = await import('/src/main.js');
    const scorer = m.players[4];
    Object.assign(scorer, { x: 980, y: 360, vx: 0, vy: 0 });
    m.players.filter(p => p.team === 1).forEach((p,i) => { p.x = 800+i*20; p.y = 510+i*20; });
    m.control = scorer;
    m.ball.owner = scorer;
    m.ball.lock = 2;
  });
  await page.mouse.click(1190,356);
  await page.waitForFunction(async () => (await import('/src/main.js')).match.ball.z > 5);
  await page.waitForFunction(async () => (await import('/src/main.js')).match.phase === 'goal');
  assert.deepEqual((await gameState()).score,[1,0]);
  await page.waitForFunction(async () => (await import('/src/main.js')).match.phase === 'kickoff');
  await page.waitForFunction(async () => (await import('/src/main.js')).match.phase === 'play');
  await page.evaluate(async () => { (await import('/src/main.js')).match.clock = .35; });
  await page.waitForFunction(async () => (await import('/src/main.js')).match.phase === 'end');
  assert.equal((await gameState()).clock,0);
  await page.keyboard.press('Enter');
  await page.waitForFunction(async () => (await import('/src/main.js')).match.phase === 'kickoff');
  assert.deepEqual((await gameState()).score,[0,0]);

  const views = [
    ['1-cover','play',1], ['2-play','play',2], ['3-goal','goal',1], ['4-end','end',1]
  ];
  async function capture(path, startQuality = 89) {
    for (let quality = startQuality; quality >= 55; quality -= 4) {
      const bytes = await page.screenshot({ path, quality, type:'jpeg' });
      if (bytes.length <= 262144) return quality;
    }
    throw new Error(`Screenshot is over the competition byte limit: ${path}`);
  }
  await mkdir(resolve(root,'screenshots'),{ recursive:true });
  let coverQuality;
  for (const [name,shot,seed] of views) {
    await page.goto(`${origin}/?shot=${shot}&seed=${seed}`);
    assert.equal((await gameState()).phase,shot);
    const quality = await capture(resolve(root,'screenshots',name+'.jpg'));
    if (name === '1-cover') coverQuality = quality;
  }
  await page.goto(origin+'/?shot=start&seed=1');
  assert.equal((await gameState()).phase,'menu');
  const cover = await readFile(resolve(root, 'screenshots/1-cover.jpg'));
  await page.goto(origin+'/?shot=play&seed=1');
  assert.ok(cover.equals(await page.screenshot({ quality:coverQuality, type:'jpeg' })), 'seeded cover bytes repeat');
  assert.deepEqual(failures,[]);
  console.log(`PASS browser gameplay, goal, kickoff, full time, rematch and repeatable render (${seen.size} local files, 0 external requests, 0 errors; ${offline ? 'in-memory static routes' : 'HTTP static server'})`);
} finally {
  try { await browser?.close(); }
  finally { server?.kill(); }
}
