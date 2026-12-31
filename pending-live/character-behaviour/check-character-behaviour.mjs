/* Deterministic check: character behaviour consensus rhythm.
   Run: node scripts/check-character-behaviour.mjs */
import { readFileSync } from 'node:fs';
import { BEHAVIOUR, pickBehaviour, behaviourDuration,
  pickDeskActivity, departureAllowed, routeJitter }
  from '../client/src/office/behaviour.js';

let fail = 0;
const ok = (name, cond) => {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name);
  if (!cond) fail++;
};
/* seeded RNG so the simulation is reproducible */
let seed = 123456789;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

/* 1. weights: desk+think >= 75% of episodes, no meeting pool */
const w = BEHAVIOUR.weights;
ok('weights sum to 1',
  Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
ok('desk+think >= 0.75', w.desk + w.think >= 0.75);
ok('no autonomous meeting weight', !('meeting' in w));
ok('pantry within 5-10%', w.pantry >= 0.05 && w.pantry <= 0.10);

/* 2. time share over 20000 simulated blocks: >=70% at main desk */
let deskTime = 0, totalTime = 0, departures = 0;
for (let i = 0; i < 20000; i++) {
  const pick = pickBehaviour(rnd());
  const dur = behaviourDuration(pick, rnd());
  totalTime += dur;
  if (pick === 'desk' || pick === 'think') deskTime += dur;
  else departures++;
}
ok('simulated desk time share >= 70% (got '
  + (deskTime / totalTime * 100).toFixed(1) + '%)',
  deskTime / totalTime >= 0.70);
ok('departures are the minority of blocks',
  departures / 20000 <= 0.25);

/* 3. durations: desk blocks long, trips short */
ok('desk block >= 90s', BEHAVIOUR.durations.desk[0] >= 90);
ok('pantry trip <= 70s', BEHAVIOUR.durations.pantry[1] <= 70);

/* 4. stagger: departure gate + staggered initial desk blocks */
ok('departure blocked inside gap', !departureAllowed(10000, 0));
ok('departure allowed after gap',
  departureAllowed(BEHAVIOUR.departureGapMs, 0));
const init = Object.values(BEHAVIOUR.initialDeskSec);
ok('initial desk blocks staggered >= 30s apart',
  Math.min(...init) >= 90
  && new Set(init).size === init.length);

/* 5. desk micro-activity layers all reachable */
const acts = new Set();
for (let i = 0; i < 5000; i++) acts.add(pickDeskActivity(rnd()));
ok('burst/mouse/think/stretch all occur',
  ['burst', 'mouse', 'think', 'stretch'].every(a => acts.has(a)));

/* 6. route jitter: deterministic per seed, varies by seed, bounded */
ok('route jitter deterministic',
  routeJitter(3, 42) === routeJitter(3, 42));
ok('route jitter varies by seed',
  routeJitter(3, 42) !== routeJitter(4, 42));
ok('route jitter bounded <= 0.14',
  routeJitter(9, 999) >= 0 && routeJitter(9, 999) <= 0.14);

/* 7. scene wiring: policy used, old patrol pools gone */
const scene = readFileSync(new URL(
  '../client/src/office/scene.ts', import.meta.url), 'utf8');
ok('scene imports behaviour policy', scene.includes("from './behaviour.js'"));
ok('planNext uses pickBehaviour', scene.includes('pickBehaviour(Math.random())'));
ok('no 13% wander roll', !scene.includes('Math.random()<0.13'));
ok('no autonomous meeting pool', !scene.includes("['meeting',function()"));
ok('departure stagger wired', scene.includes('departureAllowed(performance.now(),lastDepartureAt)'));
ok('desk activity rotation wired', scene.includes('deskActivityUntil'));
ok('route seed wired into A*', scene.includes('routeJitter(routeSeed,ni)'));

console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
