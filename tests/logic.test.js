var assert = require('assert');
var L = require('../assets/logic.js');

var checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }
function eq(a, b, msg) { assert.strictEqual(a, b, msg); checks++; }

// Deterministic RNG
var r1 = L.makeRng(42), r2 = L.makeRng(42);
ok(r1() === r2(), 'same seed yields same first value');

// Fixed schedule: every retry waits baseDelay
var tl = L.buildTimeline({ schedule: 'fixed', baseDelay: 2, maxAttempts: 4, jitter: 0, seed: 1 });
eq(tl.length, 4, 'fixed timeline length');
eq(tl[0].time, 0, 'first attempt at t=0');
eq(tl[1].time, 2, 'second attempt at t=2');
eq(tl[3].time, 6, 'fourth attempt at t=6');

// Linear schedule: delay grows with attempt index
var lin = L.buildTimeline({ schedule: 'linear', baseDelay: 1, maxAttempts: 4, jitter: 0, seed: 1 });
eq(lin[1].time, 1, 'linear attempt 2 at t=1');
eq(lin[2].time, 3, 'linear attempt 3 at t=3');
eq(lin[3].time, 6, 'linear attempt 4 at t=6');

// Exponential with zero jitter: 1,2,4,...
var exp = L.buildTimeline({ schedule: 'exponential', baseDelay: 1, maxAttempts: 4, jitter: 0, seed: 1 });
eq(exp[1].time, 1, 'exp attempt 2 at t=1');
eq(exp[2].time, 3, 'exp attempt 3 at t=3');
eq(exp[3].time, 7, 'exp attempt 4 at t=7');

// Peak burst: 3 attempts within 1s window
var burst = [ {time:0}, {time:0.2}, {time:0.5}, {time:5} ];
eq(L.peakBurst(burst, 1), 3, 'peak burst counts 3 in 1s window');
eq(L.peakBurst(burst, 10), 4, 'peak burst counts all in 10s window');

// Occupancy per attempt
var occ = L.occupancy(burst, 1);
eq(occ[0], 3, 'occupancy at first attempt is 3');
eq(occ[3], 1, 'occupancy at last attempt is 1');

// Simulate: rate violation
var res = L.simulate({ rateLimit: 2, windowSec: 1, outageSec: 10, guarantee: 50, schedule: 'fixed', baseDelay: 0.1, maxAttempts: 5, jitter: 0, seed: 1 });
ok(res.rateViolated, 'rate violated when burst exceeds limit');
eq(res.verdict, 'fail', 'verdict fail on rate violation');

// Simulate: exhausted before outage
var res2 = L.simulate({ rateLimit: 100, windowSec: 1, outageSec: 100, guarantee: 50, schedule: 'fixed', baseDelay: 1, maxAttempts: 3, jitter: 0, seed: 1 });
ok(res2.exhaustedBeforeOutage, 'exhausted before outage');
eq(res2.verdict, 'fail', 'verdict fail on exhaustion');

// Simulate: pass
var res3 = L.simulate({ rateLimit: 100, windowSec: 1, outageSec: 2, guarantee: 50, schedule: 'fixed', baseDelay: 1, maxAttempts: 5, jitter: 0, seed: 1 });
ok(!res3.rateViolated, 'no rate violation');
ok(!res3.exhaustedBeforeOutage, 'not exhausted before outage');
eq(res3.verdict, 'pass', 'verdict pass');

// Coverage: attempts after outage
ok(res3.coverage > 0, 'coverage positive when attempts land after outage');

// Round2
eqq(L.round2(1.2345), 1.23, 'round2');
function eqq(a, b, m) { eq(a, b, m); }

console.log('ok - ' + checks + ' checks passed');
