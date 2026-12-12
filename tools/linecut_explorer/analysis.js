/* linecut_explorer: turn one ZMeter linecut x angle x gate scan into a dataset (browser "Add dataset" and node tests).
 *
 * Python reference: tools/linecut_explorer/pipeline.py (load + shift_curve), itself a copy of the TXT12 CO2 campaign
 * pipelines\linecut_qwp.py (runs 17/18/22/23/32/36). The page uses this file for uploads; datasets written by build.py
 * come from the Python reference. tests/js_check.js compares the two on real scans (validate.md).
 *
 * ADAPT HERE (adapt.md): SPEC names the expected scan layout, getters, units and symbols.
 * A file that does not match SPEC is refused with a message that lists what was expected and what the file has.
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};

  const SPEC = {
    line: ['compensated_target_nidaq_AO0', 'compensated_target_nidaq_AO1'],   // level 0 setters: galvo line (V)
    angle: 'k10cr1_1_angle',                                                    // level 1 setter: QWP angle (deg)
    hwp: 'k10cr1_0_angle',                                                      // optional level 2 setter (4-level scans)
    pc: 'sr860_0_Y', pcx: 'sr860_0_X', pcTheta: 'sr860_0_Theta',                // photocurrent lock-in (V)
    r: 'sr860_1_R', rScale: 1e6, rUnit: 'µV',                                   // reflection lock-in, V -> µV
    temp: 'four9_temperature',
    pcUnit: 'nA',
    symbols: {artificial_channel_n: 'n', artificial_channel_E: 'E',
              keithley24xx_tg_ramp_source_voltage: 'Vtg', keithley24xx_bg_ramp_source_voltage: 'Vbg'},
  };

  const isNum = Number.isFinite;
  const map3 = (c, f) => c.map(a => a.map(b => b.map(f)));

  function refuse(scan, why) {
    return new Error(`${scan.fileName || scan.name}: ${why}\n\nThis template expects: level 0 setters ${SPEC.line.join(' + ')} ` +
      `with getters ${SPEC.pc} and ${SPEC.r}; level 1 setter ${SPEC.angle}; last level one gate setter ` +
      `(optional level 2 = ${SPEC.hwp}).\nThe file has:\n${LV.zmeter.describe(scan)}`);
  }

  // scan (LV.zmeter.parse result) -> [dataset, ...] (one per HWP value for 4-level scans)
  function extract(scan, opt) {
    const o = Object.assign({pc_nA_per_V: null, um_per_mV: 0.53230, file: {}}, opt || {});
    if (!(o.pc_nA_per_V > 0)) throw new Error('PC conversion (nA per V) must be given: it is not recorded in ZMeter files.');
    const L = scan.levels, nL = L.length;
    if (nL !== 3 && nL !== 4) throw refuse(scan, `${nL} levels (3 or 4 expected).`);
    SPEC.line.forEach(ch => { if (!(ch in L[0].setters)) throw refuse(scan, `level 0 has no setter ${ch}.`); });
    if (!(SPEC.angle in L[1].setters)) throw refuse(scan, `level 1 has no setter ${SPEC.angle}.`);
    const gs = Object.keys(L[nL - 1].setters);
    if (gs.length !== 1) throw refuse(scan, `the last level has ${gs.length} setters (one gate setter expected).`);
    if (nL === 4 && !(SPEC.hwp in L[2].setters)) throw refuse(scan, `level 2 has no setter ${SPEC.hwp}.`);
    [SPEC.pc, SPEC.r].forEach(g => { if (!(g in L[0].getters)) throw refuse(scan, `level 0 does not record ${g}.`); });

    const gate = gs[0], sym = SPEC.symbols[gate] || gate;
    const phi = Array.from(L[1].setters[SPEC.angle]);
    const ao0 = Array.from(L[0].setters[SPEC.line[0]]), ao1 = Array.from(L[0].setters[SPEC.line[1]]);
    const gAll = Array.from(L[nL - 1].setters[gate]);
    const hwpAll = nL === 4 ? Array.from(L[2].setters[SPEC.hwp]) : [null];
    const pcY = LV.zmeter.getter(scan, SPEC.pc, 0), rr = LV.zmeter.getter(scan, SPEC.r, 0);
    const want = nL === 4 ? [gAll.length, hwpAll.length, phi.length, ao0.length] : [gAll.length, phi.length, ao0.length];
    const shp = LV.zmeter.shape(pcY);
    if (shp.join() !== want.join()) throw refuse(scan, `${SPEC.pc} has shape ${shp.join('×')}, expected ${want.join('×')}.`);
    const hasX = LV.zmeter.hasGetter(scan, SPEC.pcx), hasTh = LV.zmeter.hasGetter(scan, SPEC.pcTheta);
    const xRaw = hasX ? LV.zmeter.getter(scan, SPEC.pcx, 0) : (hasTh ? LV.zmeter.getter(scan, SPEC.pcTheta, 0) : null);
    let tmin = NaN, tmax = NaN;
    if (LV.zmeter.hasGetter(scan, SPEC.temp)) {
      const t = [LV.zmeter.getter(scan, SPEC.temp)].flat(Infinity).filter(isNum);
      if (t.length) { tmin = Math.min(...t); tmax = Math.max(...t); }
    }
    const fixed = L[nL - 1].manualSetBefore;
    const logEnd = [...scan.log].reverse().find(l => String(l).includes('Scan finished')) || '';
    const step = Math.hypot(ao0[ao0.length - 1] - ao0[0], ao1[ao1.length - 1] - ao1[0]) * o.um_per_mV * 1000 / (ao0.length - 1);
    const id0 = (scan.fileName || scan.name).slice(0, 4);

    return hwpAll.map((hv, ih) => {
      const take = c => nL === 4 ? c.map(fr => fr[ih]) : c;      // (gate, HWP, QWP, point) -> (gate, QWP, point)
      const pc = map3(take(pcY), v => v * o.pc_nA_per_V);
      const r = map3(take(rr), v => v * SPEC.rScale);
      let pcx = null, pcxSrc = null;
      if (hasX) { pcx = map3(take(xRaw), v => v * o.pc_nA_per_V); pcxSrc = SPEC.pcx; }
      else if (hasTh) {
        const th = take(xRaw);
        pcx = pc.map((fr, k) => fr.map((row, i) => row.map((v, p) => { const x = v / Math.tan(th[k][i][p] * Math.PI / 180); return isNum(x) ? x : NaN; })));
        pcxSrc = `${SPEC.pc} / tan(${SPEC.pcTheta})`;
      }
      const all = c => c.every(row => row.every(isNum)), any = c => c.some(row => row.some(isNum));
      const done = pc.map((fr, k) => all(fr) && all(r[k]));
      const partial = pc.map((fr, k) => any(fr) && !done[k]);
      const keep = c => c ? c.filter((_, k) => done[k]) : null;
      const id = hv === null ? id0 : `${id0}_HWP${+hv.toPrecision(6)}`;
      return {
        id, label: scan.name || id, origin: 'upload',
        source: {file: o.file.name || scan.fileName, bytes: o.file.bytes || null, sha256: o.file.sha256 || null, scan_name: scan.name,
                 log_end: logEnd, hwp: hv, hwp_all: nL === 4 ? hwpAll : null},
        gate: {channel: gate, sym, values: gAll.filter((_, k) => done[k]), all: gAll,
               missing: gAll.filter((_, k) => !done[k] && !partial[k]), partial: gAll.filter((_, k) => partial[k])},
        fixed, phi, ao0, ao1, um_per_mV: o.um_per_mV, step_um: step,
        pos_um: ao0.map((_, i) => (i - (ao0.length - 1) / 2) * step),
        conv: {pc_nA_per_V: o.pc_nA_per_V, pc_getter: SPEC.pc, pcx_src: pcxSrc, r_getter: SPEC.r, r_scale: SPEC.rScale},
        temp: isNum(tmin) ? [tmin, tmax] : null,
        pc: keep(pc), pcx: keep(pcx), r: keep(r), shift: null, contacts: [], caveat: '',
      };
    });
  }

  // alignment shift for a dataset (core/align.js); k0 = frame index or null (weakest fringes)
  function alignDataset(ds, k0) {
    const sc = LV.align.shiftCurve(ds.r, ds.phi, k0 === undefined ? null : k0);
    ds.shift = {k0: sc.k0, frame_value: ds.gate.values[sc.k0], raw: sc.raw, applied: sc.applied, fringe: sc.fringe,
                fit: sc.fit, params: sc.params, by: 'page (core/align.js)', auto: k0 === null || k0 === undefined};
    return ds;
  }

  LV.linecut = {SPEC, extract, alignDataset};
  if (typeof module !== 'undefined' && module.exports) module.exports = LV.linecut;
})(typeof globalThis !== 'undefined' ? globalThis : window);
