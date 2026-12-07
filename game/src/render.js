// Pocket Cup Soccer — render.js
// One job: everything the eye sees, drawn on one canvas. No game logic lives here:
// it reads the Match and draws the stands + crowd, the pitch with its markings,
// the goals, the players, the ball (with its shadow and height), the scoreboard,
// the HUD, and the menu / goal / half-time / full-time / paused overlays.

import { BALL_R, CROWD, DIFFICULTIES, GOAL, KIT_CHOICES, PITCH, TEAMS, VIEW } from './config.js';
import { makeRng } from './random.js';
import { drawParticles } from './particles.js';

const GOALKEEPER_KIT = { home: '#ffd23f', away: '#ff9d00' };

// ---- menu layout (shared by the renderer and the click handling in main.js) ----
export function menuLayout() {
  const bw = 200;
  const bh = 54;
  const gap = 20;
  const total = bw * 3 + gap * 2;
  const x0 = (VIEW.width - total) / 2;
  const difficulties = Object.keys(DIFFICULTIES).map((key, i) => ({
    key,
    x: x0 + i * (bw + gap),
    y: 332,
    w: bw,
    h: bh,
  }));
  const kits = KIT_CHOICES.map((k, i) => ({
    index: i,
    x: VIEW.width / 2 - 150 + i * 100,
    y: 448,
    r: 26,
    kit: k,
  }));
  return {
    difficulties,
    kits,
    start: { x: VIEW.width / 2 - 150, y: 528, w: 300, h: 68 },
  };
}

export function fulltimeLayout() {
  return { again: { x: VIEW.width / 2 - 150, y: 560, w: 300, h: 62 } };
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function halfLabel(match) {
  return match.half === 1 ? '1ST HALF' : '2ND HALF';
}

// ---- crowd: one seeded layout, built once ----
let crowdDots = null;
function buildCrowd() {
  if (crowdDots) return crowdDots;
  const rng = makeRng(99);
  const dots = [];
  const add = (x0, y0, x1, y1) => {
    for (let y = y0; y < y1; y += CROWD.gapY) {
      for (let x = x0; x < x1; x += CROWD.gapX) {
        dots.push({
          x: x + (rng() - 0.5) * 6,
          y: y + (rng() - 0.5) * 5,
          color: CROWD.palette[Math.floor(rng() * CROWD.palette.length)],
          phase: rng() * Math.PI * 2,
          r: 2.6 + rng() * 1.8,
        });
      }
    }
  };
  // Stands: the border around the pitch, kept off the ad boards and scoreboard.
  add(14, 58, VIEW.width - 14, PITCH.y - 34); // top stand
  add(14, PITCH.y + PITCH.h + 34, VIEW.width - 14, VIEW.height - 12); // bottom stand
  add(12, PITCH.y + 6, PITCH.x - 34, PITCH.y + PITCH.h - 6); // left stand
  add(PITCH.x + PITCH.w + 34, PITCH.y + 6, VIEW.width - 12, PITCH.y + PITCH.h - 6); // right stand
  crowdDots = dots;
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function teamColors(match, key) {
  if (key === 'home') {
    const k = KIT_CHOICES[match.kitChoice];
    return { kit: k.kit, dark: k.kitDark, trim: k.trim };
  }
  return { kit: TEAMS.away.kit, dark: TEAMS.away.kitDark, trim: TEAMS.away.trim };
}

// ---- the whole scene ----
export function drawScene(ctx, match, particles, ui) {
  const time = ui.time;
  drawStands(ctx, match, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, match, time);
  drawBall(ctx, match.ball, time);
  drawParticles(ctx, particles);
  drawScoreboard(ctx, match);
  if (match.phase === 'playing' || match.phase === 'deadball') drawHud(ctx, match);
  if (match.phase === 'goal') drawGoalBanner(ctx, match);
  if (match.phase === 'halftime') drawCenterBanner(ctx, 'HALF TIME', `${match.score.home} — ${match.score.away}`);
  if (match.phase === 'paused') drawPaused(ctx);
  if (match.phase === 'menu') drawMenu(ctx, match, ui);
  if (match.phase === 'fulltime') drawFulltime(ctx, match, ui);
}

function drawStands(ctx, match, time) {
  ctx.fillStyle = '#101d16';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const excite = match.crowdExcite;
  for (const d of buildCrowd()) {
    const bounce = excite > 0.05 ? -Math.abs(Math.sin(time * 9 + d.phase)) * 7 * excite : 0;
    ctx.fillStyle = d.color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(d.x, d.y + bounce, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ad boards between the stands and the pitch.
  const boards = [
    { text: 'POCKET CUP', color: '#123a6e' },
    { text: 'MAKE.FUN', color: '#6e1a1a' },
    { text: 'STRIKER ENERGY', color: '#14532d' },
    { text: 'POCKET CUP', color: '#123a6e' },
  ];
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bw = PITCH.w / boards.length;
  boards.forEach((b, i) => {
    ctx.fillStyle = b.color;
    ctx.fillRect(PITCH.x + i * bw, PITCH.y - 26, bw - 4, 20);
    ctx.fillRect(PITCH.x + i * bw, PITCH.y + PITCH.h + 6, bw - 4, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.text, PITCH.x + i * bw + (bw - 4) / 2, PITCH.y - 16);
    ctx.fillText(b.text, PITCH.x + i * bw + (bw - 4) / 2, PITCH.y + PITCH.h + 16);
  });
}

function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  ctx.fillStyle = '#2f9e44';
  ctx.fillRect(x, y, w, h);
  // Mowing stripes.
  ctx.fillStyle = '#2b9240';
  const stripes = 11;
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillRect(x + (i * w) / stripes, y, w / stripes, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), y + h / 2 - 190, 150, 380);
    ctx.strokeRect(Math.min(gx, gx + dir * 64), y + h / 2 - 110, 64, 220);
    ctx.beginPath();
    ctx.arc(gx + dir * 150, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 150, y + h / 2, 78, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
    // Corner arcs (quarter circles inside the pitch).
    const corners = [
      { cx: x, cy: y, a0: 0, a1: Math.PI / 2 },
      { cx: x + w, cy: y, a0: Math.PI / 2, a1: Math.PI },
      { cx: x, cy: y + h, a0: -Math.PI / 2, a1: 0 },
      { cx: x + w, cy: y + h, a0: Math.PI, a1: Math.PI * 1.5 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 18, c.a0, c.a1);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? -1 : 1;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gx + dir * GOAL.depth), cy - GOAL.width / 2, GOAL.depth, GOAL.width);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const ny = cy - GOAL.width / 2 + (i * GOAL.width) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, ny);
      ctx.lineTo(gx + dir * GOAL.depth, ny);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, cy - GOAL.width / 2);
    ctx.lineTo(gx, cy + GOAL.width / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx, cy - GOAL.width / 2, GOAL.post, 0, Math.PI * 2);
    ctx.arc(gx, cy + GOAL.width / 2, GOAL.post, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawPlayers(ctx, match, time) {
  const all = [...match.teams.home, ...match.teams.away];
  // Keepers and ball carrier last, so they draw on top.
  const ordered = [...all].sort((a, b) => (a === match.ball.owner ? 1 : 0) - (b === match.ball.owner ? 1 : 0));
  for (const p of ordered) {
    const colors = p.role === 'GK'
      ? { kit: GOALKEEPER_KIT[p.team], dark: '#333333', trim: '#ffffff' }
      : teamColors(match, p.team);
    const isControlled = p === match.controlled && match.phase !== 'menu';
    // Selection ring + "YOU" tag for the human's player.
    if (isControlled) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('YOU', p.x, p.y - 28);
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 12, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = colors.kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors.dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Facing tick (the direction the player runs / will shoot).
    ctx.strokeStyle = colors.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.facing) * 13, p.y + Math.sin(p.facing) * 13);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = colors.trim;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // Stamina ring for the controlled player, draining while sprinting.
    if (isControlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = p.stamina > 30 ? '#7dff8a' : '#ff5c5c';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBall(ctx, ball, time) {
  const speed = Math.hypot(ball.vx, ball.vy);
  // Shadow shrinks and fades as the ball rises (z is always >= 0; clamp anyway).
  const shScale = Math.min(1, Math.max(0.35, 1 - ball.z / 220));
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 8, BALL_R * shScale + 3, (BALL_R * shScale + 3) * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  // Ball: white with black patches, spinning with its speed.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const spin = time * (2 + speed / 120);
  ctx.fillStyle = '#222222';
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 5, by + Math.sin(a) * 5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, match) {
  const home = teamColors(match, 'home');
  const w = 460;
  const h = 52;
  const x = (VIEW.width - w) / 2;
  const y = 12;
  ctx.fillStyle = 'rgba(10,16,12,0.85)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Home name + colour chip.
  ctx.fillStyle = home.kit;
  ctx.fillRect(x + 12, y + 16, 14, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AZU', x + 32, y + h / 2 + 1);
  // Away name + colour chip.
  ctx.fillStyle = TEAMS.away.kit;
  ctx.fillRect(x + w - 26, y + 16, 14, 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CRI', x + w - 32, y + h / 2 + 1);
  // Score, big in the middle.
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score.home} — ${match.score.away}`, x + w / 2, y + h / 2 - 7);
  // Clock + half under the score.
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  const label = match.phase === 'fulltime'
    ? 'FULL TIME'
    : `${halfLabel(match)}  ${formatClock(match.clock)}`;
  ctx.fillText(label, x + w / 2, y + h - 11);
}

function drawHud(ctx, match) {
  // Shot charge bar above the controlled player.
  if (match.charging && match.ball.owner === match.controlled) {
    const p = match.controlled;
    const w = 64;
    const x = p.x - w / 2;
    const y = p.y - 46;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 2, y - 2, w + 4, 12, 5);
    ctx.fill();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#7dff8a');
    grad.addColorStop(0.6, '#ffd23f');
    grad.addColorStop(1, '#ff5c5c');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * match.charge, 8);
  }
  // Controls hint, bottom centre, on a dark bar so the crowd never eats it.
  const hint = match.phase === 'deadball'
    ? `${match.deadBall.kind === 'throw' ? 'Throw-in' : 'Goal kick'} — ${match.deadBall.team === 'home' ? 'your ball' : 'their ball'}`
    : 'WASD / Arrows move · SHIFT sprint · SPACE hold to shoot, release to strike · K pass · L switch player · P pause · M mute';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, VIEW.width / 2 - 490, VIEW.height - 38, 980, 24, 8);
  ctx.fill();
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(hint, VIEW.width / 2, VIEW.height - 26);
}

function drawGoalBanner(ctx, match) {
  const scorer = match.lastScorer === 'home' ? 'AZURE FC' : 'CRIMSON UTD';
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const pop = 1 + Math.sin(Math.min(1, match.phaseT * 4) * Math.PI) * 0.06;
  ctx.translate(VIEW.width / 2, 300);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = match.lastScorer === 'home' ? '#ffd23f' : '#ff5c5c';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(`${scorer}  ·  ${match.score.home} — ${match.score.away}`, 0, 78);
  ctx.restore();
}

function drawCenterBanner(ctx, big, small) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(big, VIEW.width / 2, 320);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(small, VIEW.width / 2, 390);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', VIEW.width / 2, 360);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#cfd8dc';
  ctx.fillText('Press P to resume', VIEW.width / 2, 420);
  ctx.restore();
}

function drawMenu(ctx, match, ui) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,10,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const layout = menuLayout();
  const mx = ui.mouse.x;
  const my = ui.mouse.y;
  const hover = (r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('POCKET CUP', VIEW.width / 2, 130);
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('S O C C E R', VIEW.width / 2, 188);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#d7e5da';
  ctx.fillText('Azure FC vs Crimson Utd  ·  5-a-side  ·  two 90-second halves', VIEW.width / 2, 232);
  ctx.fillText('Score more than them before the whistle. That is the whole job.', VIEW.width / 2, 258);

  // Difficulty.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fb3a6';
  ctx.fillText('DIFFICULTY', VIEW.width / 2, 312);
  for (const b of layout.difficulties) {
    const d = DIFFICULTIES[b.key];
    const selected = match.difficulty === b.key;
    ctx.fillStyle = selected ? '#ffd23f' : hover(b) ? '#2c4636' : 'rgba(255,255,255,0.1)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.fillStyle = selected ? '#122019' : '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(d.label, b.x + b.w / 2, b.y + 20);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#3d4a42' : '#9fb3a6';
    ctx.fillText(d.desc, b.x + b.w / 2, b.y + 40);
  }

  // Kit colours.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fb3a6';
  ctx.fillText('YOUR KIT', VIEW.width / 2, 424);
  for (const k of layout.kits) {
    ctx.fillStyle = k.kit.kit;
    ctx.beginPath();
    ctx.arc(k.x, k.y, k.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = match.kitChoice === k.index ? 4 : 2;
    ctx.strokeStyle = match.kitChoice === k.index ? '#ffd23f' : 'rgba(255,255,255,0.6)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(k.kit.name, k.x, k.y + k.r + 16);
  }

  // Start button.
  const s = layout.start;
  ctx.fillStyle = hover(s) ? '#ffdf6b' : '#ffd23f';
  roundRect(ctx, s.x, s.y, s.w, s.h, 12);
  ctx.fill();
  ctx.fillStyle = '#122019';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('▶  KICK OFF', s.x + s.w / 2, s.y + s.h / 2 + 1);

  // Controls.
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#d7e5da';
  ctx.fillText('Move  WASD / Arrows      Sprint  SHIFT      Shoot  hold SPACE, release to strike', VIEW.width / 2, 636);
  ctx.fillText('Pass  K      Switch player  L      Pause  P      Mute  M', VIEW.width / 2, 662);
  ctx.fillStyle = '#8fa89a';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('No downloads, no accounts — just you, a ball, and ninety seconds a half.', VIEW.width / 2, 700);
  ctx.restore();
}

function drawFulltime(ctx, match, ui) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,10,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const home = match.score.home;
  const away = match.score.away;
  const result = home > away ? 'YOU WIN!' : home < away ? 'CRIMSON UTD WIN' : 'IT’S A DRAW';
  const color = home > away ? '#ffd23f' : home < away ? '#ff5c5c' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#9fb3a6';
  ctx.fillText('FULL TIME', VIEW.width / 2, 190);
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.fillText(result, VIEW.width / 2, 260);
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`AZURE FC  ${home} — ${away}  CRIMSON UTD`, VIEW.width / 2, 340);
  // Match stats.
  const s = match.stats;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#d7e5da';
  ctx.fillText(`Shots ${s.shots}   ·   Passes ${s.passes}   ·   Tackles ${s.tackles}   ·   Goals ${s.goals}`, VIEW.width / 2, 410);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#9fb3a6';
  ctx.fillText('Two 90-second halves. The crowd has gone home. The ball has not.', VIEW.width / 2, 452);
  // Play again button.
  const b = fulltimeLayout().again;
  const hov = ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w && ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h;
  ctx.fillStyle = hov ? '#ffdf6b' : '#ffd23f';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#122019';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('↻  PLAY AGAIN', b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#8fa89a';
  ctx.fillText('or press ENTER', VIEW.width / 2, b.y + b.h + 28);
  ctx.restore();
}
