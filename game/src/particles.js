// Pocket Cup Soccer — particles.js
// One job: short-lived visual juice — goal confetti, kick puffs, ball trail, goal
// flash. A Particle is { x, y, vx, vy, life, maxLife, size, color, shape, gravity }.
// The crowd wave lives in render.js; this file only owns flying bits.

import { makeRng } from './random.js';

export function makeParticles(seed = 7) {
  return { list: [], rng: makeRng(seed) };
}

/** Burst of confetti from a point (goal celebration). */
export function burstConfetti(ps, x, y, count = 160) {
  const colors = ['#ffd23f', '#ff5c5c', '#4fc3ff', '#7dff8a', '#ff8ad8', '#ffffff'];
  for (let i = 0; i < count; i++) {
    const a = ps.rng() * Math.PI * 2;
    const sp = 120 + ps.rng() * 420;
    ps.list.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 260,
      life: 0,
      maxLife: 1.4 + ps.rng() * 1.2,
      size: 4 + ps.rng() * 5,
      color: colors[Math.floor(ps.rng() * colors.length)],
      shape: ps.rng() < 0.5 ? 'rect' : 'circle',
      gravity: 620,
      spin: (ps.rng() - 0.5) * 12,
      rot: ps.rng() * Math.PI,
    });
  }
}

/** Small puff of grass/dust where a foot struck the ball. */
export function puff(ps, x, y, count = 8) {
  for (let i = 0; i < count; i++) {
    const a = ps.rng() * Math.PI * 2;
    const sp = 40 + ps.rng() * 90;
    ps.list.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 30,
      life: 0,
      maxLife: 0.35 + ps.rng() * 0.25,
      size: 3 + ps.rng() * 4,
      color: 'rgba(255,255,255,0.7)',
      shape: 'circle',
      gravity: -40,
      spin: 0,
      rot: 0,
    });
  }
}

/** A fading trail dot behind a fast ball. */
export function trailDot(ps, x, y) {
  ps.list.push({
    x, y,
    vx: 0, vy: 0,
    life: 0, maxLife: 0.25,
    size: 7,
    color: 'rgba(255,255,255,0.55)',
    shape: 'circle',
    gravity: 0,
    spin: 0,
    rot: 0,
  });
}

/** Advance all particles; drop the dead ones. */
export function stepParticles(ps, dt) {
  for (const p of ps.list) {
    p.life += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }
  ps.list = ps.list.filter((p) => p.life < p.maxLife);
}

/** Draw every live particle. */
export function drawParticles(ctx, ps) {
  for (const p of ps.list) {
    const t = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, t));
    ctx.fillStyle = p.color;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * t, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
