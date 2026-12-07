// Pocket Cup Soccer — shots.js
// One job: the ?shot= scenes the screenshots are taken from. Each scene puts the
// match into a fixed, readable state — same seed, same setup, every run — so a
// screenshot shows the game at its best instead of whatever a random kickoff did.
//   ?shot=start  — title screen over the pitch
//   ?shot=play   — mid-match, ball loose in midfield, players spread, score 1–0
//   ?shot=goal   — goal celebration: confetti, GOAL! banner, score 2–1
//   ?shot=end    — full-time screen, 3–2, with match stats
// The game keeps running live in these scenes (crowd, confetti, players drift),
// so the shot is a real render of the running game, not a still.

import { PITCH } from './config.js';
import { burstConfetti } from './particles.js';
import { formationSpot } from './players.js';
import { startMatch } from './match.js';

/** Read the ?shot= parameter, or null for normal play. */
export function shotFromUrl() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  return ['start', 'play', 'goal', 'end'].includes(shot) ? shot : null;
}

/** Put `match` + `particles` into the named scene. Returns true when applied. */
export function applyShot(match, particles, shot) {
  if (shot === 'start') {
    match.phase = 'menu';
    return true;
  }
  if (shot === 'play') {
    startMatch(match);
    match.score = { home: 1, away: 0 };
    match.clock = 47; // mid first half, scoreboard and clock both visible
    match.half = 1;
    // Ball loose in midfield, both teams spread around it.
    const ball = match.ball;
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w * 0.58;
    ball.y = PITCH.y + PITCH.h * 0.42;
    ball.vx = 240;
    ball.vy = -60;
    ball.vz = 0;
    scatterAround(match, ball.x, ball.y);
    return true;
  }
  if (shot === 'goal') {
    startMatch(match);
    match.score = { home: 2, away: 1 };
    match.clock = 63;
    match.half = 2;
    match.lastScorer = 'home';
    match.phase = 'goal';
    match.phaseT = 0.4;
    match.crowdExcite = 1;
    match.ball.x = PITCH.x + PITCH.w - 40;
    match.ball.y = PITCH.y + PITCH.h / 2 + 20;
    match.ball.owner = null;
    match.ball.vx = 0;
    match.ball.vy = 0;
    burstConfetti(particles, PITCH.x + PITCH.w / 2, PITCH.y + 120, 200);
    return true;
  }
  if (shot === 'end') {
    startMatch(match);
    match.score = { home: 3, away: 2 };
    match.stats = { shots: 14, passes: 23, tackles: 9, goals: 5 };
    match.clock = 90;
    match.half = 2;
    match.phase = 'fulltime';
    match.phaseT = 0;
    return true;
  }
  return false;
}

/** Spread the players into a match shape around a point: most hold a formation
 * spot drifted toward the ball, two contest it up close. */
function scatterAround(match, cx, cy) {
  const all = [...match.teams.home, ...match.teams.away];
  for (const p of all) {
    const spot = formationSpot(p, match.ball, PITCH);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    if (p.role === 'GK') {
      p.x = p.team === 'home' ? PITCH.x + 34 : PITCH.x + PITCH.w - 34;
      p.y = PITCH.y + PITCH.h / 2 + (p.team === 'home' ? -20 : 30);
    }
  }
  // A midfield duel over the ball: your forward and their nearest defender.
  match.controlled = match.teams.home[4];
  match.controlled.x = cx - 90;
  match.controlled.y = cy + 26;
  const awayDf = match.teams.away.filter((p) => p.role === 'DF')
    .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
  awayDf.x = cx + 55;
  awayDf.y = cy - 35;
  const homeMf = match.teams.home.find((p) => p.role === 'MF');
  homeMf.x = cx - 190;
  homeMf.y = cy + 90;
}
