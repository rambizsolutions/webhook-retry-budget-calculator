/* UI wiring only. All arithmetic lives in logic.js. */
(function () {
  'use strict';
  var L = window.RetryBudgetLogic;

  var ids = ['rateLimit','windowSec','outageSec','guarantee','schedule','baseDelay','maxAttempts','jitter','seed'];
  var el = {};
  ids.forEach(function (id) { el[id] = document.getElementById(id); });
  var verdictEl = document.getElementById('verdict');
  var statsEl = document.getElementById('stats');
  var chartEl = document.getElementById('chart');
  var legendEl = document.getElementById('legend');
  var shareMsg = document.getElementById('shareMsg');

  function readConfig() {
    return {
      rateLimit: Number(el.rateLimit.value),
      windowSec: Number(el.windowSec.value),
      outageSec: Number(el.outageSec.value),
      guarantee: Number(el.guarantee.value),
      schedule: el.schedule.value,
      baseDelay: Number(el.baseDelay.value),
      maxAttempts: Number(el.maxAttempts.value),
      jitter: Number(el.jitter.value),
      seed: Number(el.seed.value)
    };
  }

  function writeConfig(cfg) {
    ids.forEach(function (id) {
      if (cfg[id] !== undefined && cfg[id] !== null) el[id].value = cfg[id];
    });
  }

  function encodeHash(cfg) {
    var parts = [];
    ids.forEach(function (id) {
      parts.push(encodeURIComponent(id) + '=' + encodeURIComponent(cfg[id]));
    });
    return '#' + parts.join('&');
  }

  function decodeHash(hash) {
    var out = {};
    if (!hash || hash.length < 2) return out;
    hash.slice(1).split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (kv.length === 2) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1]);
    });
    return out;
  }

  function fmt(n) { return L.round2(n); }

  function render(result) {
    verdictEl.className = 'verdict ' + result.verdict;
    var label = result.verdict === 'pass' ? 'PASS' : result.verdict === 'warn' ? 'WARN' : 'FAIL';
    verdictEl.textContent = label + ' — ' + result.reasons.join(' ');

    var rows = [
      ['Total attempts', result.totalAttempts],
      ['Peak burst', result.peakBurst + ' / window'],
      ['Time to give up', fmt(result.giveUpTime) + 's'],
      ['Rate limit violated', result.rateViolated ? 'yes' : 'no'],
      ['Exhausted before outage', result.exhaustedBeforeOutage ? 'yes' : 'no'],
      ['Coverage after outage', fmt(result.coverage * 100) + '%']
    ];
    statsEl.innerHTML = '';
    rows.forEach(function (r) {
      var d = document.createElement('div');
      var dt = document.createElement('dt'); dt.textContent = r[0];
      var dd = document.createElement('dd'); dd.textContent = r[1];
      d.appendChild(dt); d.appendChild(dd);
      statsEl.appendChild(d);
    });

    chartEl.innerHTML = '';
    var maxOcc = 1;
    result.occupancy.forEach(function (o) { if (o > maxOcc) maxOcc = o; });
    result.timeline.forEach(function (a, i) {
      var occ = result.occupancy[i];
      var bar = document.createElement('div');
      bar.className = 'bar' + (occ > Number(el.rateLimit.value) ? ' over' : '');
      var h = Math.max(6, Math.round((occ / maxOcc) * 140));
      bar.style.height = h + 'px';
      var tip = document.createElement('span');
      tip.className = 'tip';
      tip.textContent = '#' + a.attempt + ' @ ' + fmt(a.time) + 's (occ ' + occ + ')';
      bar.appendChild(tip);
      chartEl.appendChild(bar);
    });

    legendEl.innerHTML = '<span><i class="sw" style="background:var(--accent)"></i>within limit</span>' +
      '<span><i class="sw" style="background:var(--bad)"></i>over limit</span>';
  }

  function run() {
    var cfg = readConfig();
    var result = L.simulate(cfg);
    render(result);
    history.replaceState(null, '', encodeHash(cfg));
  }

  document.getElementById('run').addEventListener('click', run);
  document.getElementById('share').addEventListener('click', function () {
    var cfg = readConfig();
    var url = location.origin + location.pathname + encodeHash(cfg);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        shareMsg.textContent = 'Link copied.';
      }, function () {
        shareMsg.textContent = 'Copy failed; URL is in the address bar.';
      });
    } else {
      shareMsg.textContent = 'URL is in the address bar.';
    }
  });

  // Load config from hash on start.
  var fromHash = decodeHash(location.hash);
  if (Object.keys(fromHash).length) writeConfig(fromHash);
  run();
})();
