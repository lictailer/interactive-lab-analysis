/* Compare the page's upload path (analysis.js + core) with the Python reference (py_reference.py output).
 * Usage: node js_check.js RAW.json PC_NA_PER_V REF.json [HWP]
 * Prints the largest differences; exit code 1 if a tolerance is exceeded. Raw file is only read.
 */
'use strict';
const fs = require('fs'), path = require('path');
const core = path.join(__dirname, '..', '..', '..', 'core');
['zmeter.js', 'fit.js', 'align.js'].forEach(f => require(path.join(core, f)));
require(path.join(__dirname, '..', 'analysis.js'));
const LV = globalThis.LV;

const [raw, conv, refFile, hwpArg] = process.argv.slice(2);
const ref = JSON.parse(fs.readFileSync(refFile, 'utf8'));
const scan = LV.zmeter.parse(fs.readFileSync(raw, 'utf8'), path.basename(raw));
const made = LV.linecut.extract(scan, {pc_nA_per_V: +conv});
const ds = hwpArg === undefined ? made[0] : made.find(d => Math.abs(d.source.hwp - +hwpArg) < 1e-9);
LV.linecut.alignDataset(ds);

const nanEq = (a, b) => (a === null || Number.isNaN(a)) && (b === null || Number.isNaN(b));
function maxDiff(a, b, rel) {
  const A = [a].flat(Infinity), B = [b].flat(Infinity);
  if (A.length !== B.length) return {n: -1, max: Infinity, note: `length ${A.length} vs ${B.length}`};
  let m = 0, nanMismatch = 0;
  for (let i = 0; i < A.length; i++) {
    if (nanEq(A[i], B[i])) continue;
    if (A[i] === null || B[i] === null || Number.isNaN(A[i]) || Number.isNaN(B[i])) { nanMismatch++; continue; }
    const d = Math.abs(A[i] - B[i]) / (rel ? Math.max(Math.abs(B[i]), 1e-12) : 1); if (d > m) m = d;
  }
  return {n: A.length, max: m, nanMismatch};
}
let fail = false;
function report(name, r, tol) {
  const ok = r.max <= tol && !r.nanMismatch;
  if (!ok) fail = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${r.n} values, max diff ${r.max.toExponential(2)}${r.nanMismatch ? `, ${r.nanMismatch} NaN mismatches` : ''} (tol ${tol})${r.note ? ' ' + r.note : ''}`);
}
console.log(`${path.basename(raw)}${hwpArg !== undefined ? ' HWP ' + hwpArg : ''}: ${ds.gate.values.length} of ${ds.gate.all.length} frames; X from ${ds.conv.pcx_src}`);
report('gate values', maxDiff(ds.gate.values, ref.g), 0);
report('phi', maxDiff(ds.phi, ref.phi), 0);
report('PC Y cube (nA)', maxDiff(ds.pc, ref.pc), 0);
if (ref.pcx) report('PC X cube (nA)', maxDiff(ds.pcx, ref.pcx), 1e-12);
report('R cube (uV)', maxDiff(ds.r, ref.r), 0);
report('fringe RMS per frame', maxDiff(ds.shift.fringe, ref.shift.fringe, true), 1e-9);
console.log(`     shift frame index: JS ${ds.shift.k0}, Python ${ref.shift.k0}`); if (ds.shift.k0 !== ref.shift.k0) fail = true;
report('shift per angle, least squares (points)', maxDiff(ds.shift.raw, ref.shift.raw), 1e-9);
report('shift applied (points)', maxDiff(ds.shift.applied, ref.shift.applied), 1e-9);
const al = LV.align.shiftCube(ds.pc, ds.shift.applied);
report('aligned PC Y cube (nA)', maxDiff(al, ref.aligned_pc), 1e-9);
if (ref.campaign_shift) {
  report(`applied shift vs campaign file ${path.basename(ref.campaign_shift.file)}`, maxDiff(ds.shift.applied, ref.campaign_shift.applied), 1e-6);
}
if (ref.campaign_aligned_pc) report(`aligned PC Y vs campaign ${path.basename(ref.campaign_aligned_pc.file)}`, maxDiff(al, ref.campaign_aligned_pc.pc, true), 1e-6);

// fits
const byTB = {}; LV.fit.TERMS.forEach(t => byTB[t.toolbox] = t);
let fmax = {coef: 0, err: 0, r2: 0, rms: 0}, nf = 0;
for (const f of ref.fits) {
  const cube = f.view === 'raw' ? ds.pc : al;
  const a = Math.max(0, f.pix - f.hw), b = Math.min(cube[0][0].length - 1, f.pix + f.hw);
  const y = cube[f.k].map(row => { let s = 0, m = 0; for (let j = a; j <= b; j++) if (Number.isFinite(row[j])) { s += row[j]; m++; } return m ? s / m : NaN; });
  const terms = f.names.map(n => byTB[n]);
  const use = ds.phi.map(p => p < 360 - 1e-9);
  const r = LV.fit.fitTerms(ds.phi, y, terms, use);
  f.names.forEach((n, i) => {
    const nm = byTB[n].name;
    fmax.coef = Math.max(fmax.coef, Math.abs(r.coef[nm] - f.coef[i]) / Math.max(Math.abs(f.err[i]), 1e-12));
    fmax.err = Math.max(fmax.err, Math.abs(r.err[nm] - f.err[i]) / f.err[i]);
  });
  fmax.r2 = Math.max(fmax.r2, Math.abs(r.r2 - f.r2)); fmax.rms = Math.max(fmax.rms, Math.abs(r.rms - f.rms) / f.rms); nf++;
}
const okF = fmax.coef < 1e-8 && fmax.err < 1e-8 && fmax.r2 < 1e-10 && fmax.rms < 1e-10;
if (!okF) fail = true;
console.log(`${okF ? 'ok  ' : 'FAIL'} ${nf} fits (raw + aligned, 5 cursor cases, toolbox orders (0,2,4) (0,1,2,4) (0,2) + numpy D+C1+L1+L2): ` +
  `max |Δcoef|/s.e. ${fmax.coef.toExponential(2)}, max rel Δs.e. ${fmax.err.toExponential(2)}, max |ΔR²| ${fmax.r2.toExponential(2)}, max rel Δrms ${fmax.rms.toExponential(2)}`);
process.exit(fail ? 1 : 0);
