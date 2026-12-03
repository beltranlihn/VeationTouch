# Builds foco/muro.html: Foco on ONE wall (the front wall, 1920x1200 screen), not interactive, every image inlined, no server needed
# (double-click it, F for full screen). Run from lab/experiments/foco:  python build-muro.py
import base64, re, json, pathlib
here = pathlib.Path(__file__).parent
exp = (here / 'experience.js').read_text(encoding='utf-8')
exp = exp.replace("import { connectExperience } from '/experiences/runtime.js';", "")
uri = lambda f: 'data:image/png;base64,' + base64.b64encode((here / f).read_bytes()).decode()
layers = [uri('wall-plaza.png'), uri('wall-night.png'), uri('wall-mosaic.png')]
defaults = {p['key']: p['default'] for p in json.loads((here / 'manifest.json').read_text(encoding='utf-8'))['params']}
# the one-wall program: by itself, a new spot every ~5 s, often a crossing (round or tall), whole-wall events every ~18 s
defaults.update({'mode': 'auto', 'every': 5, 'lighthouseShare': 0.35, 'turnTime': 11, 'beam': 'mix', 'flashEvery': 18, 'height': 1.55, 'size': 2.4})
shim = r"""
// ---- one wall, no room: a tiny stand-in for the runtime (the experience below is the room's, unchanged)
const __W = 1920, __H = 1200, __PPM = __H / 3.75;
const __q = new URLSearchParams(location.search); let __user = {}; try { __user = JSON.parse(__q.get('params') || '{}'); } catch { /* */ }
const __L = {};
const __vt = { size: { width: __W, height: __H }, canvas: { width: __W, height: __H }, scale: 1, fps: 60, fit: 'fit', sink: 'window', standalone: true, id: 'foco-muro',
  walls: [{ id: 'P2', name: 'P2', rect: { x: 0, y: 0, w: __W, h: __H }, width: __W / __PPM, height: 3.75, pxPerM: __PPM, masks: [] }], closedLoop: true,
  params: Object.assign(__DEFAULTS__, __user), layers: __LAYERS__,
  on(t, fn) { (__L[t] = __L[t] || []).push(fn); return () => {}; }, emit(t, v) { (__L[t] || []).forEach((f) => f(v)); },
  hands: () => [], touches: () => [], toPx: (id, x, y) => [x * __PPM, __H - y * __PPM],
  loop(fn) { let last = performance.now(); const f = (n) => { const dt = Math.min(0.1, Math.max(0, (n - last) / 1000)); last = n; fn(dt); requestAnimationFrame(f); }; requestAnimationFrame(f); },
  frame() {}, media: { available: false } };
const connectExperience = async () => __vt;
// keys for the recording: F full screen · 1 by itself · 2 a round crossing · 3 a tall crossing · 4 flash · 5 burn · 6 light leak · H hide this
addEventListener('keydown', (e) => {
  const P = __vt.params, k = e.key.toLowerCase();
  if (k === 'f') { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }
  if (k === '1') { P.mode = 'auto'; } if (k === '2') { P.mode = 'lighthouse'; P.beam = 'spot'; } if (k === '3') { P.mode = 'lighthouse'; P.beam = 'beam'; }
  if (k === '4' || k === '5' || k === '6') window.__foco?.fire(['flash', 'burn', 'leak'][+k - 4]);
  if ('123'.includes(k)) { const s = window.__foco?.spots || []; for (const o of s) if (o.kind === 'house') o.beamPick = null; __vt.emit('params', P); }
  if (k === 'h') document.getElementById('help').style.display = 'none';
});
"""
shim = shim.replace('__DEFAULTS__', json.dumps(defaults)).replace('__LAYERS__', json.dumps(layers))
html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Foco — one wall</title>
<style>html,body{{margin:0;height:100%;background:#000;overflow:hidden;cursor:none}} canvas{{display:block;width:100vw;height:100vh;object-fit:contain}}
#help{{position:fixed;left:16px;bottom:12px;font:12px/1.5 system-ui,sans-serif;color:#777}}</style></head>
<body><canvas id="c"></canvas><div id="help">F full screen · 1 by itself · 2 round crossing · 3 tall crossing · 4 flash · 5 burn · 6 light leak · H hide</div>
<script type="module">
{shim}
{exp}
</script></body></html>"""
(here / 'muro.html').write_text(html, encoding='utf-8')
print('muro.html', round(len(html) / 1e6, 1), 'MB')
