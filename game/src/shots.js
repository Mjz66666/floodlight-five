import { PITCH as F, randomFrom } from './config.js';

const attack = [
  [159,410],[331,277],[425,558],[597,409],[839,262],
  [1111,391],[851,520],[915,324],[737,463],[1059,505]
];
const counter = [
  [160,414],[325,477],[338,264],[551,351],[716,544],
  [1124,409],[908,294],[899,556],[655,436],[459,505]
];

export function readShot(search) {
  const query = new URLSearchParams(search);
  const seed = Number(query.get('seed') ?? 1);
  const mode = query.get('shot');
  return { seed: Number.isFinite(seed) ? seed >>> 0 : 1,
    mode: ['start','play','goal','end'].includes(mode) ? mode : null };
}

export function stageShot(match, mode) {
  const random = randomFrom(match.seed);
  const variant = mode === 'play' && match.seed % 2 === 0;
  const layout = variant ? counter : attack;
  match.players.forEach((p,i) => {
    p.x = layout[i][0] + (random() - .5) * 18;
    p.y = layout[i][1] + (random() - .5) * 20;
    p.stride = random() * 9;
    p.vx = p.keeper ? 0 : (p.team ? -90 : 90);
    p.vy = (random() - .5) * 75;
  });
  match.score = [1, 1];
  match.clock = 76;
  match.phase = 'play';
  match.visualTime = 1.18;
  match.control = match.players[4];
  match.control.stamina = .73;
  const b = match.ball;
  b.x = variant ? 558 : 1014;
  b.y = variant ? 447 : 369;
  b.z = variant ? 0 : 32;
  b.spin = random() * 5;
  for (let i = 1; i <= 12; i++) {
    b.trail.push({
      x: b.x + i * (variant ? 11 : -12), y: b.y + i * (variant ? 3.1 : -5.8),
      z: variant ? 0 : Math.max(0, 32 - i * 2.6), age: i * .018
    });
  }
  match.action = { text: variant ? 'THROUGH PASS' : 'LIFTED SHOT', time: 1 };
  if (mode === 'goal') {
    match.phase = 'goal';
    match.score = [2,1];
    match.clock = 74;
    match.timer = 2.34;
    match.scorer = match.players[4];
    match.scoringTeam = 0;
    match.players[5].dive = .18;
    match.players[5].diveDir = 1;
    b.x = F.right + 22;
    b.y = F.cy - 40;
    b.z = 13;
    b.trail = b.trail.slice(0,8).map((p,i) => ({ ...p, x: b.x-i*12, y: b.y-i*2, z: b.z+i*1.7 }));
  }
  if (mode === 'start' || mode === 'end') {
    match.phase = mode === 'start' ? 'menu' : 'end';
    match.clock = mode === 'start' ? 120 : 0;
    match.score = mode === 'start' ? [0,0] : [3,2];
    b.trail = [];
    b.x = 877;
    b.y = 528;
    b.z = 0;
  }
}
