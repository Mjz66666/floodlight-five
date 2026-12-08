import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const playwright = process.env.PLAYWRIGHT_PACKAGE ??
  require.resolve('playwright', { paths: [root, resolve(root, '../tools')] });
const { chromium } = require(playwright);
const origin = 'http://localhost:8080';
const server = spawn(process.execPath, ['serve.ts'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  await new Promise((ready, reject) => {
    server.stdout.once('data', ready);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Static server exited with status ${code}`)));
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('requestfailed', request => failures.push(`${request.url()} ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });

  const gameState = () => page.evaluate(async () => {
    const { match } = await import('/src/main.js');
    return { phase: match.phase, clock: match.clock, score: match.score };
  });
  async function waitForPhase(phase, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const s = await gameState();
      if (s.phase === phase) return s;
      if (Date.now() > deadline) throw new Error(`timed out waiting for phase ${phase}, last=${s.phase}`);
      await new Promise(r => setTimeout(r, 100));
    }
  }

  // Sanity: load the menu, confirm the game boots and the clock runs in play.
  await page.goto(origin);
  const menu = await waitForPhase('menu');
  if (menu.phase !== 'menu') throw new Error('expected menu phase');
  await page.keyboard.press('Enter');
  await waitForPhase('play');
  const a = await gameState();
  await new Promise(r => setTimeout(r, 500));
  const b = await gameState();
  if (!(b.clock < a.clock)) throw new Error('clock does not count down');
  console.log(`game boots: menu -> play, clock ${a.clock.toFixed(2)} -> ${b.clock.toFixed(2)}`);

  async function capture(path, startQuality = 89) {
    for (let quality = startQuality; quality >= 55; quality -= 4) {
      const bytes = await page.screenshot({ path, quality, type: 'jpeg' });
      if (bytes.length <= 262144) return quality;
    }
    throw new Error(`Screenshot over the competition byte limit: ${path}`);
  }
  await mkdir(resolve(root, 'screenshots'), { recursive: true });
  const views = [
    ['1-cover', 'play', 1], ['2-play', 'play', 2], ['3-goal', 'goal', 1], ['4-end', 'end', 1],
  ];
  let coverQuality;
  for (const [name, shot, seed] of views) {
    await page.goto(`${origin}/?shot=${shot}&seed=${seed}`);
    const s = await waitForPhase(shot);
    if (s.phase !== shot) throw new Error(`shot ${shot} gave phase ${s.phase}`);
    const quality = await capture(resolve(root, 'screenshots', name + '.jpg'));
    if (name === '1-cover') coverQuality = quality;
    console.log(`captured ${name}.jpg (shot=${shot} seed=${seed}, quality=${quality}, phase=${s.phase})`);
  }
  // Cover must be byte-repeatable for the same seed.
  await page.goto(origin + '/?shot=play&seed=1');
  await waitForPhase('play');
  const cover = await readFile(resolve(root, 'screenshots/1-cover.jpg'));
  const again = await page.screenshot({ quality: coverQuality, type: 'jpeg' });
  if (!cover.equals(again)) throw new Error('seeded cover bytes do not repeat');
  console.log('cover bytes repeat for seed=1');
  if (failures.length) throw new Error('page failures: ' + failures.join(' | '));
  console.log('PASS capture (4 screenshots, 0 errors, 0 failed requests)');
} finally {
  try { await browser?.close(); } finally { server?.kill(); }
}
