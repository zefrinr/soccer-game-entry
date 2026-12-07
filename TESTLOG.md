# Pocket Cup Soccer — playtest log

Two real playtest rounds, both driven in Playwright Chromium against the game
served locally (`node serve.ts`, http://127.0.0.1:8901). Every claim below is
something the driver observed through `window.__soccer`, not something assumed.

## Round 1 — 2026-12-07 ~23:20 WIB (driver: /tmp/pwtest/round1.js)

What was played: menu → click KICK OFF → sprint right 1.2 s → pass (K) →
switch player (L) → charged shots on goal (up to 4 attempts) → throw-in →
half-time → second half → full-time → ENTER restart → P pause/resume → M mute.

Result: 16 checks, 9 passed, 7 failed on the first run. Bugs found and fixed:

1. **Loop died on the first playing frame** — `goalkeeperTick` read
   `ctx.pitch`, which `stepMatch` never passed (`Cannot read properties of
   undefined (reading 'x')`). Fixed: keepers use the imported `PITCH`.
2. **`BALL_R is not defined`** — `ball.js` used `BALL_R` without importing it.
   Fixed the import.
3. **Walk-in goals** — a player could dribble the ball across the goal line
   (the ball rides 20 px ahead of its carrier, so sprinting straight into the
   goal scored: `goals=1, shots=0`). Fixed three ways: players are clamped
   strictly inside the pitch, a carried ball is clamped inside the pitch, and
   `checkBoundaries` only counts a goal for a struck ball (`!ball.owner`).
4. **Instant post-kickoff tackle** — the away midfielder started 22 px from
   the kickoff and stole the ball on frame one. Fixed: 1.5 s kickoff grace
   (`graceUntil`, no tackles until it lapses).
5. **AI shots too hot** — the AI carrier shot at charge 0.7 from 260 px,
   nearly unsaveable. Reduced to charge 0.55 inside 240 px.
6. **Ball height fell through the floor** — after a charged shot, `ball.z`
   reached −463: the gravity branch only ran while `z > 0 || vz > 0`, so a
   ball landing with negative `vz` never bounced or settled and kept falling
   (its shadow ballooned and it rendered 463 px above the pitch). Fixed:
   gravity runs while `z > 0 || vz !== 0` and the ground always catches the
   ball at `z = 0`.

Re-run after fixes: **16/16 checks pass.** Observed: sprint moved the
forward 901 → 1184 (stamina 100 → 59), pass registered (`passes=1`), L
switched control, a full-charge shot scored on attempt 3 (`shots=1,
goals=1`, score 1–0, `goal-home` event, GOAL! banner), a throw-in froze play
for 0.9 s then resumed, half-time fired at 90 s, the second half kicked off,
full-time fired at the end of half 2 (`fulltime` event), ENTER restarted a
fresh 0–0 match, P paused and resumed, M muted without error, and the run
produced zero page errors. The `?shot=play` scene is alive too: the clock
advanced 47 → 48.7 and the AI completed a pass on its own.

## Round 2 — 2026-12-07 ~23:30 WIB (driver: /tmp/pwtest/round2.js)

What was played: a 45-second stability soak with random inputs (random
movement, random sprints, passes and charged shots), sampling the state every
~1 s, then a stamina-regen check and a forced 0–0 full-time screen.

Result: **8/8 checks pass.** Observed over the soak: the clock advanced
steadily (0 → 33.3 s of playing time), the ball never went below ground
(`minZ = 0` across every sample — the round-1 height fix holds), the ball
never got stuck, and play stayed organic without any input scripting: 5 shots,
15 passes, 6 tackles and 4 goals (1–3 at the end — the random driver never
defends, so the AI punished it; a human who switches and tackles concedes far
fewer). Stamina drained 76 → 1 over 2.5 s of sprinting and regenerated back to
100 at rest. The 0–0 full-time screen renders "IT'S A DRAW" with the match
stats and a PLAY AGAIN button (screenshot inspected, correct). Zero page
errors across the whole 45 s.

Fixes from looking at the screenshots (not from failures — the game already
passed, the pictures could be better):

1. **Confetti vanished before the goal screenshot** — one burst at the goal
   fades in ~1.4 s, so by screenshot time the pitch was empty. Fixed: the
   goal phase re-bursts confetti every 0.7 s while the GOAL! banner is up.
2. **Play screenshot was a scrum** — every player was scattered within 260 px
   of the ball. Fixed: `scatterAround` now holds formation spots drifted
   toward the ball, with only your forward and their nearest defender
   contesting it up close.
3. **Corner arcs drew as full circles** straddling the pitch corners. Fixed:
   quarter arcs inside the pitch, one per corner.
4. **HUD hint unreadable** — the controls line sat on the crowd dots at the
   bottom. Fixed: a dark backing bar behind the hint text.
5. **Ball hard to read at speed** — radius 9 → 10.
6. **Dead config** — `gkReach` was declared per difficulty but never used.
   Fixed: keepers now rush and shuffle faster by their difficulty's reach.

Re-ran round 1 after these changes: **16/16 still pass**, and the goal ball
now reports `z=0` instead of the old −463. Screenshots were re-taken after
the fixes and inspected: the play shot shows a spread midfield shape with a
visible ball, the goal shot shows confetti over the GOAL! banner with the
ball in the net, and the start/end shots are unchanged and clean.

