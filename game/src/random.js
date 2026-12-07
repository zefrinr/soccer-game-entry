// Pocket Cup Soccer — random.js
// One job: deterministic randomness. mulberry32, so a seeded run (screenshots,
// replays) draws the same crowd, the same kickoff bounce, every time.

/** Make a random-number function seeded by an integer. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one element of an array with a rng. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/** Random float in [min, max) with a rng. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
