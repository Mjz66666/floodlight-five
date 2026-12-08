import { PITCH as F, FORMATION, NUMBERS, MOTION, clamp, direction, distance } from './config.js';

export function createPlayers() {
  return NUMBERS.flatMap((shirtNumbers, team) => shirtNumbers.map((number, index) => {
    const [lane, offset] = FORMATION[index];
    const home = { x: team ? F.right - lane : F.left + lane, y: F.cy + offset * (team ? -1 : 1) };
    return {
      ...home, home, team, index, number, keeper: index === 0, vx: 0, vy: 0,
      face: { x: team ? -1 : 1, y: 0 }, stamina: 1, stride: 0,
      dive: 0, diveDir: 0, diveCooldown: 0, possession: 0, exhausted: false
    };
  }));
}

export function createBall(x = F.cx, y = F.cy) {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, lock: 0, trail: [], sample: 0, spin: 0 };
}

export function movePlayer(player, vector, speed, dt) {
  const ease = Math.min(1, 13 * dt);
  player.vx += (vector.x * speed - player.vx) * ease;
  player.vy += (vector.y * speed - player.vy) * ease;
  if (Math.hypot(player.vx, player.vy) > 12) player.face = direction(player.vx, player.vy);
  player.x = clamp(player.x + player.vx * dt, F.left + 12, F.right - 12);
  player.y = clamp(player.y + player.vy * dt, F.top + 13, F.bottom - 13);
  player.stride += Math.hypot(player.vx, player.vy) * dt / 15;
  for (const timer of ['dive', 'diveCooldown']) player[timer] = Math.max(0, player[timer] - dt);
}

export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const gap = distance(a, b);
      if (gap >= 29) continue;
      const unit = gap > .01 ? direction(a.x - b.x, a.y - b.y) : { x: 1, y: 0 };
      const push = (29 - gap) * .47;
      for (const [p, sign] of [[a, 1], [b, -1]]) {
        p.x = clamp(p.x + push * unit.x * sign, F.left + 12, F.right - 12);
        p.y = clamp(p.y + push * unit.y * sign, F.top + 13, F.bottom - 13);
      }
    }
  }
}

export function strike(ball, player, target, kind, charge = 0) {
  const unit = direction(target.x - player.x, target.y - player.y);
  const aim = unit.x || unit.y ? unit : player.face;
  const speed = kind === 'pass' ? MOTION.pass : MOTION.shot * (.76 + .52 * charge);
  player.face = aim;
  ball.x = player.x + aim.x * 20;
  ball.y = player.y + aim.y * 20;
  ball.z = 0;
  ball.vx = aim.x * speed;
  ball.vy = aim.y * speed;
  ball.vz = kind === 'shot' ? 145 + charge * 75 : 0;
  ball.owner = null;
  ball.last = player;
  ball.lock = .22;
  ball.trail.length = 0;
  ball.sample = 0;
}

function collect(ball, player) {
  ball.owner = player;
  ball.last = player;
  ball.z = ball.vx = ball.vy = ball.vz = 0;
  ball.lock = .43;
  player.possession = 0;
}

function receiveBall(ball, players) {
  const candidates = players.filter(player => {
    const reach = player.dive ? 40 : player.keeper ? 20 : 18;
    const inDive = !player.dive || (ball.y - player.y) * player.diveDir >= -15;
    return ball.z <= (player.keeper ? 35 : 13) && player !== (ball.lock ? ball.last : null)
      && distance(player, ball) < (inDive ? reach : 18);
  });
  candidates.sort((a, b) => distance(a, ball) - distance(b, ball));
  if (candidates.length) collect(ball, candidates[0]);
}

export function advanceBall(ball, players, dt) {
  ball.lock = Math.max(0, ball.lock - dt);
  if (ball.owner) {
    const p = ball.owner;
    const sign = p.team ? -1 : 1;
    const nearEnd = p.x < F.left + 28 || p.x > F.right - 28;
    const footX = nearEnd ? -Math.sign(p.x - F.cx) : p.face.x || sign * .12;
    ball.x = clamp(p.x + footX * 20, F.left + 8, F.right - 8);
    ball.y = clamp(p.y + p.face.y * 19, F.top + 8, F.bottom - 8);
    p.possession += dt;
    const tackler = !ball.lock && players.find(other => other.team !== p.team && !other.keeper &&
      distance(other, p) < 34 && distance(other, ball) < 26);
    if (tackler) collect(ball, tackler);
  } else {
    const oldX = ball.x, oldY = ball.y, oldZ = ball.z;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0 || ball.vz > 0) ball.vz -= MOTION.gravity * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = ball.vz < -92 ? -ball.vz * .28 : 0;
    }
    const drag = Math.exp(-(ball.z > 1 ? .31 : 1.27) * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt / 13;

    if (ball.x < F.left || ball.x > F.right) {
      const line = ball.x < F.left ? F.left : F.right;
      const fraction = clamp((line - oldX) / (ball.x - oldX || 1), 0, 1);
      const lineY = oldY + (ball.y - oldY) * fraction;
      const lineZ = oldZ + (ball.z - oldZ) * fraction;
      if (Math.abs(lineY - F.cy) < F.mouth - 6 && lineZ < F.bar - 5) {
        return { team: line === F.right ? 0 : 1, y: lineY, player: ball.last };
      }
      ball.x = line;
      ball.vx *= -.64;
    }
    if (ball.y < F.top || ball.y > F.bottom) {
      ball.y = clamp(ball.y, F.top, F.bottom);
      ball.vy *= -.66;
    }
    receiveBall(ball, players);
  }
  ball.sample += dt;
  ball.trail = ball.trail.filter(point => (point.age += dt) < .27);
  if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 130 && ball.sample > .018) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, age: 0 });
    ball.sample = 0;
  }
  return null;
}
