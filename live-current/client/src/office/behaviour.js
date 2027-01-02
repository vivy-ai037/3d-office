/* Character behaviour policy (Leo + CEO + Vivy consensus,
   2026-12-31). Pure data/functions: no Three/DOM imports, so the
   rhythm is unit-checkable in scripts/check-character-behaviour.mjs.
   Characters mostly work at their own main workstation; leaving is
   rare, purposeful (pantry / rest), staggered across the three, and
   autonomous meeting trips do not exist — meeting seats are only
   taken on an explicit command (a real meeting). */
export const BEHAVIOUR = {
  /* episode weights when a block ends; desk/think keep the actor
     seated at the main workstation (no travel at all) */
  weights: { desk: 0.65, think: 0.12, pantry: 0.09, rest: 0.06, stand: 0.04, toilet: 0.04 },
  /* seconds per block: long desk blocks, short purposeful trips */
  durations: {
    desk: [90, 180], think: [18, 40], pantry: [35, 70],
    rest: [45, 90], stand: [25, 50], extend: [25, 50], toilet: [20, 45],
  },
  /* only one autonomous departure per window, three staggered */
  departureGapMs: 30000,
  initialDeskSec: { ceo: 120, coo: 165, vivy: 210 },
  /* desk micro-activity layers while seated typing */
  deskActivity: [
    ['burst', 0.52], ['mouse', 0.22], ['think', 0.16], ['stretch', 0.10],
  ],
  deskActivitySec: [6, 16],
};
export function pickBehaviour(roll) {
  let acc = 0;
  for (const [name, w] of Object.entries(BEHAVIOUR.weights)) {
    acc += w;
    if (roll < acc) return name;
  }
  return 'desk';
}
export function behaviourDuration(name, roll) {
  const [lo, hi] = BEHAVIOUR.durations[name] || BEHAVIOUR.durations.desk;
  return lo + roll * (hi - lo);
}
export function pickDeskActivity(roll) {
  let acc = 0;
  for (const [name, w] of BEHAVIOUR.deskActivity) {
    acc += w;
    if (roll < acc) return name;
  }
  return 'burst';
}
/* departure gate: true when this actor may leave now */
export function departureAllowed(nowMs, lastDepartureMs) {
  return nowMs - lastDepartureMs >= BEHAVIOUR.departureGapMs;
}
/* deterministic per-cell route jitter: same seed -> same route,
   new seed -> a slightly different (still wall-safe) route */
export function routeJitter(seed, cellIdx) {
  let h = (seed * 2654435761 + cellIdx * 40503) >>> 0;
  h ^= h >> 13; h = (h * 1274126177) >>> 0; h ^= h >> 16;
  return (h % 1000) / 1000 * 0.14;
}
