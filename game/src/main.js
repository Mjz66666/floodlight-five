import { MATCH_SECONDS, MOTION, PITCH as F, clamp, direction, distance } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { closestOutfield, passTarget, planAI } from './ai.js';
import { advanceBall, createBall, createPlayers, movePlayer, separatePlayers, strike } from './physics.js';
import { createRenderer } from './render.js';
import { readShot, stageShot } from './shots.js';

const canvas = document.querySelector('#arena');
const shot = readShot(location.search);
const audio = createAudio();
const input = createInput(canvas, audio.activate);
const render = createRenderer(canvas);

export const match = {
  seed: shot.seed, phase: 'menu', clock: MATCH_SECONDS, score: [0,0], players: createPlayers(), ball: createBall(),
  control: null, receiver: null, switchTime: 0, charge: 0, charging: false, action: null,
  timer: 0, scoringTeam: null, scorer: null, visualTime: 0
};

function kickoff(team) {
  match.players = createPlayers();
  match.ball = createBall();
  const captain = match.players[team * 5 + 4];
  captain.x = F.cx + (team ? 20 : -20);
  captain.y = F.cy;
  captain.face = { x: team ? -1 : 1, y: 0 };
  match.ball.owner = captain;
  match.ball.last = captain;
  match.ball.lock = .7;
  match.control = team === 0 ? captain : closestOutfield(match.players, match.ball, 0);
  match.receiver = null;
  match.switchTime = 0;
  match.charging = false;
  match.charge = 0;
  match.action = null;
  match.scoringTeam = null;
  match.phase = 'kickoff';
  match.timer = .95;
  audio.play('whistle');
}

function startMatch() {
  match.clock = MATCH_SECONDS;
  match.score = [0,0];
  kickoff(0);
}

function playerKick(player, target, kind, charge = 0) {
  strike(match.ball, player, target, kind, charge);
  audio.play(kind);
  if (player.team === 0 && !player.keeper) {
    match.action = { text: kind === 'pass' ? 'THROUGH PASS' : charge >= .4 ? 'POWER SHOT' : 'LIFTED SHOT', time: 1.15 };
    if (kind === 'pass' && target.team === 0 && !target.keeper) {
      match.receiver = target;
      match.switchTime = .92;
      match.control = target;
    }
  }
}

function aimAtGoal(player, aim, charge) {
  const suggestedY = player.y + (F.right - player.x) * aim.y * .57;
  const defaultY = player.y < F.cy ? F.cy + 44 : F.cy - 44;
  return { x: F.right + 15, y: aim.y ? clamp(suggestedY,F.cy-F.mouth+12,F.cy+F.mouth-12) :
    defaultY + Math.sign(defaultY-F.cy)*charge*9 };
}

function playerActions(dt, move) {
  const player = match.control;
  if (match.ball.owner !== player) {
    match.charge = 0;
    match.charging = false;
    return;
  }
  const aim = move.x || move.y ? move : player.face;
  if (input.click) {
    const target = match.players.find(p => p !== player && p.team === 0 && distance(p,input.click) < 25);
    if (target) playerKick(player,target,'pass');
    else if (input.click.x >= F.left-F.depth && input.click.x <= F.right+F.depth &&
      input.click.y >= F.top && input.click.y <= F.bottom) playerKick(player,input.click,'shot',.36);
    match.charge = 0;
    match.charging = false;
    return;
  }
  if (input.pressed) match.charging = true;
  if (!match.charging) return;
  if (input.held()) match.charge = Math.min(.84, match.charge+dt);
  if (!input.released) return;
  const charge = clamp((match.charge-.14)/.70,0,1);
  const target = match.charge < .19 ? passTarget(player,match.players,aim) : null;
  if (target) playerKick(player,target,'pass');
  else playerKick(player,aimAtGoal(player,aim,charge),'shot',charge);
  match.charge = 0;
  match.charging = false;
}

function playTick(dt) {
  const { players, ball } = match;
  const nearest = closestOutfield(players,ball,0);
  match.switchTime = Math.max(0,match.switchTime-dt);
  const current = match.control;
  if (ball.owner?.team === 0 && !ball.owner.keeper) match.control = ball.owner;
  else if (match.switchTime && !ball.owner) match.control = match.receiver;
  else if (!current || distance(current,ball) > distance(nearest,ball) + 13) match.control = nearest;

  const pressers = [nearest,closestOutfield(players,ball,1)];
  const controlled = match.control;
  const move = input.move();
  playerActions(dt,move);
  for (const player of players) {
    if (player === controlled) {
      const sprint = input.sprint() && !player.exhausted && (move.x || move.y);
      player.stamina = clamp(player.stamina + (sprint ? -.29 : .20) * dt,0,1);
      if (player.stamina <= 0) player.exhausted = true;
      if (player.stamina >= .26) player.exhausted = false;
      const dribble = ball.owner === player ? .88 : 1;
      const charging = match.charging ? .68 : 1;
      movePlayer(player,move,(sprint ? MOTION.sprint : MOTION.run)*dribble*charging,dt);
      continue;
    }
    player.stamina = Math.min(1,player.stamina + .20*dt);
    if (player.stamina >= .26) player.exhausted = false;
    const plan = planAI(player,match,pressers[player.team]);
    if (plan.kick) {
      playerKick(player,plan.aim,plan.kick,plan.charge);
      movePlayer(player,{ x: 0, y: 0 },0,dt);
      continue;
    }
    const gap = distance(player,plan);
    movePlayer(player,direction(plan.x-player.x,plan.y-player.y),Math.min(plan.speed,gap*7),dt);
  }

  separatePlayers(players);
  match.clock = Math.max(0,match.clock-dt);
  if (match.action && (match.action.time -= dt) <= 0) match.action = null;
  const goal = advanceBall(ball,players,dt);
  if (goal) {
    match.score[goal.team]++;
    match.scoringTeam = goal.team;
    match.scorer = goal.player?.team === goal.team ? goal.player : null;
    match.phase = 'goal';
    match.timer = 2.85;
    ball.x = goal.team === 0 ? F.right + 21 : F.left - 21;
    ball.y = goal.y;
    ball.z = Math.min(ball.z,19);
    audio.play('goal');
  } else if (match.clock <= 0) finishMatch();
}

function finishMatch() {
  match.phase = 'end';
  match.charge = 0;
  match.scoringTeam = null;
  audio.play('whistle');
}

function update(dt) {
  match.visualTime += dt;
  if (match.phase === 'menu' || match.phase === 'end') {
    const startButton = input.click && input.click.x >= 519 && input.click.x <= 761 &&
      input.click.y >= 439 && input.click.y <= 483;
    if (input.start || startButton) startMatch();
  } else if (match.phase === 'kickoff') {
    if ((match.timer -= dt) <= 0) match.phase = 'play';
  } else if (match.phase === 'goal') {
    if ((match.timer -= dt) <= 0) {
      if (match.clock <= 0) finishMatch();
      else kickoff(1 - match.scoringTeam);
    }
  } else playTick(dt);
  input.clear();
}

if (shot.mode) {
  stageShot(match,shot.mode);
  render(match,null);
} else {
  stageShot(match,'start');
  let last = performance.now(), accumulator = 0;
  const tick = 1/120;
  function frame(now) {
    accumulator += Math.min(.08,(now-last)/1000);
    last = now;
    while (accumulator >= tick) {
      update(tick);
      accumulator -= tick;
    }
    render(match,input.pointer);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
