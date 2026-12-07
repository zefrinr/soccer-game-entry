// Pocket Cup Soccer — match.js
// One job: the match itself. A Match is { phase, half, clock, score, teams, ball,
// controlled, charge, lastScorer, banner, ... } and this file owns every transition:
// menu -> playing -> goal -> kickoff -> halftime -> fulltime, plus throw-ins,
// goal kicks, possession, passing, shooting, tackling and switching players.
//
// Phases: 'menu' | 'playing' | 'goal' | 'deadball' | 'halftime' | 'fulltime' | 'paused'
// (paused remembers the phase it came from in `resumePhase`).

import {
  BALL, BALL_R, DEAD_BALL_SECONDS, DIFFICULTIES, GOAL_PAUSE_SECONDS, HALF_SECONDS,
  HALFTIME_SECONDS, PITCH,
} from './config.js';
import { checkBoundaries, kickBall, makeBall, stepBall } from './ball.js';
import { aiTick, controlledTick, integratePlayer, makeTeam } from './players.js';
import { makeRng } from './random.js';

export function makeMatch(seed = 20261207) {
  const rng = makeRng(seed);
  const match = {
    rng,
    phase: 'menu',
    resumePhase: 'playing',
    half: 1,
    clock: 0, // seconds of playing time elapsed in the current half
    score: { home: 0, away: 0 },
    difficulty: 'pro',
    kitChoice: 0,
    teams: {
      home: makeTeam('home', true, PITCH),
      away: makeTeam('away', false, PITCH),
    },
    ball: makeBall(PITCH),
    controlled: null, // the Player the human drives (a home player)
    charge: 0, // shot charge 0..1 while Space is held
    charging: false,
    phaseT: 0, // time spent in the current phase
    time: 0, // total running time (for AI cooldowns)
    lastScorer: null, // 'home' | 'away' | null
    lastTouch: 'home', // team that last owned the ball (decides throw-ins)
    deadBall: null, // { kind: 'throw'|'goalkick', team, x, y } while phase is 'deadball'
    kickoffTeam: 'home',
    graceUntil: 0, // no tackles until this time (kickoff protection)
    pausedFrom: 'playing',
    events: [], // recent event strings for the log line / debug
    crowdExcite: 0, // 0..1, crowd bounce energy (spikes on goals)
    stats: { shots: 0, passes: 0, tackles: 0, goals: 0 },
  };
  match.controlled = match.teams.home[4]; // the forward, by default
  return match;
}

/** Start a fresh match from the menu with the chosen difficulty and kit. */
export function startMatch(match) {
  match.score = { home: 0, away: 0 };
  match.half = 1;
  match.clock = 0;
  match.kickoffTeam = 'home';
  match.lastScorer = null;
  match.stats = { shots: 0, passes: 0, tackles: 0, goals: 0 };
  resetPositions(match, 'home');
  match.phase = 'playing';
  match.phaseT = 0;
}

/** Put everyone on their formation spots and give the kickoff team the ball. */
export function resetPositions(match, kickoffTeam) {
  const { teams, ball } = match;
  for (const key of ['home', 'away']) {
    const attacksRight = key === 'home';
    teams[key] = makeTeam(key, attacksRight, PITCH);
  }
  match.controlled = teams.home[4];
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  const kicker = teams[kickoffTeam].find((p) => p.role === 'FW');
  ball.owner = kicker;
  match.lastTouch = kickoffTeam;
  match.kickoffTeam = kickoffTeam;
  match.graceUntil = match.time + 1.5; // opponents must stay out of the centre circle
}

/** The team the human plays for always attacks right in this game. */
export function goalXFor(match, teamKey) {
  return teamKey === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

/** Switch control to the home outfield player nearest the ball (not the keeper). */
export function switchPlayer(match) {
  const ball = match.ball;
  const candidates = match.teams.home.filter((p) => p.role !== 'GK');
  let best = candidates[0];
  let bd = Infinity;
  for (const p of candidates) {
    if (p === match.controlled) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (best) match.controlled = best;
}

/** Pass: the carrier knocks the ball to the best teammate ahead of them. */
export function doPass(match, passer) {
  const mates = (passer.team === 'home' ? match.teams.home : match.teams.away)
    .filter((p) => p !== passer);
  const dir = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    // Prefer teammates ahead and in open space.
    const ahead = dx * dir;
    const openness = nearestOpponentDistance(match, m);
    const score = ahead * 1.2 + openness * 0.8 - d * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;
  const angle = Math.atan2(best.y - passer.y, best.x - passer.x);
  const dist = Math.hypot(best.x - passer.x, best.y - passer.y);
  kickBall(match.ball, angle, Math.min(BALL.passSpeed, 380 + dist * 0.9), 0);
  match.stats.passes++;
  return true;
}

/** Shoot: charge 0..1 sets speed and lift; the ball rises as it flies. */
export function doShoot(match, shooter, charge) {
  const gx = goalXFor(match, shooter.team);
  const gy = PITCH.y + PITCH.h / 2;
  // Aim slightly inside the far post, with a little error that shrinks with charge control.
  const aimY = gy + (match.rng() - 0.5) * 90;
  const angle = Math.atan2(aimY - shooter.y, gx - shooter.x);
  const speed = BALL.shotBase + BALL.shotCharge * charge;
  kickBall(match.ball, angle, speed, BALL.shotLift * charge);
  match.stats.shots++;
}

/** A tackle: the tackler steals the ball if they are close and the ball is low. */
export function tryTackle(match, tackler) {
  const ball = match.ball;
  if (match.time < match.graceUntil) return false; // kickoff protection
  if (!ball.owner || ball.owner.team === tackler.team) return false;
  const d = Math.hypot(tackler.x - ball.x, tackler.y - ball.y);
  if (d > 38 || ball.z > 20) return false;
  ball.owner = tackler;
  match.lastTouch = tackler.team;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  match.stats.tackles++;
  if (tackler.team === 'home' && tackler.role !== 'GK') match.controlled = tackler;
  return true;
}

function nearestOpponentDistance(match, p) {
  const foes = p.team === 'home' ? match.teams.away : match.teams.home;
  let bd = Infinity;
  for (const f of foes) bd = Math.min(bd, Math.hypot(f.x - p.x, f.y - p.y));
  return bd;
}

/** One simulation step. `input` is the Input instance; `sfx` the SoundBank. */
export function stepMatch(match, input, sfx, dt) {
  match.time += dt;
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.25);

  if (match.phase === 'menu' || match.phase === 'fulltime') {
    idlePlayers(match, dt);
    return;
  }
  if (match.phase === 'paused') return;

  match.phaseT += dt;

  if (match.phase === 'goal') {
    idlePlayers(match, dt);
    if (match.phaseT >= GOAL_PAUSE_SECONDS) {
      resetPositions(match, match.lastScorer === 'home' ? 'away' : 'home');
      match.phase = 'playing';
      match.phaseT = 0;
    }
    return;
  }
  if (match.phase === 'halftime') {
    idlePlayers(match, dt);
    if (match.phaseT >= HALFTIME_SECONDS) {
      match.half = 2;
      resetPositions(match, 'away');
      match.phase = 'playing';
      match.phaseT = 0;
    }
    return;
  }
  if (match.phase === 'deadball') {
    idlePlayers(match, dt);
    if (match.phaseT >= DEAD_BALL_SECONDS) {
      match.phase = 'playing';
      match.phaseT = 0;
    }
    return;
  }

  // ---- playing ----
  match.clock += dt;
  if (match.clock >= HALF_SECONDS) {
    if (match.half === 1) {
      match.phase = 'halftime';
      match.phaseT = 0;
      match.clock = 0;
      sfx.whistle(1);
      match.events.push('halftime');
    } else {
      match.phase = 'fulltime';
      match.phaseT = 0;
      sfx.whistle(3);
      match.events.push('fulltime');
    }
    match.ball.owner = null;
    return;
  }

  const diff = DIFFICULTIES[match.difficulty];
  const ball = match.ball;

  // Shot charging: hold Space to charge, release to shoot.
  if (ball.owner === match.controlled && input.shootHeld) {
    match.charging = true;
    match.charge = Math.min(1, match.charge + dt / 0.8);
  } else if (match.charging) {
    match.charging = false;
    if (ball.owner === match.controlled) {
      doShoot(match, match.controlled, match.charge);
      sfx.kick(0.5 + match.charge * 0.5);
    }
    match.charge = 0;
  }

  // Pass on KeyK / KeyX, only when the controlled player has the ball.
  if (input.wasPressed('KeyK', 'KeyX') && ball.owner === match.controlled) {
    if (doPass(match, match.controlled)) sfx.pass();
  }
  // Switch controlled player on KeyL / KeyC.
  if (input.wasPressed('KeyL', 'KeyC')) switchPlayer(match);

  // Move the controlled player.
  const move = input.moveVector();
  controlledTick(match.controlled, move, input.sprint, dt);

  // AI for everyone else (and for the away carrier).
  const all = [...match.teams.home, ...match.teams.away];
  for (const p of all) {
    if (p === match.controlled) continue;
    const myTeam = p.team === 'home' ? match.teams.home : match.teams.away;
    const otherTeam = p.team === 'home' ? match.teams.away : match.teams.home;
    aiTick(p, {
      ball,
      myTeam,
      otherTeam,
      ballOwner: ball.owner,
      difficulty: diff,
      time: match.time,
      goalX: goalXFor(match, p.team),
      tryShoot: (shooter, charge) => {
        if (ball.owner === shooter) {
          doShoot(match, shooter, charge);
          sfx.kick(0.8);
        }
      },
      tryPass: (passer) => {
        if (ball.owner === passer && doPass(match, passer)) sfx.pass();
      },
      tryTackle: (tackler) => tryTackle(match, tackler),
    }, dt);
  }
  for (const p of all) integratePlayer(p, dt);

  // The ball rides its carrier, just ahead of them — and stays inside the pitch,
  // so a carried ball can never cross the goal line; goals need a struck ball.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.facing) * 20;
    ball.y = o.y + Math.sin(o.facing) * 20;
    ball.x = Math.max(PITCH.x + BALL_R, Math.min(PITCH.x + PITCH.w - BALL_R, ball.x));
    ball.y = Math.max(PITCH.y + BALL_R, Math.min(PITCH.y + PITCH.h - BALL_R, ball.y));
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
  } else {
    stepBall(ball, dt);
    // Trapping: the nearest player who can take a slow ball claims it.
    let best = null;
    let bd = Infinity;
    for (const p of all) {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (best && bd < 30) {
      const sp = Math.hypot(ball.vx, ball.vy);
      if (ball.z < 26 && sp < BALL.trapSpeed) {
        ball.owner = best;
        match.lastTouch = best.team;
        if (best.team === 'home' && best.role !== 'GK') match.controlled = best;
      }
    }
  }

  // Goals, posts, and dead balls.
  const event = checkBoundaries(ball);
  if (event === 'goal-home' || event === 'goal-away') {
    const scorer = event === 'goal-home' ? 'home' : 'away';
    match.score[scorer]++;
    match.stats.goals++;
    match.lastScorer = scorer;
    match.phase = 'goal';
    match.phaseT = 0;
    match.crowdExcite = 1;
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    if (scorer === 'home') sfx.cheer();
    else sfx.groan();
    sfx.whistle(1);
    match.events.push(`goal-${scorer}`);
  } else if (event === 'post') {
    sfx.post();
  } else if (event === 'out-top' || event === 'out-bottom') {
    // Throw-in to the team that did NOT touch it last.
    const takerTeam = match.lastTouch === 'home' ? 'away' : 'home';
    startDeadBall(match, 'throw', takerTeam, ball.x, event === 'out-top' ? PITCH.y + 30 : PITCH.y + PITCH.h - 30);
  } else if (event === 'out-left' || event === 'out-right') {
    // Goal kick to the defending team of that end.
    const defending = event === 'out-left' ? 'home' : 'away';
    const gx = event === 'out-left' ? PITCH.x + 150 : PITCH.x + PITCH.w - 150;
    startDeadBall(match, 'goalkick', defending, gx, PITCH.y + PITCH.h / 2);
  }
}

/** Freeze play for a restart: place the ball, hand it to the nearest taker. */
function startDeadBall(match, kind, team, x, y) {
  const ball = match.ball;
  ball.owner = null;
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  const takers = match.teams[team].filter((p) => p.role !== 'GK');
  let best = takers[0];
  let bd = Infinity;
  for (const p of takers) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  // Walk the taker to the ball, then they own it.
  best.x = x + (team === 'home' ? -24 : 24);
  best.y = y;
  ball.owner = best;
  match.lastTouch = team;
  if (team === 'home' && best.role !== 'GK') match.controlled = best;
  match.deadBall = { kind, team, x, y };
  match.phase = 'deadball';
  match.phaseT = 0;
}

/** Players drift gently when play is stopped (menus, celebrations). */
function idlePlayers(match, dt) {
  const all = [...match.teams.home, ...match.teams.away];
  for (const p of all) {
    p.vx *= Math.max(0, 1 - 4 * dt);
    p.vy *= Math.max(0, 1 - 4 * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  stepBall(match.ball, dt);
}

/** Pause / resume, remembering where play was. */
export function togglePause(match) {
  if (match.phase === 'paused') {
    match.phase = match.pausedFrom;
  } else if (match.phase === 'playing' || match.phase === 'goal' || match.phase === 'deadball') {
    match.pausedFrom = match.phase;
    match.phase = 'paused';
  }
}
