// The engine's 60 Hz loop on Windows' 15.6 ms timer grid, with a fake clock: exact and independent of this machine's load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTicker } from '../engine/ticker.js';

/** A clock whose timers only wake on multiples of `grid` ms, like Windows' default timer resolution. */
function coarseClock(grid) {
  let t = 0, id = 0;
  const timers = new Map();
  return {
    now: () => t,
    set: (fn, ms) => { timers.set(++id, { fn, at: Math.ceil((t + ms) / grid - 1e-9) * grid }); return id; },
    clear: (i) => timers.delete(i),
    stall: (ms) => { t += ms; },
    pending: () => timers.size,
    run(until) {
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) { t = Math.max(t, until); return; }
        timers.delete(next[0]);
        t = Math.max(t, next[1].at);
        next[1].fn();
      }
    },
  };
}
const GRID = 15.625, PERIOD = 1000 / 60;

test('ticker: 60 Hz on a 15.6 ms timer grid, where a plain interval falls to about half', () => {
  const a = coarseClock(GRID);
  let n = 0;
  startTicker(() => { n++; }, 60, a);
  a.run(10000);
  assert.ok(Math.abs(n / 10 - 60) < 1, `${n / 10} Hz`);
  // the control: what setInterval does (the period counted from the callback) on the very same clock
  const b = coarseClock(GRID);
  let m = 0;
  const again = () => { m++; b.set(again, PERIOD); };
  b.set(again, PERIOD);
  b.run(10000);
  assert.ok(m / 10 < 45, `the grid does slow a plain interval down (${m / 10} Hz)`);
});

test('ticker: 60 Hz on a fine timer too', () => {
  const c = coarseClock(1);
  let n = 0;
  startTicker(() => { n++; }, 60, c);
  c.run(10000);
  assert.ok(Math.abs(n / 10 - 60) < 1, `${n / 10} Hz`);
});

test('ticker: a stall is not followed by a burst of the missed ticks', () => {
  const c = coarseClock(1);
  const at = [];
  startTicker(() => { at.push(c.now()); if (at.length === 10) c.stall(2000); }, 60, c);
  c.run(3000);
  const resumed = at.filter((t) => t > 2000 && t <= 2500).length; // 2000 ms stall from ~167 ms: ~333 ms left in this window
  assert.ok(resumed <= 21, `${resumed} ticks right after the stall`);
  assert.ok(resumed >= 18, `it goes on (${resumed})`);
});

test('ticker: stop, also from inside a tick, leaves no timer behind', () => {
  const c = coarseClock(1);
  let n = 0;
  const stop = startTicker(() => { if (++n === 3) stop(); }, 60, c);
  c.run(1000);
  assert.equal(n, 3);
  assert.equal(c.pending(), 0);
  startTicker(() => { n++; }, 60, c)();
  assert.equal(c.pending(), 0);
});
