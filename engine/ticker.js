// A steady loop on a coarse timer. Windows wakes timers on a 15.6 ms grid, and setInterval counts each period from the
// previous callback: 16.7 ms becomes 31.2 ms most of the time (measured 36-41 Hz instead of 60). Here every tick has a
// fixed due time and a late one shortens the next wait, so the average rate is the one asked for.

/** Calls `fn` `hz` times a second until the returned function is called. Ticks missed in a stall are dropped, never replayed. */
export function startTicker(fn, hz, { now = () => performance.now(), set = setTimeout, clear = clearTimeout } = {}) {
  const period = 1000 / hz;
  let due = now() + period, timer = null, on = true;
  const arm = () => { timer = set(run, Math.max(1, due - now())); };
  function run() {
    try { fn(); } finally {
      if (on) {
        due += period;
        const t = now();
        if (t - due > 2 * period) due = t + period; // the process was busy elsewhere: go on from here
        arm();
      }
    }
  }
  arm();
  return () => { on = false; clear(timer); };
}
