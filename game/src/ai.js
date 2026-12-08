import { PITCH as F, clamp, direction, distance } from './config.js';

export function closestOutfield(players, ball, team) {
  return players.filter(p => p.team === team && !p.keeper)
    .reduce((best, p) => distance(p, ball) < distance(best, ball) ? p : best);
}

export function passTarget(player, players, aim) {
  let best = null, bestScore = -Infinity;
  for (const mate of players) {
    if (mate === player || mate.team !== player.team || mate.keeper) continue;
    const gap = distance(mate, player);
    const lane = direction(mate.x - player.x, mate.y - player.y);
    const alignment = lane.x * aim.x + lane.y * aim.y;
    if (gap > 380 || alignment < .58) continue;
    const pressure = Math.min(...players.filter(p => p.team !== player.team).map(p => distance(p, mate)));
    const value = alignment * 130 - gap * .07 + Math.min(100, pressure) * .35;
    if (value > bestScore) {
      best = mate;
      bestScore = value;
    }
  }
  return best;
}

function keeperPlan(player, ball) {
  const line = player.team ? F.right : F.left;
  const inward = player.team ? -1 : 1;
  const close = Math.abs(ball.x - line) < 215;
  let x = line + inward * (close ? 49 : 34);
  let y = F.cy + clamp((ball.y - F.cy) * .42, -59, 59);
  const eta = (x - ball.x) / (ball.vx || .01);
  const intercept = ball.y + ball.vy * eta;
  if (!ball.owner && eta > 0 && eta < .37 && Math.abs(intercept - F.cy) < F.mouth + 15) {
    y = intercept;
    if (Math.abs(y - player.y) > 13 && player.diveCooldown === 0) {
      player.dive = .27;
      player.diveDir = Math.sign(y - player.y);
      player.diveCooldown = .66;
    }
  }
  if (!ball.owner && Math.abs(ball.x - line) < 99 && Math.abs(ball.y - F.cy) < 88 && Math.abs(ball.vx) < 130) {
    x = ball.x;
    y = ball.y;
  }
  return { x, y, speed: player.dive ? 300 : 137 };
}

function supportPlan(player, ball, players) {
  const forward = player.team ? -1 : 1;
  const attack = ball.owner?.team === player.team;
  const lift = clamp((ball.x - F.cx) * .39, -185, 185) + forward * (attack ? 96 : 0);
  const wide = player.index === 1 || player.index === 2;
  const x = clamp(player.home.x + lift, F.left + 94, F.right - 94);
  let y = player.home.y + (ball.y - F.cy) * (wide ? .12 : .32);
  const marker = players.find(p => p.team !== player.team && Math.hypot(p.x - x, p.y - y) < 60);
  if (marker) y += marker.y < y ? 38 : -38;
  return { x, y: clamp(y, F.top + 30, F.bottom - 30), speed: attack ? 148 : 157 };
}

export function planAI(player, match, presser) {
  const { ball, players } = match;
  const forward = player.team ? -1 : 1;
  const end = player.team ? F.left : F.right;
  if (ball.owner === player) {
    const aim = { x: end + forward * 25, y: F.cy + (ball.y < F.cy ? 34 : -34) };
    const marker = players.find(p => p.team !== player.team && !p.keeper && distance(p, player) < 84);
    if (!player.keeper && Math.abs(end - player.x) < 280 && player.possession > .38) {
      return { kick: 'shot', aim, charge: .47 };
    }
    if (player.possession > (player.keeper ? .48 : .7) && (marker || player.keeper || player.possession > 2.3)) {
      const mate = passTarget(player, players, { x: forward, y: 0 });
      if (mate || player.keeper) return { kick: 'pass', aim: mate || { x: player.x + forward * 260, y: player.y + 115 } };
    }
    return { x: aim.x, y: clamp(F.cy + (player.y - F.cy) * .74 + (marker ? (marker.y <= player.y ? 59 : -59) : 0),
      F.top + 35, F.bottom - 35), speed: 154 };
  }
  if (player.keeper) return keeperPlan(player, ball);
  if (player === presser && ball.owner?.team !== player.team) {
    return { x: clamp(ball.x + ball.vx * .11, F.left + 14, F.right - 14),
      y: clamp(ball.y + ball.vy * .11, F.top + 14, F.bottom - 14), speed: 163 };
  }
  return supportPlan(player, ball, players);
}
