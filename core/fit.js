/* lab-viz-templates core: linear least-squares harmonic fits (browser and node).
 *
 * Reference: XZtoolbox_v2.harmonics.fit (unweighted, absolute_sigma=False). Same conventions:
 *   coefficients from least squares; covariance = (X^T X)^-1 * chi2 / dof, dof = N - k
 *   (noise taken from the residuals); err = sqrt(diag(cov));
 *   rms = sqrt(SSR / dof)  (toolbox definition);  R^2 = 1 - SSR / SST.
 * Points with a non-finite y, or not selected by `use`, are left out (listed in the result).
 *
 * Terms are given as [{name, f(phiRad)}]; harmonicTerms() builds the usual ones.
 * Toolbox names: D = a0, P1 = b1, P2 = a1, C1 = b2, C2 = a2, L1 = b4, L2 = a4.
 *
 * API (globalThis.LV.fit):
 *   TERMS: the standard photocurrent term list (D, P1, P2, C1, C2, L1, L2)
 *   fitTerms(xDeg, y, terms, use) -> {names, coef, err, cov, N, k, dof, ssr, rms, r2, used, dropped,
 *                                    model(xDeg), component(name, xDeg), residuals} or {error}
 *   lstsq(X, Y) -> {beta, inv} solved through Householder QR (stable for the small systems here)
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};
  const R = Math.PI / 180;

  const TERMS = [
    {name: 'D',  label: 'D',        toolbox: 'a0', order: 0, f: p => 1},
    {name: 'P1', label: 'P1 sin φ',  toolbox: 'b1', order: 1, f: p => Math.sin(p)},
    {name: 'P2', label: 'P2 cos φ',  toolbox: 'a1', order: 1, f: p => Math.cos(p)},
    {name: 'C1', label: 'C1 sin 2φ', toolbox: 'b2', order: 2, f: p => Math.sin(2 * p)},
    {name: 'C2', label: 'C2 cos 2φ', toolbox: 'a2', order: 2, f: p => Math.cos(2 * p)},
    {name: 'L1', label: 'L1 sin 4φ', toolbox: 'b4', order: 4, f: p => Math.sin(4 * p)},
    {name: 'L2', label: 'L2 cos 4φ', toolbox: 'a4', order: 4, f: p => Math.cos(4 * p)},
  ];

  // Generic harmonic terms for orders (toolbox design(): a0; a_n = cos, b_n = sin)
  function harmonicTerms(orders) {
    const t = [];
    orders.forEach(n => {
      if (n === 0) t.push({name: 'a0', toolbox: 'a0', order: 0, f: p => 1});
      else { t.push({name: `a${n}`, toolbox: `a${n}`, order: n, f: p => Math.cos(n * p)});
             t.push({name: `b${n}`, toolbox: `b${n}`, order: n, f: p => Math.sin(n * p)}); }
    });
    return t;
  }

  // Householder QR least squares; returns beta and (R^T R)^-1 = (X^T X)^-1
  function lstsq(X, Y) {
    const n = X.length, k = X[0].length;
    const A = X.map(r => r.slice()), b = Y.slice();
    const Rm = Array.from({length: k}, () => new Array(k).fill(0));
    for (let j = 0; j < k; j++) {
      let norm = 0; for (let i = j; i < n; i++) norm += A[i][j] * A[i][j];
      norm = Math.sqrt(norm);
      if (norm === 0) return null;
      const s = A[j][j] > 0 ? -norm : norm;
      const v = new Array(n).fill(0); v[j] = A[j][j] - s; for (let i = j + 1; i < n; i++) v[i] = A[i][j];
      let vv = 0; for (let i = j; i < n; i++) vv += v[i] * v[i];
      if (vv > 0) {
        for (let c = j; c < k; c++) { let d = 0; for (let i = j; i < n; i++) d += v[i] * A[i][c]; d = 2 * d / vv; for (let i = j; i < n; i++) A[i][c] -= d * v[i]; }
        let d = 0; for (let i = j; i < n; i++) d += v[i] * b[i]; d = 2 * d / vv; for (let i = j; i < n; i++) b[i] -= d * v[i];
      }
    }
    for (let i = 0; i < k; i++) for (let j = i; j < k; j++) Rm[i][j] = A[i][j];
    for (let i = 0; i < k; i++) if (Math.abs(Rm[i][i]) < 1e-12 * Math.abs(Rm[0][0])) return null;   // rank deficient
    const beta = new Array(k).fill(0);
    for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < k; j++) s -= Rm[i][j] * beta[j]; beta[i] = s / Rm[i][i]; }
    // Rinv (upper triangular), inv = Rinv Rinv^T
    const Ri = Array.from({length: k}, () => new Array(k).fill(0));
    for (let i = k - 1; i >= 0; i--) {
      Ri[i][i] = 1 / Rm[i][i];
      for (let j = i + 1; j < k; j++) { let s = 0; for (let m = i + 1; m <= j; m++) s += Rm[i][m] * Ri[m][j]; Ri[i][j] = -s / Rm[i][i]; }
    }
    const inv = Array.from({length: k}, (_, i) => Array.from({length: k}, (_, j) => { let s = 0; for (let m = Math.max(i, j); m < k; m++) s += Ri[i][m] * Ri[j][m]; return s; }));
    return {beta, inv};
  }

  function fitTerms(xDeg, y, terms, use) {
    const idx = [], dropped = [];
    for (let i = 0; i < xDeg.length; i++) {
      if (use && !use[i]) { dropped.push({i, why: 'left out by setting'}); continue; }
      if (!Number.isFinite(y[i])) { dropped.push({i, why: 'no value (NaN)'}); continue; }
      idx.push(i);
    }
    const k = terms.length, N = idx.length;
    if (N <= k) return {error: `${N} points for ${k} terms: not enough to fit`, N, k, dropped};
    const X = idx.map(i => terms.map(t => t.f(xDeg[i] * R)));
    const Y = idx.map(i => y[i]);
    const sol = lstsq(X, Y);
    if (!sol) return {error: 'terms are not independent on these angles (singular design)', N, k, dropped};
    const {beta, inv} = sol;
    const yhat = X.map(r => r.reduce((s, v, j) => s + v * beta[j], 0));
    const res = Y.map((v, i) => v - yhat[i]);
    const ssr = res.reduce((s, v) => s + v * v, 0);
    const ym = Y.reduce((s, v) => s + v, 0) / N;
    const sst = Y.reduce((s, v) => s + (v - ym) ** 2, 0);
    const dof = N - k, scale = ssr / dof;
    const cov = inv.map(r => r.map(v => v * scale));
    const out = {names: terms.map(t => t.name), coef: {}, err: {}, cov, N, k, dof, ssr, rms: Math.sqrt(ssr / dof),
                 r2: 1 - ssr / sst, used: idx, dropped, residuals: idx.map((i, m) => ({x: xDeg[i], r: res[m]}))};
    terms.forEach((t, i) => { out.coef[t.name] = beta[i]; out.err[t.name] = Math.sqrt(cov[i][i]); });
    out.model = x => terms.reduce((s, t) => s + out.coef[t.name] * t.f(x * R), 0);
    out.component = (name, x) => { const t = terms.find(q => q.name === name); return t ? out.coef[name] * t.f(x * R) : 0; };
    return out;
  }

  LV.fit = {TERMS, harmonicTerms, lstsq, fitTerms};
  if (typeof module !== 'undefined' && module.exports) module.exports = LV.fit;
})(typeof globalThis !== 'undefined' ? globalThis : window);
