import { PITCH as F, TEAMS, WIDTH, HEIGHT, clamp, distance, randomFrom } from './config.js';

const INK = '#141225';
const WHITE = '#f7f3e9';
const DIM = '#b0a9c5';
const GOLD = '#ffe092';
const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  const scene = document.createElement('canvas');
  scene.width = WIDTH;
  scene.height = HEIGHT;
  const stadium = scene.getContext('2d');
  let sceneSeed;

  function rounded(ctx, x, y, w, h, r, fill, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function label(text, x, y, size, color = WHITE, align = 'left', weight = 750, family = FONT) {
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.font = `${weight} ${size}px ${family}`;
    c.fillStyle = color;
    c.fillText(text, x, y);
  }

  function path(ctx, points, fill, stroke, width = 1) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function ellipse(ctx, x, y, rx, ry, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function crest(team, x, y, scale = 1) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    const kit = TEAMS[team];
    path(c, [[-19,-13],[0,-21],[19,-13],[16,10],[0,21],[-16,10]], kit.dark, kit.color, 1.6);
    if (team === 0) {
      path(c, [[-13,-10],[-6,-5],[6,-5],[13,-10],[11,4],[0,13],[-11,4]], kit.color);
      path(c, [[-9,0],[-2,3],[0,10],[2,3],[9,0],[5,7],[0,12],[-5,7]], kit.light);
      path(c, [[-6,0],[-2,2],[1,2]], null, kit.dark, 1.4);
      path(c, [[6,0],[2,2]], null, kit.dark, 1.4);
    } else {
      path(c, [[-14,-4],[-6,-2],[0,3],[6,-2],[14,-4],[9,3],[0,10],[-9,3]], kit.light);
      path(c, [[-12,9],[-6,9],[-2,13],[4,13],[11,8]], null, kit.color, 1.7);
    }
    c.restore();
  }

  function crowd(ctx, seed, celebration = 0, time = 0) {
    const random = randomFrom(seed);
    const colors = ['#54526f', '#77708e', '#afb0c4', '#423d60', '#ee7a6c', '#74dbd2', '#d6b28b'];
    for (const lower of [false, true]) {
      const start = lower ? 689 : 101;
      for (let row = 0; row < 5; row++) {
        const y = start + row * 8;
        path(ctx, [[73,y+4],[1207,y+4]], null, row % 2 ? '#251f39' : '#342a47');
        for (let i = 0; i < 138; i++) {
          const x = 79 + i * 8.2 + random() * 5;
          const shade = colors[Math.floor(random() * colors.length)];
          const offset = random() * 4, size = 1.2 + random() * 1.1;
          const jump = celebration * Math.max(0, Math.sin(x * .06 + row + time * 13)) * 8;
          ellipse(ctx, x, y + offset + 2 - jump, size * 1.65, 2, shade);
          ellipse(ctx, x, y + offset - 1 - jump, size, size, shade);
        }
      }
    }
    for (let i = 0; i < 20; i++) {
      const x = 90 + i * 58 + random() * 25;
      const y = (i % 2 ? 120 : 712) - Math.sin(time * 10 + i) * celebration * 6;
      const color = TEAMS[x < WIDTH / 2 ? 0 : 1].color;
      path(ctx, [[x,y+11],[x,y-8]], null, '#d8d0de', 1);
      path(ctx, [[x,y-8],[x+14,y-10],[x+11,y-1],[x,y]], color);
    }
  }

  function paintGrass(ctx, seed) {
    const { left, right, top, bottom, cx, cy } = F;
    rounded(ctx, 62, 136, 1156, 549, 45, '#12372f', '#5c6863');
    rounded(ctx, 81, 145, 1118, 531, 30, '#195244');
    ctx.fillStyle = '#216a53';
    ctx.fillRect(left, top, right-left, bottom-top);
    for (let i = 0; i < 12; i++) {
      const stripe = (right - left) / 12;
      ctx.fillStyle = i % 2 ? '#20674f' : '#28735a';
      ctx.fillRect(left + stripe * i, top, stripe + .3, bottom - top);
    }
    const random = randomFrom(seed + 544);
    for (let i = 0; i < 9300; i++) {
      const x = 83 + random() * 1113, y = 148 + random() * 524;
      if ((x < 112 || x > 1169) && (y < 162 || y > 657)) continue;
      ctx.fillStyle = i % 2 ? '#c3f8cc12' : '#08292213';
      ctx.fillRect(x, y, 1 + random() * 3, 1);
    }
    const wash = ctx.createLinearGradient(0, top, 0, bottom);
    wash.addColorStop(0, '#a4ffd21c');
    wash.addColorStop(.42, '#fff2b005');
    wash.addColorStop(1, '#02271f49');
    ctx.fillStyle = wash;
    ctx.fillRect(left, top, right-left, bottom-top);
    ctx.strokeStyle = '#dbf3d9b3';
    ctx.lineWidth = 2;
    ctx.strokeRect(left, top, right-left, bottom-top);
    path(ctx, [[cx,top],[cx,bottom]], null, '#dbf3d9b3', 2);
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, 2 * Math.PI);
    ctx.stroke();
    ellipse(ctx, cx, cy, 3, 3, '#e0f1d8');
    for (const sign of [1, -1]) {
      const x = sign === 1 ? left : right;
      for (const [depth, half] of [[153, 149], [61, 99]]) {
        path(ctx, [[x,cy-half],[x+sign*depth,cy-half],[x+sign*depth,cy+half],[x,cy+half]], null, '#dbf3d9b3', 2);
      }
      ellipse(ctx, x + sign * 111, cy, 3, 3, '#e0f1d8');
      ctx.strokeStyle = '#dbf3d9b3';
      ctx.beginPath();
      const angle = sign === 1 ? 0 : Math.PI;
      ctx.arc(x + sign*111, cy, 61, angle - .81, angle + .81);
      ctx.stroke();
      for (const [y, start] of [[top,sign === 1 ? 0 : Math.PI/2],[bottom,sign === 1 ? -Math.PI/2 : Math.PI]]) {
        ctx.beginPath();
        ctx.arc(x, y, 15, start, start + Math.PI/2);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = left + 20 + i * 84;
      path(ctx, [[x,bottom+5],[x,bottom+9]], null, '#a1dec05e', 1);
    }
  }

  function bakeStadium(seed) {
    const bg = stadium.createLinearGradient(0, 0, 0, HEIGHT);
    bg.addColorStop(0, '#1c182e');
    bg.addColorStop(.54, '#251d3d');
    bg.addColorStop(1, '#141225');
    stadium.fillStyle = bg;
    stadium.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 12; i++) {
      rounded(stadium, 17+i*4, 98+i*3, 1246-i*8, 632-i*6, 91-i*3, null, i % 3 ? '#393151' : '#514261');
    }
    crowd(stadium, seed);
    paintGrass(stadium, seed);
    for (const x of [58, 1222]) {
      for (const y of [152, 666]) {
        const glow = stadium.createRadialGradient(x, y, 4, x, y, 94);
        glow.addColorStop(0, '#f8dfaa58');
        glow.addColorStop(1, '#fae9b000');
        stadium.fillStyle = glow;
        stadium.fillRect(x - 94, y - 94, 188, 188);
        rounded(stadium, x - 16, y - 3, 32, 6, 3, '#e9dbc0');
        for (let j = -12; j <= 12; j += 8) ellipse(stadium, x+j, y, 2.7, 2.1, '#fffde1');
      }
    }
  }

  function drawGoal(line, sign, flare) {
    const back = line + sign * F.depth;
    const y1 = F.cy - F.mouth, y2 = F.cy + F.mouth;
    path(c, [[line,y1],[back,y1+11],[back,y2+9],[line,y2]], '#0b322ca4', '#dceeeaaa');
    path(c, [[line,y1-17],[back,y1-7],[back,y2+9],[line,y2-17]], flare ? '#ffcb8152' : '#e0ffee14');
    c.save();
    c.strokeStyle = flare ? '#ffde9ba7' : '#deedf28a';
    c.lineWidth = .85;
    for (let n = 0; n <= 12; n++) {
      const y = y1 + n * (y2-y1)/12;
      const wave = flare * Math.sin(n * .7) * 5;
      path(c, [[line,y-17],[back+sign*wave,y-6],[back+sign*wave,y+10],[line,y]], null, c.strokeStyle, .85);
    }
    for (let n = 1; n <= 4; n++) {
      const q = n / 4;
      path(c, [[line+(back-line)*q,y1-17+10*q],[line+(back-line)*q,y2-17+10*q]], null, c.strokeStyle, .85);
    }
    c.restore();
    path(c, [[line,y1],[line,y1-17],[back,y1-8],[back,y2+8],[line,y2-17],[line,y2],[line,y2-17],[line,y1-17]], null,
      flare ? GOLD : '#f0f8ea', 3);
    ellipse(c,line,y1-17,3,3,WHITE);
    ellipse(c,line,y2-17,3,3,WHITE);
  }

  function drawPlayer(p, active, hovered, owner) {
    const kit = TEAMS[p.team], skin = ['#e9a37e','#ad695a','#f0ba92','#7d4c47','#c98b6a'][p.index];
    c.save();
    c.translate(p.x, p.y);
    if (active || hovered) {
      ellipse(c, 0, 2, 26, 17, active ? '#fee18b28' : '#ffd4a523');
      c.strokeStyle = active ? GOLD : kit.light;
      c.lineWidth = active ? 2.4 : 1.5;
      c.beginPath();
      c.ellipse(0, 2, 25, 16, 0, 0, 2*Math.PI);
      c.stroke();
    }
    if (owner) ellipse(c, 0, 4, 18, 10, '#fff3bc38');
    ellipse(c, 5, 8, 16, 8, '#082b2990');
    if (p.dive) c.rotate(p.diveDir * Math.min(1, p.dive * 6));
    const step = Math.sin(p.stride) * Math.min(4, Math.hypot(p.vx, p.vy)/45);
    for (const sign of [-1,1]) {
      const foot = sign * step;
      rounded(c, sign*5-3, 0, 6, 11+foot, 2, kit.shorts);
      rounded(c, sign*5-3, 6+foot, 6, 6, 2, kit.light);
      rounded(c, sign*5-4, 10+foot, 8, 4, 2, '#171a2b');
    }
    const shirt = p.keeper ? (p.team ? '#ad9df5' : '#f7c85e') : kit.color;
    for (const sign of [-1,1]) {
      ellipse(c, 12*sign, -5 + sign*step*.55, 3.6, 6, skin);
      ellipse(c, 10*sign, -9 + sign*step*.55, 4.4, 5.4, shirt);
    }
    rounded(c, -11, -15, 22, 19, 5, kit.dark, '#101d2db0');
    path(c, [[-9,-13],[9,-13],[10,-2],[2,2],[-10,0]], shirt);
    path(c, [[-8,-10],[-5,-10],[-6,1],[-9,0]], kit.light);
    label(String(p.number), 1, -5, 10, '#261c32', 'center', 900, MONO);
    ellipse(c, p.face.x * 3, -16 + p.face.y * 1.5, 6, 6.5, skin);
    ellipse(c, p.face.x * 1.5 - 1, -19, 5.5, 3.5, '#382437');
    if (active) {
      path(c, [[-7,-35],[7,-35],[0,-26]], GOLD, '#322338', 1.5);
      rounded(c,-15,21,30,5,2,'#171b29');
      rounded(c,-14,22,28*p.stamina,3,1,GOLD);
    }
    c.restore();
  }

  function drawBall(ball) {
    for (const point of ball.trail) {
      const alpha = clamp(1 - point.age / .27, 0, 1);
      ellipse(c, point.x, point.y - point.z * .62, 3 + alpha*4, 2 + alpha*3, `rgba(255,238,166,${alpha*.65})`);
    }
    const radius = 7.6 + ball.z * .052;
    ellipse(c, ball.x + 3, ball.y + 3, 9 + ball.z*.07, 4 + ball.z*.02, `rgba(7,31,30,${.60-ball.z*.004})`);
    c.save();
    c.translate(ball.x, ball.y - ball.z*.62);
    c.rotate(ball.spin);
    ellipse(c, 0, 0, radius+1, radius+1, '#26303d');
    ellipse(c, 0, 0, radius, radius, '#fff9e6');
    path(c, [[-3,-2],[0,-4],[4,-1],[3,3],[-1,4]], '#293248');
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI*2/3);
      ellipse(c, 0, -radius*.74, 2.1, 1.6, '#384256');
    }
    c.restore();
  }

  function drawHud(match) {
    rounded(c, 28, 23, 65, 60, 12, '#f9df9e');
    c.save();
    c.translate(60, 53);
    for (let i = 0; i < 4; i++) {
      path(c,[[-19+i*8,15],[-10+i*8,-15],[-4+i*8,-15],[-13+i*8,15]], INK);
    }
    c.restore();
    label('FLOODLIGHT',108,42,20,WHITE,'left',900);
    label('FIVE',108,67,21,GOLD,'left',950);
    label('NIGHT LEAGUE  /  5-A-SIDE',1250,41,13,DIM,'right',700,MONO);
    label('LANTERN YARD',1250,66,19,WHITE,'right',850);

    rounded(c, 305, 19, 670, 69, 15, '#29233e','#615270');
    rounded(c, 307, 20, 259, 67, 14, '#39263b');
    rounded(c, 714, 20, 259, 67, 14, '#1e3545');
    crest(0,341,53,.93);
    crest(1,939,53,.93);
    label(TEAMS[0].name,369,45,19,WHITE,'left',900);
    label('HOME',369,68,11,TEAMS[0].color,'left',810,MONO);
    label(TEAMS[1].name,912,45,19,WHITE,'right',900);
    label('AWAY',912,68,11,TEAMS[1].color,'right',810,MONO);
    rounded(c, 566, 20, 148, 67, 10, '#151324');
    label(String(match.score[0]), 587, 51, 33, TEAMS[0].color, 'center', 900, MONO);
    label(String(match.score[1]), 693, 51, 33, TEAMS[1].color, 'center', 900, MONO);
    const seconds = Math.ceil(match.clock);
    const clock = `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
    label(clock,640,44,21,WHITE,'center',850,MONO);
    label(match.phase === 'end' ? 'FINAL' : 'MATCH',640,67,10,GOLD,'center',850,MONO);

    rounded(c, 54, 742, 1172, 42, 10, '#211d34','#413650');
    const keys = [
      [72,'WASD / ↑←↓→','Move'],
      [268,'SHIFT','Sprint'],
      [415,'SPACE / J','Pass  ·  Hold to shoot'],
      [716,'CLICK','Teammate to pass  ·  Pitch to shoot']
    ];
    for (const [x, key, description] of keys) {
      const w = key.length * 8 + 15;
      rounded(c, x, 751, w, 24, 5, '#37304b');
      label(key,x + w/2,763,12,GOLD,'center',850,MONO);
      label(description,x + w+11,763,13,WHITE,'left',670);
    }
  }

  function drawCharge(match) {
    const p = match.control;
    if (!p || match.ball.owner !== p || match.charge < .14) return;
    const q = clamp((match.charge-.14)/.70,0,1);
    rounded(c,p.x-31,p.y-56,62,10,4,'#19172b','#fbe4b682');
    if (q > 0) rounded(c,p.x-29,p.y-54,58*q,6,3,GOLD);
  }

  function drawAction(match) {
    if (!match.action || match.phase !== 'play') return;
    rounded(c, 98, 618, 155, 30, 6, '#122e2be9','#9ae4ca87');
    ellipse(c, 113, 633, 3.5, 3.5, GOLD);
    label(match.action.text,126,633,11,WHITE,'left',850,MONO);
  }

  function drawOverlay(match) {
    if (match.phase === 'goal') {
      const team = TEAMS[match.scoringTeam];
      rounded(c,436,172,408,121,13,'#201932f5',team.color);
      crest(match.scoringTeam,477,224,1.25);
      label('GOAL!',523,214,49,GOLD,'left',950);
      label(match.scorer ? `#${match.scorer.number}  ·  ${team.name}` : team.name,525,255,15,WHITE,'left',850,MONO);
      label('THE YARD ROARS!',640,280,11,team.color,'center',850,MONO);
    }
    if (match.phase === 'kickoff') {
      rounded(c,535,185,210,42,9,'#211b35f5','#efdca18c');
      label('KICKOFF',640,206,17,GOLD,'center',900,MONO);
    }
    if (match.phase !== 'menu' && match.phase !== 'end') return;
    const menu = match.phase === 'menu';
    const result = match.score[0] === match.score[1] ? 'A DRAW AT THE YARD' :
      match.score[0] > match.score[1] ? 'CINDER FOXES WIN' : 'TIDELINE GULLS WIN';
    rounded(c, 413, 300, 454, 217, 19, '#12112266');
    rounded(c, 413, 291, 454, 217, 19, '#231b34fa','#8a738b');
    label(menu ? 'LANTERN YARD  /  NIGHT LEAGUE' : 'FINAL WHISTLE',640,321,13,GOLD,'center',850,MONO);
    label(menu ? 'FLOODLIGHT FIVE' : 'FULL TIME',640,367,menu ? 41 : 54,WHITE,'center',950);
    label(menu ? 'Cinder Foxes vs Tideline Gulls' : result,640,406,17,DIM,'center',750);
    rounded(c, 519, 439, 242, 44, 8, GOLD);
    label(menu ? 'ENTER  /  KICK OFF' : 'ENTER  /  REMATCH',640,460,15,INK,'center',950,MONO);
  }

  return function render(match, pointer) {
    if (sceneSeed !== match.seed) {
      sceneSeed = match.seed;
      bakeStadium(sceneSeed);
    }
    const cheer = match.phase === 'goal' ? clamp(match.timer / 1.5, 0, 1) : 0;
    c.drawImage(scene, 0, 0);
    if (cheer) {
      c.save();
      c.beginPath();
      c.rect(68,100,1144,35);
      c.rect(68,686,1144,43);
      c.clip();
      c.fillStyle = '#211a35';
      c.fillRect(68,100,1144,630);
      crowd(c, match.seed, cheer, match.visualTime);
      c.restore();
    }
    c.save();
    const shake = match.phase === 'goal' ? Math.max(0, match.timer-2.4)*10 : 0;
    c.translate(Math.sin(match.visualTime*57)*shake, Math.cos(match.visualTime*47)*shake*.55);
    drawGoal(F.left,-1,match.scoringTeam === 1 ? cheer : 0);
    drawGoal(F.right,1,match.scoringTeam === 0 ? cheer : 0);
    const ordered = [...match.players].sort((a,b) => a.y-b.y);
    for (const p of ordered) drawPlayer(p,p === match.control,
      Boolean(pointer && p.team === 0 && p !== match.control && distance(p,pointer) < 22),p === match.ball.owner);
    drawBall(match.ball);
    drawCharge(match);
    drawAction(match);
    c.restore();
    drawHud(match);
    drawOverlay(match);
  };
}
