/* Pure retry-budget arithmetic. No DOM, no I/O. */
(function (root) {
  'use strict';

  // Deterministic PRNG (mulberry32) so jitter is reproducible from a seed.
  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Compute the delay (seconds) before attempt i (i starts at 1 = first retry).
  function delayForAttempt(schedule, i, baseDelay, jitter, rng) {
    if (i <= 0) return 0;
    var d;
    if (schedule === 'fixed') {
      d = baseDelay;
    } else if (schedule === 'linear') {
      d = baseDelay * i;
    } else { // exponential with jitter
      d = baseDelay * Math.pow(2, i - 1);
      if (jitter > 0) {
        var r = rng ? rng() : 0.5;
        // full jitter: uniform in [d*(1-jitter), d*(1+jitter)]
        d = d * (1 - jitter + 2 * jitter * r);
      }
    }
    return d < 0 ? 0 : d;
  }

  // Build the attempt timeline: array of {attempt, time, delay}.
  // Attempt 1 fires at t=0; each subsequent attempt fires after its delay.
  function buildTimeline(opts) {
    var schedule = opts.schedule || 'fixed';
    var baseDelay = Number(opts.baseDelay) || 0;
    var maxAttempts = Math.max(1, Math.floor(Number(opts.maxAttempts) || 1));
    var jitter = Math.min(1, Math.max(0, Number(opts.jitter) || 0));
    var rng = makeRng(Number(opts.seed) || 1);
    var timeline = [];
    var t = 0;
    for (var i = 1; i <= maxAttempts; i++) {
      var delay = i === 1 ? 0 : delayForAttempt(schedule, i - 1, baseDelay, jitter, rng);
      t += delay;
      timeline.push({ attempt: i, time: t, delay: delay });
    }
    return timeline;
  }

  // Peak number of attempts inside any sliding window of windowSec.
  function peakBurst(timeline, windowSec) {
    var w = Number(windowSec) || 0;
    if (w <= 0) return timeline.length;
    var times = timeline.map(function (a) { return a.time; });
    var peak = 0;
    for (var i = 0; i < times.length; i++) {
      var count = 0;
      for (var j = i; j < times.length; j++) {
        if (times[j] - times[i] < w) count++; else break;
      }
      if (count > peak) peak = count;
    }
    return peak;
  }

  // Per-attempt window occupancy (how many attempts share the window starting at that attempt).
  function occupancy(timeline, windowSec) {
    var w = Number(windowSec) || 0;
    return timeline.map(function (a, i) {
      var count = 0;
      for (var j = i; j < timeline.length; j++) {
        if (timeline[j].time - a.time < w) count++; else break;
      }
      return count;
    });
  }

  // Simulate the whole policy and produce a verdict.
  function simulate(opts) {
    var rateLimit = Math.max(1, Math.floor(Number(opts.rateLimit) || 1));
    var windowSec = Math.max(0.001, Number(opts.windowSec) || 1);
    var outageSec = Math.max(0, Number(opts.outageSec) || 0);
    var guarantee = Math.min(100, Math.max(0, Number(opts.guarantee) || 0));

    var timeline = buildTimeline(opts);
    var peak = peakBurst(timeline, windowSec);
    var occ = occupancy(timeline, windowSec);
    var totalAttempts = timeline.length;
    var lastTime = totalAttempts ? timeline[totalAttempts - 1].time : 0;

    var rateViolated = peak > rateLimit;
    var exhaustedBeforeOutage = lastTime < outageSec;

    // Delivery guarantee model: an attempt succeeds only if it lands after the outage ends.
    // Probability of success per attempt is 1 if it lands after outage, else 0.
    // We report the fraction of the outage window covered by attempts (coverage).
    var attemptsAfterOutage = timeline.filter(function (a) { return a.time >= outageSec; }).length;
    var coverage = totalAttempts ? attemptsAfterOutage / totalAttempts : 0;
    var meetsGuarantee = coverage * 100 >= guarantee;

    var verdict;
    if (rateViolated) verdict = 'fail';
    else if (exhaustedBeforeOutage) verdict = 'fail';
    else if (!meetsGuarantee) verdict = 'warn';
    else verdict = 'pass';

    var reasons = [];
    if (rateViolated) reasons.push('Peak burst ' + peak + ' exceeds rate limit ' + rateLimit + ' per ' + windowSec + 's window.');
    if (exhaustedBeforeOutage) reasons.push('Retries exhausted at ' + round2(lastTime) + 's, before outage ends at ' + round2(outageSec) + 's.');
    if (!meetsGuarantee) reasons.push('Only ' + round2(coverage * 100) + '% of attempts land after the outage; guarantee is ' + guarantee + '%.');
    if (!reasons.length) reasons.push('Schedule respects the rate limit and covers the outage window.');

    return {
      timeline: timeline,
      occupancy: occ,
      totalAttempts: totalAttempts,
      peakBurst: peak,
      giveUpTime: lastTime,
      rateViolated: rateViolated,
      exhaustedBeforeOutage: exhaustedBeforeOutage,
      coverage: coverage,
      meetsGuarantee: meetsGuarantee,
      verdict: verdict,
      reasons: reasons
    };
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  var api = {
    makeRng: makeRng,
    delayForAttempt: delayForAttempt,
    buildTimeline: buildTimeline,
    peakBurst: peakBurst,
    occupancy: occupancy,
    simulate: simulate,
    round2: round2
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.RetryBudgetLogic = api;
})(typeof window !== 'undefined' ? window : this);
