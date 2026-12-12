/* SYNTHETIC DATA: self-test of LV.fit and LV.align maths only. Writes nothing; never used as data.
 * Usage: node core/tests/synthetic_fit.js   (exit 1 on failure)
 */
'use strict';
const path = require('path');
['zmeter.js', 'fit.js', 'align.js'].forEach(f => require(path.join(__dirname, '..', f)));
const LV = globalThis.LV;
let fail = 0; const check = (name, ok, info) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ': ' + info : ''}`); if (!ok) fail++; };

// 1. exact harmonic curve (no noise): coefficients recovered to rounding
const phi = Array.from({length: 46}, (_, i) => 8 * i);
const truth = {D: 0.3, P1: -0.05, P2: 0.02, C1: 0.11, C2: -0.07, L1: 0.04, L2: 0.13};
const rad = Math.PI / 180;
const f = p => truth.D + truth.P1 * Math.sin(p * rad) + truth.P2 * Math.cos(p * rad) + truth.C1 * Math.sin(2 * p * rad)
  + truth.C2 * Math.cos(2 * p * rad) + truth.L1 * Math.sin(4 * p * rad) + truth.L2 * Math.cos(4 * p * rad);
const y = phi.map(f);
const r = LV.fit.fitTerms(phi, y, LV.fit.TERMS, phi.map(p => p < 360));
const dmax = Math.max(...Object.keys(truth).map(k => Math.abs(r.coef[k] - truth[k])));
check('exact synthetic curve, all terms', dmax < 1e-12 && r.r2 > 1 - 1e-12, `max |Δcoef| ${dmax.toExponential(2)}, R² ${r.r2}`);

// 2. NaN points are dropped, counted, and do not change an exact fit
const y2 = y.slice(); y2[3] = NaN; y2[17] = NaN;
const r2 = LV.fit.fitTerms(phi, y2, LV.fit.TERMS, phi.map(p => p < 360));
check('NaN points dropped', r2.N === 43 && Math.abs(r2.coef.C1 - truth.C1) < 1e-12, `N ${r2.N}`);

// 3. too few points -> error, not a fit
const r3 = LV.fit.fitTerms(phi.slice(0, 5), y.slice(0, 5), LV.fit.TERMS, [true, true, true, true, true]);
check('N <= k refused', !!r3.error, r3.error);

// 4. integer shift of a synthetic profile is recovered by findShifts
const n = 41, base = Array.from({length: n}, (_, i) => 1 + Math.exp(-((i - 20) ** 2) / 18));
const frame = [0, 1.5, -2, 0.5].map(s => LV.align.shiftProfile(base, -s));
const sh = LV.align.findShifts(frame.map(row => row.map(v => Number.isFinite(v) ? v : NaN)));
check('shift of a synthetic profile recovered', sh.every((s, i) => Math.abs(s - ([0, 1.5, -2, 0.5][i] - [0, 1.5, -2, 0.5].reduce((a, b) => a + b) / 4)) < 0.06),
  sh.map(v => v.toFixed(3)).join(', '));

// 5. ZMeter reader accepts bare NaN (Python json) without touching strings
const z = LV.zmeter.parse('{"levels":{"level0":{"setters":{"setter0":{"channel":"a"}},"setting_array":[[1,2]],"getters":["g"],"manual_set_before":{}}},"data":[[[NaN,1.5]]],"name":"NaN-Infinity"}', 't.json');
check('bare NaN parsed as missing', Number.isNaN(LV.zmeter.getter(z, 'g')[0]) && z.name === 'NaN-Infinity');
process.exit(fail ? 1 : 0);
