import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildDossier } from '../vendor/makefun-game.ts';

const output = resolve(process.argv[2] ?? 'out');
const game = join(output,'game');
const caps = { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993, game_max_bytes: 50331648, game_path_max_bytes: 1000 };
let failed = false;
function report(check, pass, detail) {
  failed ||= !pass;
  console.log(`${pass ? 'PASS' : 'FAIL'} ${check} — ${detail}`);
}

function walk(root) {
  return readdirSync(root).sort().flatMap(name => {
    const path = join(root,name), stat = lstatSync(path);
    return [{ path, stat }, ...(stat.isDirectory() ? walk(path) : [])];
  });
}
const files = walk(game);
const all = walk(output);
const total = entries => entries.reduce((sum,{stat}) => sum + (stat.isFile() ? stat.size : 0), 0);
const longest = Math.max(...files.map(({path}) => Buffer.byteLength(relative(game,path))));
const index = lstatSync(join(game,'index.html'));
const plain = all.every(({stat}) => stat.isDirectory() || stat.isFile());
report('game_files', plain && files.length <= 993 && total(files) <= 50331648 && longest <= 1000 &&
  index.isFile() && index.size <= 1048576 && all.length <= 1000 && total(all) <= 67108864,
`${files.length}/993 game entries, ${total(files)}/50331648 B, longest path ${longest}/1000 B, index ${index.size}/1048576 B, output ${all.length}/1000 entries and ${total(all)}/67108864 B`);

const source = files.filter(({path,stat}) => stat.isFile() && /\.(?:html|m?js)$/.test(path));
const js = source.filter(({path}) => /\.m?js$/.test(path));
const parseErrors = js.filter(({path}) => spawnSync(process.execPath,['--input-type=module','--check'],{input:readFileSync(path)}).status !== 0);
report('js_parses', !parseErrors.length, `${js.length - parseErrors.length}/${js.length} modules parse`);

const badReferences = [];
let references = 0;
for (const {path} of source) {
  const body = readFileSync(path,'utf8');
  if (/https?:\/\/|\beval\s*\(|\bnew\s+Function\b|serviceWorker|document\.cookie/i.test(body)) {
    badReferences.push(relative(game,path));
  }
  // This project uses quoted HTML attributes and literal relative ES imports.
  const referencesInFile = path.endsWith('.html')
    ? body.matchAll(/\b(?:src|href)\s*=\s*['"]([^'"]+)['"]/gi)
    : body.matchAll(/\b(?:from\s+|import\s*\(?\s*)['"]([^'"]+)['"]/g);
  for (const [,specifier] of referencesInFile) {
    references++;
    if (specifier.startsWith('data:')) continue;
    const target = specifier.startsWith('/') ? resolve(game,`.${specifier}`) : resolve(dirname(path),specifier);
    const localSpecifier = path.endsWith('.html') || /^\.{1,2}\//.test(specifier) || /^\/(?!\/)/.test(specifier);
    if (!localSpecifier || !target.startsWith(game+sep) || !files.some(entry => entry.path === target && entry.stat.isFile())) {
      badReferences.push(`${relative(game,path)} → ${specifier}`);
    }
  }
}
report('references', !badReferences.length, `${references} references in ${source.length} files, ${badReferences.length} violations ${badReferences.join(', ')}`.trim());

let shots = [];
let images = [];
try {
  shots = readdirSync(join(output,'screenshots')).sort();
  for (const name of shots) {
    const path = join(output,'screenshots',name);
    const stat = lstatSync(path);
    // Pillow decodes the whole image to enforce the same dimensions and size rules as the gate.
    const decode = spawnSync('python3',['-c',[
      'import sys',
      'from PIL import Image, ImageFile',
      'ImageFile.LOAD_TRUNCATED_IMAGES = False',
      'with Image.open(sys.argv[1]) as image:',
      '    image.load()',
      '    print(image.format, *image.size)'
    ].join('\n'),path],{encoding:'utf8'});
    const [format,w,h] = (decode.stdout ?? '').trim().split(' ');
    const valid = decode.status === 0 && ['PNG','JPEG'].includes(format) && Math.max(w,h) <= 1280 &&
      Math.min(w,h) >= 480 && stat.size <= 262144 && stat.isFile() && /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name);
    images.push({ valid, detail: `${name} ${w ?? '?'}×${h ?? '?'} ${stat.size} B` });
  }
} catch (error) {
  images.push({ valid:false, detail:error.message });
}
report('screenshots', shots.length >= 3 && shots.length <= 4 && images.every(image => image.valid),
  `${shots.length} images (3–4 required)${images.length ? ', '+images.map(image => image.detail).join(', ') : ''}`);

try {
  const dossier = readFileSync(join(output,'dossier.json'));
  const fresh = buildDossier(output,caps);
  const same = dossier.equals(fresh);
  report('dossier_matches', same && dossier.length <= 1572864, `${dossier.length}/1572864 B, fresh rebuild ${same ? 'identical' : 'differs'}`);
} catch (error) {
  report('dossier_matches',false,error.message);
}
process.exitCode = Number(failed);
