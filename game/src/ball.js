// Pocket Cup Soccer — ball.js
// One job: the ball. A Ball is { x, y, z, vx, vy, vz, owner }. z is height above the
// ground (for rising shots); the shadow is drawn at (x, y) and the ball at (x, y - z).
// This file moves it, bounces it off posts, and reports goals and dead balls.

import { BALL, BALL_R, GOAL, PITCH } from './config.js';

export function makeBall(pitch) {
  return {
    x: pitch.x + pitch.w / 2,
    y: pitch.y + pitch.h / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the Player dribbling it, or null when loose
  };
}

/** A ball on the ground rolls with friction; a ball in the air arcs under gravity. */
export function stepBall(ball, dt) {
  if (ball.owner) return; // dribbling is handled by match.js (ball rides the carrier)
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: gravity always runs while the ball is up or moving up/down, and the
  // ground always catches it — z never goes below 0, so the shadow never explodes.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) < 120 ? 0 : -ball.vz * 0.45; // bounce, or settle
    }
  }
  const damp = Math.exp(-(ball.z > 0 ? BALL.airFriction : BALL.friction) * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > BALL.maxSpeed) {
    ball.vx = (ball.vx / sp) * BALL.maxSpeed;
    ball.vy = (ball.vy / sp) * BALL.maxSpeed;
  }
}

/**
 * Posts and goal lines. Returns 'goal-home' | 'goal-away' | 'post' | 'out-top' |
 * 'out-bottom' | 'out-left' | 'out-right' | null. The ball only crosses a goal line
 * inside the mouth; outside the mouth the end line is a wall (goal kick follows).
 */
export function checkBoundaries(ball) {
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const cy = PITCH.y + PITCH.h / 2;
  const mouthTop = cy - GOAL.width / 2;
  const mouthBottom = cy + GOAL.width / 2;
  const r = BALL_R;

  // Goals only count for a struck ball: a carried ball can never cross the line.
  if (ball.z < 40 && !ball.owner) {
    if (ball.x - r <= left && ball.y > mouthTop && ball.y < mouthBottom) return 'goal-away';
    if (ball.x + r >= right && ball.y > mouthTop && ball.y < mouthBottom) return 'goal-home';
  }
  // Posts: a ball hitting a post pings off it.
  for (const py of [mouthTop, mouthBottom]) {
    for (const px of [left, right]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      if (d < r + GOAL.post && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = px + nx * (r + GOAL.post);
        ball.y = py + ny * (r + GOAL.post);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.82;
          ball.vy *= 0.82;
        }
        return 'post';
      }
    }
  }
  // Touchlines (top/bottom): out of play.
  if (ball.y - r <= top) {
    ball.y = top + r;
    return 'out-top';
  }
  if (ball.y + r >= bottom) {
    ball.y = bottom - r;
    return 'out-bottom';
  }
  // End lines outside the mouth: wall, ball stays in.
  if (ball.x - r <= left) {
    ball.x = left + r;
    ball.vx = Math.abs(ball.vx) * 0.6;
    return null;
  }
  if (ball.x + r >= right) {
    ball.x = right - r;
    ball.vx = -Math.abs(ball.vx) * 0.6;
    return null;
  }
  return null;
}

/** Kick the ball in a direction: speed in units/s, lift gives it height (a rising shot). */
export function kickBall(ball, angle, speed, lift = 0) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
  if (ball.z < 0) ball.z = 0;
}

/** Trap check: can this player take a slow, low ball? */
export function canTrap(ball, p) {
  if (ball.z > 26) return false;
  const d = Math.hypot(p.x - ball.x, p.y - ball.y);
  if (d > BALL.controlRadius) return false;
  const sp = Math.hypot(ball.vx, ball.vy);
  return sp < BALL.trapSpeed;
}
