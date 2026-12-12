/* lab-viz-templates core: 1D profile alignment vs a polarization angle (browser and node).
 *
 * Port of pipelines\linecut_qwp.py (TXT12 CO2 campaign, runs 17/18/22/23; functions shift_profile,
 * find_shifts, fringe_rms, shift_curve) and scipy.ndimage.gaussian_filter1d(mode='nearest', truncate=4).
 *
 * Method (same parameters as the Python pipeline; every value is reported in the Method panel):
 *   1. frame for the shift: the gate frame with the weakest fringes, fringe RMS = std of
 *      R/mean(row) minus its Gaussian smoothing (sigma FRINGE_SIGMA points), points FRINGE_PTS[0]..[1]-1;
 *   2. R/mean per angle on that frame, Gaussian smoothing SMOOTH_SIGMA points along the line;
 *   3. least-squares shift per angle on SHIFT_GRID against the mean profile, N_PASS passes,
 *      >= MIN_OVERLAP overlapping points, mean shift 0 after each pass;
 *   4. shift vs angle smoothed by a harmonic fit with SHIFT_ORDERS (core fit.js, toolbox design);
 *   5. applied to every frame and channel: aligned(x) = raw(x + shift), linear interpolation,
 *      NaN outside the line (no extrapolation, nothing filled).
 *
 * API (globalThis.LV.align): DEFAULTS, gaussian1d, shiftProfile, findShifts, fringeRms, shiftCurve, shiftCube
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};

  const DEFAULTS = {SMOOTH_SIGMA: 2.0, GRID_MIN: -6, GRID_MAX: 6.0001, GRID_STEP: 0.05, N_PASS: 3, MIN_OVERLAP: 30,
                    SHIFT_ORDERS: [0, 1, 2], FRINGE_SIGMA: 3, FRINGE_PTS: [3, 45]};

  // scipy.ndimage.gaussian_filter1d(x, sigma, mode='nearest', truncate=4.0)
  function gaussian1d(x, sigma) {
    const r = Math.floor(4.0 * sigma + 0.5), w = [];
    let s = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-0.5 * i * i / (sigma * sigma)); w.push(v); s += v; }
    for (let i = 0; i < w.length; i++) w[i] /= s;
    const n = x.length, out = new Array(n);
    for (let p = 0; p < n; p++) {
      let a = 0;
      for (let i = -r; i <= r; i++) a += w[i + r] * x[Math.min(n - 1, Math.max(0, p + i))];
      out[p] = a;
    }
    return out;
  }

  // np.interp(x + s, x, a, left=nan, right=nan)
  function shiftProfile(a, s) {
    const n = a.length, out = new Array(n);
    for (let i = 0; i < n; i++) {
      const q = i + s;
      if (q < 0 || q > n - 1) { out[i] = NaN; continue; }
      const j = Math.floor(q);
      out[i] = j >= n - 1 ? a[n - 1] : (a[j + 1] - a[j]) * (q - j) + a[j];
    }
    return out;
  }

  // np.arange(GRID_MIN, GRID_MAX, GRID_STEP) value for value: numpy fills start + k * ((start + step) - start)
  function grid(o) {
    const n = Math.ceil((o.GRID_MAX - o.GRID_MIN) / o.GRID_STEP), d = (o.GRID_MIN + o.GRID_STEP) - o.GRID_MIN, g = [];
    for (let k = 0; k < n; k++) g.push(o.GRID_MIN + k * d);
    return g;
  }

  function nanmeanCols(rows) {
    const n = rows[0].length, out = new Array(n);
    for (let c = 0; c < n; c++) { let s = 0, m = 0; for (const r of rows) if (Number.isFinite(r[c])) { s += r[c]; m++; } out[c] = m ? s / m : NaN; }
    return out;
  }

  function findShifts(prof, opt) {
    const o = Object.assign({}, DEFAULTS, opt || {}), G = grid(o);
    const sh = new Array(prof.length).fill(0);
    for (let pass = 0; pass < o.N_PASS; pass++) {
      const ref = nanmeanCols(prof.map((p, i) => shiftProfile(p, sh[i])));
      for (let i = 0; i < prof.length; i++) {
        let bestV = Infinity, bestS = 0;
        for (const s of G) {
          const q = shiftProfile(prof[i], s);
          let acc = 0, m = 0;
          for (let c = 0; c < q.length; c++) if (Number.isFinite(q[c]) && Number.isFinite(ref[c])) { const d = q[c] - ref[c]; acc += d * d; m++; }
          if (m >= o.MIN_OVERLAP) { const v = acc / m; if (v < bestV) { bestV = v; bestS = s; } }
        }
        sh[i] = bestS;
      }
      const mean = sh.reduce((a, b) => a + b, 0) / sh.length;
      for (let i = 0; i < sh.length; i++) sh[i] -= mean;
    }
    return sh;
  }

  const rowNorm = row => { const m = row.reduce((a, b) => a + b, 0) / row.length; return row.map(v => v / m); };

  // fringe RMS per frame; r[frame][angle][point]
  function fringeRms(r, opt) {
    const o = Object.assign({}, DEFAULTS, opt || {}), [a, b] = o.FRINGE_PTS;
    return r.map(fr => {
      const vals = [];
      fr.forEach(row => { const x = rowNorm(row), sm = gaussian1d(x, o.FRINGE_SIGMA); for (let c = a; c < Math.min(b, x.length); c++) vals.push(x[c] - sm[c]); });
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      return Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length);
    });
  }

  // shift vs angle from one frame (index k0; null = weakest fringes). phiDeg: angles; r: reflection cube
  function shiftCurve(r, phiDeg, k0, opt) {
    const o = Object.assign({}, DEFAULTS, opt || {});
    const fr = fringeRms(r, o);
    const k = (k0 === null || k0 === undefined) ? fr.indexOf(Math.min(...fr)) : k0;
    const prof = r[k].map(row => gaussian1d(rowNorm(row), o.SMOOTH_SIGMA));
    const raw = findShifts(prof, o);
    const terms = LV.fit.harmonicTerms(o.SHIFT_ORDERS);
    const hf = LV.fit.fitTerms(phiDeg, raw, terms);
    const applied = phiDeg.map(p => hf.model(p));
    return {k0: k, fringe: fr, raw, applied, fit: {coef: hf.coef, err: hf.err, r2: hf.r2}, params: o};
  }

  // cube[frame][angle][point] -> same shape, every frame shifted by shift[angle]
  function shiftCube(cube, shift) { return cube.map(fr => fr.map((row, i) => shiftProfile(row, shift[i]))); }

  LV.align = {DEFAULTS, grid, gaussian1d, shiftProfile, findShifts, fringeRms, shiftCurve, shiftCube};
  if (typeof module !== 'undefined' && module.exports) module.exports = LV.align;
})(typeof globalThis !== 'undefined' ? globalThis : window);
