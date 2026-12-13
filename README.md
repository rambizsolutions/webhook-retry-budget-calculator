# Retry Budget Simulator

A single-page, offline tool that simulates a retry schedule against a receiver's rate limit and an expected outage window. It reports total attempts, peak burst rate, time-to-give-up, and a pass/fail verdict, and renders a per-attempt timeline chart. The full configuration is encoded in the URL hash so a policy can be shared.

## What it does

- Enter a rate limit (requests per window), window length, expected outage duration, and a desired delivery guarantee.
- Choose a retry schedule: fixed, linear, or exponential with jitter.
- The tool builds the attempt timeline, computes peak burst within any sliding window, checks whether the rate limit is violated, whether retries exhaust before the outage ends, and whether enough attempts land after the outage to meet the guarantee.
- A per-attempt timeline chart shows window occupancy; bars that exceed the rate limit are highlighted.
- The configuration is written to the URL hash on every run, and a "Copy share link" button copies the full URL.

## How to run

Open `index.html` directly in a browser from the file system. No server, build step, or network access is required.

## How to test

```
node tests/logic.test.js
```

The test file uses only Node's built-in `assert`, prints `ok - N checks passed`, and exits non-zero on failure.

## Limits

- The delivery guarantee is modeled as the fraction of attempts that land at or after the outage end time. It is a simple coverage heuristic, not a probabilistic success model.
- Jitter is deterministic from the seed (mulberry32), so the same seed always produces the same timeline.
- The rate limit is treated as a sliding-window count; fixed-window and token-bucket semantics are not modeled.
- Only one receiver and one outage window are simulated at a time.
- No persistence beyond the URL hash; no accounts, no server, no analytics.
