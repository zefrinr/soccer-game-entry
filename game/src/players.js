// Pocket Cup Soccer — players.js
// One job: the footballers. A Player is { team, role, number, x, y, vx, vy, stamina,
// facing, tackleAt, homeX, homeY }. This file builds a team, moves the controlled
// player from input, and steers everyone else with simple, readable AI:
// keepers guard their line, outfielders hold formation, press the ball, or make
// runs toward the goal they attack.

import { FORMATION, PITCH, PLAYER } from './config.js';

/** Build one 5-a-side team at its formation spots. `attacksRight` faces the team. */
export function makeTeam(teamKey, attacksRight, pitch) {
  return FORMATION.map((slot) => {
    const fx = attacksRight ? slot.x : 1 - slot.x;
    return {
      team: teamKey,
      role: slot.role,
      number: slot.number,
      x: pitch.x + fx * pitch.w,
      y: pitch.y + slot.y * pitch.h,
      vx: 0,
      vy: 0,
      facing: attacksRight ? 0 : Math.PI, // radians; 0 = facing right
      stamina: 100,
      tackleAt: 0, // time of last tackle attempt
      homeX: pitch.x + fx * pitch.w,
      homeY: pitch.y + slot.y * pitch.h,
      speedBoost: 1,
    };
  });
}

/** The spot a player drifts back to: their formation slot, shifted toward the ball. */
export function formationSpot(p, ball, pitch) {
  const pull = p.role === 'GK' ? 0.12 : 0.3;
  const tx = p.homeX + (ball.x - p.homeX) * pull;
  const ty = p.homeY + (ball.y - p.homeY) * pull;
  return { x: tx, y: ty };
}

/** Steer a player toward a target point at a speed; ease velocity toward the want. */
export function steerToward(p, tx, ty, dt, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const ease = Math.min(1, 8 * dt);
  if (d < 4) {
    p.vx += (0 - p.vx) * ease;
    p.vy += (0 - p.vy) * ease;
    return;
  }
  const want = speed * Math.min(1, d / 60);
  const desVx = (dx / d) * want;
  const desVy = (dy / d) * want;
  p.vx += (desVx - p.vx) * ease;
  p.vy += (desVy - p.vy) * ease;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 20) p.facing = Math.atan2(p.vy, p.vx);
}

/** Integrate velocity, apply friction, keep the player inside the pitch.
 * Players never leave the pitch: nobody runs into the net or behind a goal,
 * so a goal can only come from a struck ball, never from walking it in. */
export function integratePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const damp = Math.max(0, 1 - PLAYER.friction * dt);
  p.vx *= damp;
  p.vy *= damp;
  p.x = Math.max(PITCH.x, Math.min(PITCH.x + PITCH.w, p.x));
  p.y = Math.max(PITCH.y, Math.min(PITCH.y + PITCH.h, p.y));
}

/**
 * One AI tick for a player who is NOT controlled.
 * `ctx` carries: ball, time, myTeam, otherTeam, controlled (the human's player),
 * ballOwner, difficulty, pitch, goalX (the x of the goal this team attacks).
 */
export function aiTick(p, ctx, dt) {
  const { ball, myTeam, ballOwner, difficulty } = ctx;
  const speed = PLAYER.walkSpeed * difficulty.aiSpeed * p.speedBoost;
  const ballOwnedByUs = ballOwner && ballOwner.team === p.team;
  const ballOwnedByThem = ballOwner && ballOwner.team !== p.team;
  const ballLoose = !ballOwner;

  if (p.role === 'GK') {
    goalkeeperTick(p, ctx, dt, speed);
    return;
  }

  // I have the ball: I am not the controlled player only when the AI owns it.
  if (ballOwner === p) {
    // Dribble toward the goal I attack, veering away from the nearest opponent.
    const gx = ctx.goalX;
    const gy = PITCH.y + PITCH.h / 2;
    let tx = gx;
    let ty = gy + (p.y - gy) * 0.4;
    const foe = nearestFoe(p, ctx.otherTeam);
    if (foe && Math.hypot(foe.x - p.x, foe.y - p.y) < 90) {
      tx += (p.x - foe.x) * 0.8;
      ty += (p.y - foe.y) * 0.8;
    }
    steerToward(p, tx, ty, dt, speed * 0.9);
    // Shoot if close to goal and roughly facing it.
    const distGoal = Math.hypot(gx - p.x, gy - p.y);
    if (distGoal < 240 && Math.abs(p.y - gy) < 120 && ctx.tryShoot) ctx.tryShoot(p, 0.55);
    // Pass if a marker is tight and a teammate is open.
    if (foe && Math.hypot(foe.x - p.x, foe.y - p.y) < 55 && ctx.tryPass) ctx.tryPass(p);
    return;
  }

  // My team has the ball: make a run — push up, spread out toward open space.
  if (ballOwnedByUs) {
    const spot = formationSpot(p, ball, PITCH);
    const dir = p.team === 'home' ? 1 : -1;
    const ahead = 90;
    steerToward(p, spot.x + dir * ahead * 0.5, spot.y, dt, speed * 0.75);
    return;
  }

  // They have the ball or it is loose: the nearest two press, the rest hold shape.
  const ranked = [...myTeam].sort(
    (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
  );
  const pressIndex = ranked.indexOf(p);
  if ((ballLoose && pressIndex < 2) || (ballOwnedByThem && pressIndex === 0)) {
    // Chase the ball (or the carrier), with a reaction delay baked into speed.
    steerToward(p, ball.x, ball.y, dt, speed * (ballLoose ? 1.0 : 0.98));
    // Tackle when in range and off cooldown.
    if (ctx.time - p.tackleAt > PLAYER.tackleCooldown && Math.hypot(p.x - ball.x, p.y - ball.y) < 34) {
      p.tackleAt = ctx.time;
      if (ctx.tryTackle) ctx.tryTackle(p);
    }
    return;
  }
  const spot = formationSpot(p, ball, PITCH);
  steerToward(p, spot.x, spot.y, dt, speed * 0.7);
}

/** Keepers shuffle along their line tracking the ball, and rush out on close shots. */
function goalkeeperTick(p, ctx, dt, speed) {
  const { ball } = ctx;
  const pitch = PITCH;
  const myGoalX = p.team === 'home' ? pitch.x : pitch.x + pitch.w;
  const dir = p.team === 'home' ? 1 : -1;
  const lineX = myGoalX + dir * 34;
  const cy = pitch.y + pitch.h / 2;
  const distBall = Math.hypot(ball.x - myGoalX, ball.y - cy);
  const ballComing = (p.team === 'home' ? ball.vx < -160 : ball.vx > 160) && distBall < 330;
  const reach = ctx.difficulty.gkReach ?? 1; // difficulty sets how far a keeper gets
  if (ballComing) {
    // Rush at the ball to smother it.
    steerToward(p, ball.x, ball.y, dt, speed * 1.15 * reach);
  } else {
    // Shuffle on the line, tracking the ball's height across the goal.
    const ty = cy + (ball.y - cy) * 0.42;
    steerToward(p, lineX, ty, dt, speed * 0.9 * reach);
  }
  // A keeper who reaches a loose ball close to goal claims it.
  if (ctx.time - p.tackleAt > PLAYER.tackleCooldown && Math.hypot(p.x - ball.x, p.y - ball.y) < 36) {
    p.tackleAt = ctx.time;
    if (ctx.tryTackle) ctx.tryTackle(p);
  }
}

function nearestFoe(p, foes) {
  let best = null;
  let bd = Infinity;
  for (const f of foes) {
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  return best;
}

/** Move the human-controlled player from input; sprint drains stamina. */
export function controlledTick(p, move, sprinting, dt) {
  const wantSprint = sprinting && p.stamina > 1 && (move.x !== 0 || move.y !== 0);
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  else p.stamina = Math.min(100, p.stamina + PLAYER.sprintRegen * dt);
  p.vx += move.x * PLAYER.accel * dt;
  p.vy += move.y * PLAYER.accel * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > speed) {
    p.vx = (p.vx / sp) * speed;
    p.vy = (p.vy / sp) * speed;
  }
  if (sp > 20) p.facing = Math.atan2(p.vy, p.vx);
  return wantSprint;
}
