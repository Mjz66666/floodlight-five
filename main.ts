import { cpSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const source = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
} satisfies DossierCaps;

function refusalDetails(dir: string): string[] {
  const details: string[] = [];
  let entries = 0;
  let bytes = 0;
  function inspectGame(relative = '') {
    for (const name of readdirSync(join(dir, 'game', relative)).sort()) {
      const path = relative ? `${relative}/${name}` : name;
      const stats = lstatSync(join(dir, 'game', path));
      entries++;
      const length = Buffer.byteLength(path);
      if (length > caps.game_path_max_bytes) details.push(`game/${path} has a ${length}-byte path (max ${caps.game_path_max_bytes})`);
      if (stats.isDirectory()) inspectGame(path);
      else if (stats.isFile()) bytes += stats.size;
      else details.push(`game/${path} must be a plain file or directory`);
    }
  }
  try {
    inspectGame();
    if (entries > caps.game_max_files) details.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
    if (bytes > caps.game_max_bytes) details.push(`game/ totals ${bytes} bytes (max ${caps.game_max_bytes})`);
  } catch (error) {
    details.push(`game/ cannot be inspected (${(error as Error).message})`);
  }
  try {
    const entry = lstatSync(join(dir, 'game/index.html'));
    if (!entry.isFile()) details.push('game/index.html must be a regular file');
    if (entry.size > INDEX_HTML_MAX_BYTES) details.push(`game/index.html is ${entry.size} bytes (max ${INDEX_HTML_MAX_BYTES})`);
  } catch {
    details.push('game/index.html is missing');
  }

  const png = Buffer.from([137,80,78,71,13,10,26,10]);
  try {
    const shots = readdirSync(join(dir, 'screenshots'), { withFileTypes: true })
      .filter(entry => entry.isFile() && !entry.name.startsWith('.')).map(entry => entry.name).sort();
    if (!shots.length) details.push('screenshots/ has no images');
    if (shots.length > caps.screenshots.max) details.push(`screenshots/ has ${shots.length} images (max ${caps.screenshots.max})`);
    for (const name of shots) {
      const path = join(dir, 'screenshots', name);
      const size = lstatSync(path).size;
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) details.push(`screenshots/${name} uses an invalid filename`);
      if (size > caps.screenshots.max_bytes) {
        details.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
        continue;
      }
      const header = readFileSync(path).subarray(0, 8);
      if (!header.equals(png) && header.subarray(0, 3).toString('hex') !== 'ffd8ff') {
        details.push(`screenshots/${name} has no JPEG or PNG signature`);
      }
    }
  } catch (error) {
    details.push(`screenshots/ cannot be inspected (${(error as Error).message})`);
  }
  return details;
}

mkdirSync(output, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  cpSync(join(source, folder), join(output, folder), { recursive: true });
}
try {
  const dossier = buildDossier(output, caps);
  writeFileSync(join(output, 'dossier.json'), dossier);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts could not write dossier.json. Build refusal: ${error.message}`);
  for (const detail of refusalDetails(output)) console.error(`  ${detail}`);
  process.exitCode = 1;
}
