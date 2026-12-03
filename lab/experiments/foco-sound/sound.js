// Foco — sound. Plays the performance's track through the room (every wall, its low end on the sub) and LISTENS to it: three bands,
// the level, onsets and big hits, ~30 times a second, sent to the visual (BroadcastChannel 'foco') so the light reacts: glitches on
// onsets, a white frame on a hit, a strobe while the track is dense and loud, the image warping with the bass.
// The track: ./track.mp3 (or .ogg/.wav, param `track`). With no file, a test pattern (kick, snare, hats) so the lab can try it.
// Never connected to ctx.destination: the host owns the master, the limiter and the fades.
export default async function start(host) {
  const { audio } = host;
  const ctx = audio.ctx;
  const P = Object.assign({ track: 'track.mp3', volume: 0.8, sub: 0.6, loop: true, test: true }, host.params);
  const room = audio.roomInput(), subIn = audio.subInput();
  const out = ctx.createGain(); out.gain.value = 0; out.connect(room);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 110; const subG = ctx.createGain(); subG.gain.value = P.sub; out.connect(lp); lp.connect(subG); subG.connect(subIn);
  const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.2;
  const tap = ctx.createGain(); tap.gain.value = 0; an.connect(tap); tap.connect(room);   // keeps the analyser in the rendered graph, silent
  const pre = ctx.createGain(); pre.connect(out); pre.connect(an);

  // ---- the track (or the test pattern)
  let src = null, testTimer = null;
  async function load(name) {
    try { const r = await fetch(new URL('./' + name, import.meta.url)); if (!r.ok) throw new Error(r.status); return await ctx.decodeAudioData(await r.arrayBuffer()); } catch { return null; }
  }
  const buf = await load(P.track);
  if (buf) {
    src = ctx.createBufferSource(); src.buffer = buf; src.loop = P.loop !== false; src.connect(pre); src.start(ctx.currentTime + 0.1);
  } else if (P.test !== false) {
    // a test pattern at 120 BPM: kick on 1 and 3, snare on 2 and 4, hats on eighths, a crash every 4 bars, a loud bar every 8
    const beat = 0.5; let next = ctx.currentTime + 0.2, n = 0;
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const hit = (t, f0, f1, dur, g, nz, hp) => {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(e); e.connect(pre); o.start(t); o.stop(t + dur + 0.05);
      if (nz) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ne = ctx.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = hp; ne.gain.setValueAtTime(nz, t); ne.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(f); f.connect(ne); ne.connect(pre); s.start(t); s.stop(t + dur + 0.05); }
    };
    testTimer = setInterval(() => {
      while (next < ctx.currentTime + 0.3) {
        const b = n % 4, bar = Math.floor(n / 4), loud = bar % 8 >= 6 ? 1.6 : 1;
        if (b === 0 || b === 2) hit(next, 140, 45, 0.45, 0.5 * loud, 0, 0);
        if (b === 1 || b === 3) hit(next, 220, 160, 0.22, 0.12 * loud, 0.25 * loud, 1500);
        hit(next, 9000, 8000, 0.05, 0.0, 0.05 * loud, 7000); hit(next + beat / 2, 9000, 8000, 0.05, 0.0, 0.04 * loud, 7000);
        if (n % 16 === 0) hit(next, 300, 200, 1.6, 0.05, 0.35, 3000);
        next += beat; n++;
      }
    }, 80);
  }
  out.gain.setTargetAtTime(P.volume, ctx.currentTime, 0.3);

  // ---- listening: bands, level, onsets (spectral flux over an adaptive threshold), big hits
  const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('foco') : null;
  const F = new Float32Array(an.frequencyBinCount), prev = new Float32Array(an.frequencyBinCount), T = new Float32Array(an.fftSize);
  const hz = ctx.sampleRate / an.fftSize, band = (a, b) => [Math.floor(a / hz), Math.ceil(b / hz)];
  const BL = band(30, 150), BM = band(150, 2000), BH = band(2000, 10000);
  const hist = []; let lastOnset = 0, lastHit = 0, slow = 0;
  const timer = setInterval(() => {
    an.getFloatFrequencyData(F); an.getFloatTimeDomainData(T);
    let rms = 0; for (let i = 0; i < T.length; i++) rms += T[i] * T[i]; rms = Math.sqrt(rms / T.length);
    const e = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += Math.pow(10, F[i] / 20); return s / Math.max(1, b - a); };
    const low = e(BL), mid = e(BM), high = e(BH);
    let flux = 0; for (let i = BL[0]; i < BM[1]; i++) { const m = Math.pow(10, F[i] / 20), d = m - prev[i]; if (d > 0) flux += d; prev[i] = m; } for (let i = BM[1]; i < prev.length; i++) prev[i] = Math.pow(10, F[i] / 20);
    hist.push(flux); if (hist.length > 32) hist.shift();
    const mean = hist.reduce((a, b) => a + b, 0) / hist.length, sd = Math.sqrt(hist.reduce((a, b) => a + (b - mean) * (b - mean), 0) / hist.length);
    const now = performance.now() / 1000;
    const onset = flux > mean + 1.5 * sd && flux > 0.002 && now - lastOnset > 0.12; if (onset) lastOnset = now;
    slow += (rms - slow) * 0.02;
    const big = onset && flux > mean + 3.5 * sd && rms > slow * 1.6 && now - lastHit > 1.2; if (big) lastHit = now;
    try { bc?.postMessage({ type: 'audio', low, mid, high, rms, slow, onset, hit: big }); } catch { /* alone */ }
  }, 33);

  return {
    setParams(p) { Object.assign(P, p); out.gain.setTargetAtTime(P.volume, ctx.currentTime, 0.2); subG.gain.setTargetAtTime(P.sub, ctx.currentTime, 0.2); if (src) src.loop = P.loop !== false; },
    async stop(fadeMs = 800) {
      clearInterval(timer); if (testTimer) clearInterval(testTimer);
      out.gain.setTargetAtTime(0, ctx.currentTime, fadeMs / 4000);
      await new Promise((r) => setTimeout(r, fadeMs));
      try { src?.stop(); } catch { /* */ } try { out.disconnect(); bc?.close(); } catch { /* */ }
    },
  };
}
