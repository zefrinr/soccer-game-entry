// Pocket Cup Soccer — main.js
// One job: wire everything together and run the loop. It owns the canvas, the
// frame clock, the menu clicks, the pause/mute keys, the ?shot= scenes, and the
// window.__soccer handle the playtests read. All rules live in match.js; all
// drawing in render.js; this file only connects input to state to screen.

import { PITCH, VIEW } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { makeMatch, startMatch, stepMatch, togglePause } from './match.js';
import { burstConfetti, makeParticles, puff, stepParticles, trailDot } from './particles.js';
import { drawScene, fulltimeLayout, menuLayout } from './render.js';
import { applyShot, shotFromUrl } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const input = new Input(canvas);
const sfx = new SoundBank();
const match = makeMatch(20261207);
const particles = makeParticles(7);

let lastNow = performance.now();
let uiTime = 0;
let lastGoalCount = 0;
let lastBallSpeed = 0;
let lastConfettiAt = -10;

// A handle for playtests and screenshots: live, read-only state.
window.__soccer = {
  get phase() { return match.phase; },
  get clock() { return match.clock; },
  get half() { return match.half; },
  get score() { return { ...match.score }; },
  get controlled() {
    const c = match.controlled;
    return { x: Math.round(c.x), y: Math.round(c.y), stamina: Math.round(c.stamina) };
  },
  get ball() {
    const b = match.ball;
    return {
      x: Math.round(b.x), y: Math.round(b.y), z: Math.round(b.z),
      speed: Math.round(Math.hypot(b.vx, b.vy)),
      owner: b.owner ? `${b.owner.team}:${b.owner.role}${b.owner.number}` : null,
    };
  },
  get stats() { return { ...match.stats }; },
  get events() { return [...match.events]; },
  kickoff() { startMatch(match); },
  setScore(h, a) { match.score = { home: h, away: a }; },
  setClock(seconds, half = 1) { match.clock = seconds; match.half = half; },
  teleportBall(x, y) {
    match.ball.owner = null;
    match.ball.x = x;
    match.ball.y = y;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.vz = 0;
  },
};

// Screenshot scenes (?shot=start|play|goal|end) set up a fixed state first.
const shot = shotFromUrl();
if (shot) applyShot(match, particles, shot);

function handleMenuClicks() {
  if (match.phase === 'menu') {
    const layout = menuLayout();
    for (const b of layout.difficulties) {
      if (input.clickedIn(b)) {
        match.difficulty = b.key;
        sfx.ensure();
        sfx.click();
      }
    }
    for (const k of layout.kits) {
      const dx = input.mouse.clickX - k.x;
      const dy = input.mouse.clickY - k.y;
      if (input.mouse.clicked && Math.hypot(dx, dy) <= k.r + 6) {
        match.kitChoice = k.index;
        sfx.ensure();
        sfx.click();
        input.mouse.clicked = false;
      }
    }
    if (input.clickedIn(layout.start) || input.wasPressed('Enter', 'Space')) {
      sfx.ensure();
      sfx.click();
      sfx.whistle(1);
      startMatch(match);
    }
    return;
  }
  if (match.phase === 'fulltime') {
    const b = fulltimeLayout().again;
    if (input.clickedIn(b) || input.wasPressed('Enter', 'Space')) {
      sfx.ensure();
      sfx.click();
      startMatch(match);
    }
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  uiTime += dt;

  // Global keys, whatever the phase.
  if (input.wasPressed('KeyM')) {
    sfx.ensure();
    sfx.setMuted(!sfx.muted);
  }
  if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
    togglePause(match);
    sfx.ensure();
    sfx.click();
  }
  if (input.mouse.clicked) sfx.ensure();

  handleMenuClicks();

  const beforeGoals = match.stats.goals;
  const ballWasOwned = !!match.ball.owner;
  stepMatch(match, input, sfx, dt);

  // Juice, from what the step just did.
  if (match.stats.goals > beforeGoals) {
    burstConfetti(particles, match.ball.x, match.ball.y - 60, 180);
    lastConfettiAt = uiTime;
  }
  // Keep the celebration raining while the GOAL! banner is up.
  if (match.phase === 'goal' && uiTime - lastConfettiAt > 0.7) {
    lastConfettiAt = uiTime;
    burstConfetti(particles, PITCH.x + PITCH.w / 2 + (Math.random() - 0.5) * 320, PITCH.y + 100, 60);
  }
  const ball = match.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && speed > 500) trailDot(particles, ball.x, ball.y);
  if (ballWasOwned && !ball.owner && speed > 200) puff(particles, ball.x, ball.y, 6);
  if (speed > 700 && lastBallSpeed <= 700) puff(particles, ball.x, ball.y, 10);
  lastBallSpeed = speed;

  stepParticles(particles, dt);

  // Fit the fixed 1280x800 view into the window, letterboxed.
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const dw = Math.floor(VIEW.width * scale);
  const dh = Math.floor(VIEW.height * scale);
  if (canvas.width !== dw || canvas.height !== dh) {
    canvas.width = dw;
    canvas.height = dh;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawScene(ctx, match, particles, { time: uiTime, mouse: input.mouse });

  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
