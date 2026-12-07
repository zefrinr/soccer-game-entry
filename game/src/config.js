// Pocket Cup Soccer — config.js
// One job: every constant and data shape the game shares, so a reader can see the
// whole game at a glance. Nothing here runs; nothing here imports anything.

// Canvas the game draws into (fixed logical size; the page scales it to the window).
export const VIEW = { width: 1280, height: 800 };

// The pitch lives inside the canvas, stands filling the border around it.
export const PITCH = { x: 96, y: 108, w: 1088, h: 592 };
export const GOAL = { width: 150, depth: 26, post: 5 }; // mouth height, net depth, post radius
export const BALL_R = 10;

// A match is two halves of this many seconds of playing time.
export const HALF_SECONDS = 90;
export const GOAL_PAUSE_SECONDS = 3.0; // celebration before the next kickoff
export const HALFTIME_SECONDS = 3.0;
export const DEAD_BALL_SECONDS = 0.9; // throw-in / goal-kick freeze

// Player physics (units per second).
export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 325,
  accel: 2600,
  friction: 6.5,
  sprintDrain: 34, // stamina per second while sprinting
  sprintRegen: 22, // stamina per second while not sprinting
  tackleCooldown: 0.9,
};

// Ball physics.
export const BALL = {
  friction: 1.35, // exponential damping per second while rolling
  airFriction: 0.55,
  gravity: 1500, // pulls ball height (z) back down
  maxSpeed: 1050,
  passSpeed: 560,
  shotBase: 520,
  shotCharge: 560, // extra speed at full charge
  shotLift: 330, // upward velocity at full charge
  controlRadius: 26, // how close a player must be to trap the ball
  trapSpeed: 300, // ball slower than this can be trapped
};

// The two teams. `attacksRight` flips at kickoff for the away side.
export const TEAMS = {
  home: {
    key: 'home',
    name: 'AZURE FC',
    short: 'AZU',
    kit: '#2f7de1',
    kitDark: '#1d4f96',
    trim: '#ffffff',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'CRIMSON UTD',
    short: 'CRI',
    kit: '#e23b3b',
    kitDark: '#96201f',
    trim: '#ffd23f',
    attacksRight: false,
  },
};

// Kit colours the player can pick for the home team on the start screen.
export const KIT_CHOICES = [
  { name: 'Azure', kit: '#2f7de1', kitDark: '#1d4f96', trim: '#ffffff' },
  { name: 'Emerald', kit: '#1fae6b', kitDark: '#0f7a46', trim: '#ffffff' },
  { name: 'Amber', kit: '#f2a007', kitDark: '#a86e00', trim: '#1c2733' },
  { name: 'Violet', kit: '#7b4fd0', kitDark: '#4e2a8f', trim: '#ffffff' },
];

// Difficulty: how sharp the AI is (speed multiplier, reaction time, GK reach).
export const DIFFICULTIES = {
  amateur: { label: 'Amateur', aiSpeed: 0.82, aiReact: 0.55, gkReach: 0.8, desc: 'Relaxed — learn the ropes' },
  pro: { label: 'Pro', aiSpeed: 0.95, aiReact: 0.3, gkReach: 1.0, desc: 'A fair fight' },
  legend: { label: 'Legend', aiSpeed: 1.06, aiReact: 0.16, gkReach: 1.18, desc: 'They hunt in packs' },
};

// Formation slots, as fractions of the pitch from the team's own goal (x) and
// across it (y). 5-a-side: one keeper, two defenders, one midfielder, one forward.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5, number: 1 },
  { role: 'DF', x: 0.28, y: 0.28, number: 2 },
  { role: 'DF', x: 0.28, y: 0.72, number: 3 },
  { role: 'MF', x: 0.52, y: 0.5, number: 8 },
  { role: 'FW', x: 0.74, y: 0.5, number: 9 },
];

// Crowd: rows of dots in the stands, drawn from a seeded layout.
export const CROWD = { rows: 5, gapX: 13, gapY: 15, palette: ['#ffd23f', '#ff8a5c', '#7fd4ff', '#ff6b9d', '#b8ff9d', '#ffffff', '#c9a7ff'] };
