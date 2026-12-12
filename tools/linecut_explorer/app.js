/* linecut_explorer page logic. Data: lv-data block (build.py) + datasets added in the page (analysis.js).
 * Rules this file follows: rules/*.md of lab-viz-templates (data read-only, live Method panel, settings travel with the file).
 */
(function () {
  'use strict';
  LV.state.captureSource();                       // before anything is drawn (needed by "Save page with current settings")
  const DATA = LV.state.readJSONBlock('lv-data');
  const $ = id => document.getElementById(id);
  const esc = LV.method.esc;
  const isNum = Number.isFinite;
  const fmt = (x, d = 4) => isNum(x) ? Number(x).toPrecision(d) : '—';
  const sig6 = v => isNum(v) ? Number(v.toPrecision(6)) : null;
  const round3 = c => c ? c.map(a => a.map(b => b.map(sig6))) : null;
  const toNaN3 = c => c ? c.map(a => a.map(b => b.map(v => v === null ? NaN : v))) : null;
  DATA.datasets.forEach(d => { d.pc = toNaN3(d.pc); d.pcx = toNaN3(d.pcx); d.r = toNaN3(d.r); });
  const TERMS = LV.fit.TERMS;
  const OPT = TERMS.filter(t => t.name !== 'D');

  // ---------------- settings ----------------
  const first = DATA.datasets[0];
  const DEFAULTS = LV.state.merge({
    ds: first.id, k: Math.floor((first.gate.values.length - 1) / 2), pix: Math.floor((first.ao0.length - 1) / 2), hw: 2,
    mode: 'explore',   // reserved: phase 2 adds 'compare' (run 37) and 'sweep' (runs 39/53); only 'explore' exists now
    ch: 'Y', view: 'aligned', frames: {},
    terms: {P1: false, P2: false, C1: true, C2: false, L1: true, L2: true}, ex360: true, comp: false,
    remove: {D: true, P1: true, P2: true, C1: true, C2: true, L1: true, L2: true},
    trend: {P1: true, P2: true, C1: true, C2: true, L1: true, L2: true, L4: false}, lines: false,
    clim: {}, conv: null,
  }, DATA.defaults || {});
  const st = LV.state.start({pageId: DATA.page.id, buildId: DATA.page.build_id, defaults: DEFAULTS});
  let S = st.settings;
  const LOG = [];
  function log(msg, cls) { LOG.push({t: new Date().toLocaleTimeString(), msg, cls}); $('log').innerHTML = LOG.slice(-60).map(l => `<div class="${l.cls || ''}">${l.t} ${esc(l.msg)}</div>`).join(''); $('log').scrollTop = 1e9; }

  // ---------------- data access ----------------
  const DS = () => DATA.datasets.find(d => d.id === S.ds) || DATA.datasets[0];
  const SYM = () => DS().gate.sym, VALS = () => DS().gate.values;
  const CH = () => (S.ch === 'X' && DS().pcx) ? 'X' : 'Y';
  const ALIGNED = () => S.view === 'aligned' && !!DS().shift;
  const CACHE = new Map();
  function cube(which) {                         // which: 'pc' | 'pcx' | 'r'; aligned = raw shifted by the dataset's curve
    const d = DS(), raw = d[which];
    if (!raw || !ALIGNED()) return raw;
    const key = `${d.id}|${which}|${d.shift.k0}|${d.shift.by}`;
    if (!CACHE.has(key)) CACHE.set(key, LV.align.shiftCube(raw, d.shift.applied));
    return CACHE.get(key);
  }
  const PCC = () => cube(CH() === 'X' ? 'pcx' : 'pc');
  const nPix = () => DS().ao0.length;
  function win() { const a = Math.max(0, S.pix - S.hw), b = Math.min(nPix() - 1, S.pix + S.hw); return [a, b]; }
  const winTxt = () => { const [a, b] = win(), P = DS().pos_um; return `points ${a}–${b} (${P[a].toFixed(2)} to ${P[b].toFixed(2)} µm)`; };
  function windowMean(c) {
    const [a, b] = win();
    return c.map(fr => fr.map(row => { let s = 0, m = 0; for (let j = a; j <= b; j++) if (isNum(row[j])) { s += row[j]; m++; } return m ? s / m : NaN; }));
  }
  const useMask = () => DS().phi.map(p => !(S.ex360 && Math.abs(p - 360) < 1e-9));
  const activeTerms = () => TERMS.filter(t => t.name === 'D' || S.terms[t.name]);
  const fitCurve = y => LV.fit.fitTerms(DS().phi, y, activeTerms(), useMask());
  function pct(arr, p) { const a = arr.filter(isNum).sort((x, y) => x - y); if (!a.length) return NaN; return a[Math.min(a.length - 1, Math.floor(p / 100 * (a.length - 1)))]; }
  const AUTO = new Map();
  function autoLim(d) {
    if (!AUTO.has(d.id)) {
      const flat = c => c ? c.flat(2) : [];
      AUTO.set(d.id, {Y: pct(flat(d.pc).map(Math.abs), 99), X: pct(flat(d.pcx).map(Math.abs), 99), rlo: pct(flat(d.r), 1), rhi: pct(flat(d.r), 99)});
    }
    return AUTO.get(d.id);
  }
  const clim = () => { const d = DS(), A = autoLim(d), c = S.clim[d.id] || {};
    return {pc: isNum(c[`pc${CH()}`]) ? c[`pc${CH()}`] : A[CH()], rlo: isNum(c.rlo) ? c.rlo : A.rlo, rhi: isNum(c.rhi) ? c.rhi : A.rhi,
            auto: {pc: !isNum(c[`pc${CH()}`]), r: !isNum(c.rlo) && !isNum(c.rhi)}}; };
  function viridis(t) {
    const C = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
    t = Math.max(0, Math.min(1, isNum(t) ? t : 0)) * (C.length - 1); const i = Math.min(C.length - 2, Math.floor(t)), f = t - i;
    return `rgb(${C[i].map((c, j) => Math.round(c + (C[i + 1][j] - c) * f)).join(',')})`;
  }
  const PAL = {D: '#7f7f7f', P1: '#8c564b', P2: '#e377c2', C1: '#d62728', C2: '#ff7f0e', L1: '#1f77b4', L2: '#2ca02c', L4: '#9467bd'};
  const SYMB = {D: 'circle', P1: 'triangle-up', P2: 'triangle-down', C1: 'square', C2: 'diamond', L1: 'circle', L2: 'x', L4: 'star'};

  // ---------------- shift profile frame (settings.frames[id] = index or null) ----------------
  function ensureShift(d) {
    const want = (S.frames || {})[d.id];
    if (!d.r || !d.r.length) return;
    const isAuto = want === null || want === undefined;
    if (d.shift && ((isAuto && d.shift.auto) || (!isAuto && !d.shift.auto && d.shift.k0 === want))) return;
    LV.linecut.alignDataset(d, isAuto ? null : Math.min(want, d.r.length - 1));
    log(`${d.id}: shift profile recomputed in the page from ${d.gate.sym} = ${fmt(d.shift.frame_value, 4)} (${isAuto ? 'weakest fringes' : 'chosen frame'})`);
  }

  // ---------------- plotting helpers ----------------
  const LAY = (title, xt, yt, extra) => Object.assign({title: {text: title, font: {size: 13}}, margin: {l: 62, r: 18, t: 38, b: 44},
    xaxis: {title: {text: xt}, zeroline: false}, yaxis: {title: {text: yt}, zeroline: false}, paper_bgcolor: '#fff', plot_bgcolor: '#fff',
    showlegend: false, font: {family: 'system-ui, Segoe UI, Arial, sans-serif', size: 12}}, extra || {});
  const stem = what => LV.io.safeName(`${DS().id}_${CH() === 'X' ? 'PCX' : 'PCY'}_${ALIGNED() ? 'aligned' : 'raw'}_${SYM()}${fmt(VALS()[S.k], 4)}_px${win().join('-')}_${what}`);
  const react = (id, tr, lay, what) => Plotly.react(id, tr, lay, LV.io.plotConfig(stem(what)));
  const PHIAX = {title: {text: 'angle φ (deg)'}, tickvals: [0, 45, 90, 135, 180, 225, 270, 315, 360]};
  function cursorShapes(color) {
    const [a, b] = win(), P = DS().pos_um, st = DS().step_um;
    return [{type: 'line', x0: P[S.pix], x1: P[S.pix], y0: 0, y1: 1, yref: 'paper', line: {color, width: 1.5}},
            {type: 'line', x0: P[a] - st / 2, x1: P[a] - st / 2, y0: 0, y1: 1, yref: 'paper', line: {color, width: 1, dash: 'dash'}},
            {type: 'line', x0: P[b] + st / 2, x1: P[b] + st / 2, y0: 0, y1: 1, yref: 'paper', line: {color, width: 1, dash: 'dash'}}];
  }
  const gateTxt = () => `${SYM()} = ${fmt(VALS()[S.k], 4)}`;

  // ---------------- section 1: geometry ----------------
  function geoPts() {
    const d = DS(), G = DATA.geometry, k = d.um_per_mV * 1000;
    const tr = (a0, a1) => G ? [(a0 - G.centre_V[0]) * k, (a1 - G.centre_V[1]) * k] : [a0, a1];
    const n = nPix(), at = j => tr(d.ao0[0] + (d.ao0[n - 1] - d.ao0[0]) * j / (n - 1), d.ao1[0] + (d.ao1[n - 1] - d.ao1[0]) * j / (n - 1));
    return {tr, at, unit: G ? 'µm' : 'V'};
  }
  function drawGeo() {
    const d = DS(), G = DATA.geometry, {tr, at, unit} = geoPts(), [a, b] = win(), n = nPix();
    const s = at(0), e = at(n - 1), wa = at(a - 0.5), wb = at(b + 0.5), cp = at(S.pix);
    const T = [
      {type: 'scatter', mode: 'lines', x: [s[0], e[0]], y: [s[1], e[1]], line: {color: '#39ff14', width: 2}, hoverinfo: 'skip', name: 'line'},
      {type: 'scatter', mode: 'markers', x: [s[0], e[0]], y: [s[1], e[1]], marker: {color: ['#39ff14', '#0a0'], size: 9, symbol: ['circle', 'square'], line: {color: '#000', width: 1}},
       text: ['start (point 0)', `end (point ${n - 1})`], hovertemplate: `%{text}<br>%{x:.3f}, %{y:.3f} ${unit}<extra></extra>`, name: 'start / end'},
      {type: 'scatter', mode: 'lines', x: [wa[0], wb[0]], y: [wa[1], wb[1]], line: {color: '#ff3b30', width: 7}, opacity: 0.8, hoverinfo: 'skip', name: 'window'},
      {type: 'scatter', mode: 'markers', x: [cp[0]], y: [cp[1]], marker: {color: '#fff', size: 10, line: {color: '#ff3b30', width: 2}},
       hovertemplate: `cursor point ${S.pix}<br>%{x:.3f}, %{y:.3f} ${unit}<extra></extra>`, name: 'cursor'}];
    let lay;
    if (G) {
      const pair = d.contacts || [];
      const cs = G.contacts.map(c => ({label: c.label, p: tr(c.ao[0], c.ao[1])}));
      T.push({type: 'scatter', mode: 'markers+text', x: cs.map(c => c.p[0]), y: cs.map(c => c.p[1]), text: cs.map(c => c.label), textposition: 'top right',
              textfont: {color: '#fff', size: 10}, hovertemplate: 'contact %{text}<br>%{x:.2f}, %{y:.2f} µm<extra></extra>', name: 'contacts',
              marker: {size: cs.map(c => pair.includes(c.label) ? 11 : 7), color: cs.map(c => pair.includes(c.label) ? '#ffd400' : '#ff50c8'), line: {color: '#000', width: 1}}});
      const R = G.half_um, shapes = [];
      if (G.ring) { const c = tr(G.ring.ao[0], G.ring.ao[1]); shapes.push({type: 'circle', x0: c[0] - G.ring.r_um, x1: c[0] + G.ring.r_um, y0: c[1] - G.ring.r_um, y1: c[1] + G.ring.r_um, line: {color: 'rgba(255,80,200,0.6)', width: 1, dash: 'dot'}}); }
      lay = LAY(`${d.id}: line ${pair.length ? 'between contacts ' + pair.join(' and ') + ' (yellow)' : ''}`, 'x (µm)', 'y (µm)', {
        images: [{source: G.image.src, xref: 'x', yref: 'y', x: G.image.x0, y: G.image.y1, sizex: G.image.x1 - G.image.x0, sizey: G.image.y1 - G.image.y0, sizing: 'stretch', layer: 'below'}],
        xaxis: {title: {text: 'x (µm)'}, range: [-R, R], constrain: 'domain', showgrid: false, zeroline: false},
        yaxis: {title: {text: 'y (µm)'}, range: [-R, R], scaleanchor: 'x', scaleratio: 1, showgrid: false, zeroline: false}, shapes, plot_bgcolor: '#000'});
      const out = [s, e].some(p => Math.abs(p[0]) > R || Math.abs(p[1]) > R);
      $('geoNote').innerHTML = esc(G.note) + (d.origin === 'upload' ? ' Uploaded dataset: drawn with the photo placement of the build (not re-registered for this scan).' : '') + (out ? ' <span class="warn">Part of the line is outside the photo view.</span>' : '');
    } else {
      lay = LAY(`${d.id}: line in galvo coordinates`, 'AO0 (V)', 'AO1 (V)', {yaxis: {title: {text: 'AO1 (V)'}, scaleanchor: 'x', scaleratio: 1}});
      $('geoNote').textContent = 'No device photo in this page (the build config has no "geometry"). Line drawn in galvo voltages.';
    }
    react('pGeo', T, lay, 'device');
    const k = d.um_per_mV * 1000, row = (nm, j) => { const a0 = d.ao0[0] + (d.ao0[n - 1] - d.ao0[0]) * j / (n - 1), a1 = d.ao1[0] + (d.ao1[n - 1] - d.ao1[0]) * j / (n - 1);
      return `<tr><td>${nm}</td><td>${a0.toFixed(5)}</td><td>${a1.toFixed(5)}</td><td>${d.pos_um[Math.round(j)] !== undefined && Number.isInteger(j) ? d.pos_um[j].toFixed(2) : ((j - (n - 1) / 2) * d.step_um).toFixed(2)}</td></tr>`; };
    $('tGeo').innerHTML = '<tr><th></th><th>AO0 (V)</th><th>AO1 (V)</th><th>position (µm)</th></tr>' + row('start', 0) + row('end', n - 1) + row('cursor', S.pix) +
      row('window start', a - 0.5) + row('window end', b + 0.5) +
      `<tr><td>line</td><td colspan="3">${n} points, ${d.step_um.toFixed(4)} µm per point, ${(d.step_um * (n - 1)).toFixed(2)} µm long (${d.um_per_mV} µm/mV)</td></tr>`;
  }

  // ---------------- section 2/3: maps ----------------
  function drawMaps() {
    const d = DS(), L = clim(), P = d.pos_um, pc = PCC()[S.k], r = cube('r')[S.k];
    react('pMapPC', [{type: 'heatmap', x: P, y: d.phi, z: pc, colorscale: 'RdBu', zmin: -L.pc, zmax: L.pc, colorbar: {title: {text: 'nA'}},
      hovertemplate: `%{x:.2f} µm<br>φ %{y}°<br>PC ${CH()} %{z:.4g} nA<extra></extra>`}],
      LAY(`PC ${CH()} (${ALIGNED() ? 'aligned' : 'raw'}), ${gateTxt()}`, 'position along the line (µm)', 'angle φ (deg)', {shapes: cursorShapes('black')}), 'map_PC');
    react('pMapR', [{type: 'heatmap', x: P, y: d.phi, z: r, colorscale: 'Viridis', zmin: L.rlo, zmax: L.rhi, colorbar: {title: {text: 'µV'}},
      hovertemplate: `%{x:.2f} µm<br>φ %{y}°<br>R %{z:.4g} µV<extra></extra>`}],
      LAY(`R (${ALIGNED() ? 'aligned' : 'raw'}), ${gateTxt()}`, 'position along the line (µm)', 'angle φ (deg)', {shapes: cursorShapes('white')}), 'map_R');
  }
  function removedMap() {
    const d = DS(), pc = PCC()[S.k], terms = activeTerms(), rm = terms.filter(t => S.remove[t.name]).map(t => t.name);
    const z = d.phi.map(() => new Array(nPix()).fill(NaN)), r2 = [], bad = [];
    for (let p = 0; p < nPix(); p++) {
      const y = d.phi.map((_, i) => pc[i][p]), f = fitCurve(y);
      if (f.error) { bad.push(p); r2.push(NaN); continue; }
      r2.push(f.r2);
      d.phi.forEach((ph, i) => { z[i][p] = isNum(y[i]) ? y[i] - rm.reduce((s, n) => s + f.component(n, ph), 0) : NaN; });
    }
    return {z, r2, bad, rm};
  }
  function drawRemoved() {
    const d = DS(), R = removedMap(), L = clim();
    react('pMapRm', [{type: 'heatmap', x: d.pos_um, y: d.phi, z: R.z, colorscale: 'RdBu', zmin: -L.pc, zmax: L.pc, colorbar: {title: {text: 'nA'}},
      hovertemplate: `%{x:.2f} µm<br>φ %{y}°<br>%{z:.4g} nA<extra></extra>`}],
      LAY(`PC ${CH()} minus ${R.rm.join(', ') || 'nothing'}, ${gateTxt()}`, 'position along the line (µm)', 'angle φ (deg)', {shapes: cursorShapes('black')}), 'map_removed');
    react('pR2pos', [{type: 'scatter', mode: 'lines+markers', x: d.pos_um, y: R.r2, marker: {size: 4, color: '#1f77b4'}, line: {color: '#1f77b4'},
      hovertemplate: '%{x:.2f} µm<br>R² %{y:.4f}<extra></extra>'}],
      LAY(`Fit quality per point (single point, not window), ${gateTxt()}`, 'position along the line (µm)', 'R²', {shapes: cursorShapes('black'), yaxis: {title: {text: 'R²'}, range: [-0.1, 1.05]}}), 'R2_vs_position');
    $('rmNote').innerHTML = `Each point along the line is fitted on its own (no window) with the model of section 5; the map shows the data minus the components ticked on the left (${esc(R.rm.join(', ') || 'none')}). ` +
      `Removing every fitted term leaves the residual. Points without a value stay empty.` + (R.bad.length ? ` <span class="warn">No fit at points ${R.bad.join(', ')} (too few values).</span>` : '');
    return R;
  }

  // ---------------- section 4: cuts ----------------
  function drawCuts(cPC, cR) {
    const d = DS(), V = VALS(), lo = Math.min(...V), hi = Math.max(...V);
    const mk = (c, unit, name) => {
      const tr = V.map((v, i) => ({type: 'scatter', mode: 'lines', x: d.phi, y: c[i], line: {color: viridis((v - lo) / (hi - lo || 1)), width: 1},
        hovertemplate: `${SYM()} ${fmt(v, 4)}<br>φ %{x}°<br>%{y:.4g} ${unit}<extra></extra>`}));
      tr.push({type: 'scatter', mode: 'lines+markers', x: d.phi, y: c[S.k], line: {color: 'black', width: 2.5}, marker: {size: 4},
        hovertemplate: `selected ${SYM()} ${fmt(V[S.k], 4)}<br>φ %{x}°<br>%{y:.4g} ${unit}<extra></extra>`});
      return tr;
    };
    react('pCutPC', mk(cPC, 'nA'), LAY(`PC ${CH()}, mean of ${winTxt()}`, '', `PC ${CH()} (nA)`, {xaxis: PHIAX}), 'cuts_PC');
    react('pCutR', mk(cR, 'µV'), LAY(`R, mean of ${winTxt()}`, '', 'R (µV)', {xaxis: PHIAX}), 'cuts_R');
    const hl = [{type: 'line', x0: 0, x1: 1, xref: 'paper', y0: V[S.k], y1: V[S.k], line: {color: 'black', width: 1.5}}];
    const vmax = Math.max(...cPC.flat().filter(isNum).map(Math.abs));
    react('pImgPC', [{type: 'heatmap', x: d.phi, y: V, z: cPC, colorscale: 'RdBu', zmin: -vmax, zmax: vmax, colorbar: {title: {text: 'nA'}},
      hovertemplate: `φ %{x}°<br>${SYM()} %{y:.4f}<br>%{z:.4g} nA<extra></extra>`}], LAY(`PC ${CH()}, window mean`, 'angle φ (deg)', `${SYM()} (${d.gate.channel})`, {shapes: hl}), 'cuts_PC_image');
    react('pImgR', [{type: 'heatmap', x: d.phi, y: V, z: cR, colorscale: 'Viridis', colorbar: {title: {text: 'µV'}},
      hovertemplate: `φ %{x}°<br>${SYM()} %{y:.4f}<br>%{z:.4g} µV<extra></extra>`}], LAY('R, window mean', 'angle φ (deg)', `${SYM()} (${d.gate.channel})`, {shapes: hl}), 'cuts_R_image');
  }

  // ---------------- section 5: fit ----------------
  function drawFit(y) {
    const d = DS(), f = fitCurve(y), use = useMask();
    const usedX = [], usedY = [], offX = [], offY = [];
    d.phi.forEach((p, i) => { if (use[i] && isNum(y[i])) { usedX.push(p); usedY.push(y[i]); } else if (isNum(y[i])) { offX.push(p); offY.push(y[i]); } });
    const T = [{type: 'scatter', mode: 'markers', x: usedX, y: usedY, marker: {color: '#222', size: 6}, name: 'data (fitted)', hovertemplate: 'φ %{x}°<br>%{y:.4g} nA<extra>data</extra>'}];
    if (offX.length) T.push({type: 'scatter', mode: 'markers', x: offX, y: offY, marker: {color: '#999', size: 7, symbol: 'circle-open'}, name: 'left out', hovertemplate: 'φ %{x}° (left out)<br>%{y:.4g} nA<extra></extra>'});
    const xs = Array.from({length: 361}, (_, i) => i);
    if (!f.error) {
      T.push({type: 'scatter', mode: 'lines', x: xs, y: xs.map(f.model), line: {color: '#d62728', width: 2}, name: 'fit', hovertemplate: 'φ %{x}°<br>fit %{y:.4g} nA<extra></extra>'});
      if (S.comp) f.names.forEach(n => T.push({type: 'scatter', mode: 'lines', x: xs, y: xs.map(x => f.component(n, x)), line: {color: PAL[n], width: 1, dash: 'dot'}, name: n,
        hovertemplate: `${n}: %{y:.4g} nA<extra></extra>`}));
    }
    react('pFit', T, LAY(`PC ${CH()} at ${winTxt()}, ${gateTxt()}`, '', `PC ${CH()} (nA)`, {xaxis: PHIAX, showlegend: true, legend: {orientation: 'h', y: -0.12}}), 'fit');
    const res = f.error ? [] : f.residuals;
    react('pRes', [{type: 'scatter', mode: 'markers', x: res.map(r => r.x), y: res.map(r => r.r), marker: {color: '#1f77b4', size: 5}, hovertemplate: 'φ %{x}°<br>residual %{y:.4g} nA<extra></extra>'}],
      LAY('Residuals (data − fit)', 'angle φ (deg)', 'nA', {xaxis: PHIAX, shapes: [{type: 'line', x0: 0, x1: 1, xref: 'paper', y0: 0, y1: 0, line: {color: '#888', width: 1}}], margin: {l: 62, r: 18, t: 30, b: 40}}), 'residuals');
    if (f.error) { $('tFit').innerHTML = ''; $('fitStats').innerHTML = `<span class="bad">No fit: ${esc(f.error)}</span>`; $('fitDrop').textContent = ''; return f; }
    const tb = TERMS.filter(t => f.names.includes(t.name));
    $('tFit').innerHTML = '<tr><th>term</th><th>value (nA)</th><th>± s.e.</th><th>toolbox</th></tr>' +
      tb.map(t => `<tr><td>${esc(t.label)}</td><td>${f.coef[t.name].toPrecision(6)}</td><td>${f.err[t.name].toPrecision(3)}</td><td>${t.toolbox}</td></tr>`).join('') +
      (('L1' in f.coef || 'L2' in f.coef) ? `<tr><td>|L4| = √(L1²+L2²)</td><td>${Math.hypot(f.coef.L1 || 0, f.coef.L2 || 0).toPrecision(6)}</td><td>—</td><td>derived</td></tr>` : '');
    $('fitStats').textContent = `N = ${f.N} angles, k = ${f.k} terms, dof = ${f.dof}\nR² = ${f.r2.toFixed(5)}   rms = √(SSR/dof) = ${f.rms.toPrecision(4)} nA\ns.e. = √diag((XᵀX)⁻¹ · SSR/dof)`;
    $('fitDrop').textContent = f.dropped.length ? `Left out: ${f.dropped.map(x => `φ ${d.phi[x.i]}° (${x.why})`).join('; ')}.` : 'No angle left out.';
    return f;
  }

  // ---------------- section 6: trend ----------------
  function trend(cPC) { return cPC.map(y => fitCurve(y)); }
  function drawTrend(T) {
    const V = VALS(), mode = S.lines ? 'lines+markers' : 'markers';
    const vline = [{type: 'line', x0: V[S.k], x1: V[S.k], y0: 0, y1: 1, yref: 'paper', line: {color: '#888', width: 1, dash: 'dot'}}];
    const ser = n => ({x: V.filter((_, i) => !T[i].error && n in T[i].coef), y: T.filter(f => !f.error && n in f.coef).map(f => f.coef[n]), e: T.filter(f => !f.error && n in f.coef).map(f => f.err[n])});
    const D = ser('D');
    react('pTrendD', [{type: 'scatter', mode, x: D.x, y: D.y, error_y: {type: 'data', array: D.e, visible: true, color: PAL.D}, marker: {color: PAL.D, size: 6}, line: {color: PAL.D},
      hovertemplate: `${SYM()} %{x:.4f}<br>D %{y:.4g} nA<extra></extra>`}], LAY(`D vs ${SYM()} (PC ${CH()}, ${winTxt()})`, `${SYM()} (${DS().gate.channel})`, 'D (nA)', {shapes: vline}), 'trend_D');
    const tr = [];
    OPT.forEach(t => { if (!S.terms[t.name] || !S.trend[t.name]) return; const s = ser(t.name);
      tr.push({type: 'scatter', mode, name: t.name, x: s.x, y: s.y, error_y: {type: 'data', array: s.e, visible: true, color: PAL[t.name]},
               marker: {color: PAL[t.name], symbol: SYMB[t.name], size: 7}, line: {color: PAL[t.name]}, hovertemplate: `${t.name}: %{y:.4g} nA<br>${SYM()} %{x:.4f}<extra></extra>`}); });
    if (S.trend.L4 && (S.terms.L1 || S.terms.L2)) {
      const ok = T.map((f, i) => [f, V[i]]).filter(([f]) => !f.error);
      tr.push({type: 'scatter', mode, name: '|L4|', x: ok.map(q => q[1]), y: ok.map(([f]) => Math.hypot(f.coef.L1 || 0, f.coef.L2 || 0)), marker: {color: PAL.L4, symbol: SYMB.L4, size: 8},
               line: {color: PAL.L4}, hovertemplate: `|L4|: %{y:.4g} nA (no error bar: derived)<extra></extra>`});
    }
    react('pTrend', tr, LAY(`Harmonic terms vs ${SYM()}`, `${SYM()} (${DS().gate.channel})`, 'coefficient (nA)', {shapes: vline, showlegend: true, legend: {orientation: 'h', y: -0.18}}), 'trend_terms');
    const ok = T.map((f, i) => [f, V[i]]).filter(([f]) => !f.error);
    react('pTrendQ', [{type: 'scatter', mode, x: ok.map(q => q[1]), y: ok.map(([f]) => f.r2), marker: {color: '#1f77b4', size: 5}, name: 'R²', hovertemplate: 'R² %{y:.4f}<extra></extra>'},
                      {type: 'scatter', mode, x: ok.map(q => q[1]), y: ok.map(([f]) => f.rms), yaxis: 'y2', marker: {color: '#ff7f0e', size: 5, symbol: 'square'}, name: 'rms', hovertemplate: 'rms %{y:.4g} nA<extra></extra>'}],
      LAY('Fit quality vs gate', `${SYM()}`, 'R²', {shapes: vline, showlegend: true, legend: {orientation: 'h', y: -0.3}, yaxis2: {title: {text: 'rms (nA)'}, overlaying: 'y', side: 'right'}, margin: {l: 62, r: 62, t: 30, b: 40}}), 'trend_quality');
    const bad = T.map((f, i) => f.error ? fmt(V[i], 4) : null).filter(x => x !== null);
    $('trendNote').innerHTML = `${T.length - bad.length} of ${T.length} gate frames fitted.` + (bad.length ? ` <span class="warn">No fit at ${SYM()} = ${bad.join(', ')}.</span>` : '') +
      ' |L4| is derived from L1 and L2 and has no error bar here.';
  }

  // ---------------- section 7: alignment ----------------
  function drawShift() {
    const d = DS(), s = d.shift;
    if (!s) { $('shiftNote').textContent = 'No shift profile for this dataset.'; Plotly.purge('pShift'); Plotly.purge('pFringe'); return; }
    const um = v => v * d.step_um;
    react('pShift', [{type: 'scatter', mode: 'markers', x: d.phi, y: s.raw, marker: {color: '#1f77b4', size: 6}, name: 'per angle (least squares)', text: s.raw.map(v => um(v).toFixed(3)),
       hovertemplate: 'φ %{x}°<br>%{y:.3f} points (%{text} µm)<extra></extra>'},
      {type: 'scatter', mode: 'lines', x: d.phi, y: s.applied, line: {color: '#d62728', width: 2}, name: `applied (harmonics ${s.params.SHIFT_ORDERS.join(', ')})`, text: s.applied.map(v => um(v).toFixed(3)),
       hovertemplate: 'φ %{x}°<br>applied %{y:.3f} points (%{text} µm)<extra></extra>'}],
      LAY(`Shift vs angle from ${SYM()} = ${fmt(s.frame_value, 4)}`, '', 'shift (points)', {xaxis: PHIAX, showlegend: true, legend: {orientation: 'h', y: -0.15}}), 'shift');
    const V = d.gate.values;
    react('pFringe', [{type: 'scatter', mode: 'lines+markers', x: V, y: s.fringe, marker: {size: 5, color: '#7f7f7f'}, line: {color: '#7f7f7f'}, hovertemplate: `${SYM()} %{x:.4f}<br>fringe RMS %{y:.4g}<extra></extra>`},
      {type: 'scatter', mode: 'markers', x: [V[s.k0]], y: [s.fringe[s.k0]], marker: {size: 12, color: '#d62728', symbol: 'star'}, hovertemplate: 'frame used for the shift<extra></extra>'}],
      LAY('Fringe RMS per gate frame (star: frame used)', `${SYM()}`, 'fringe RMS of R/mean'), 'fringe');
    $('shiftNote').innerHTML = `Computed ${esc(s.by)}; frame ${SYM()} = ${fmt(s.frame_value, 4)} (${s.auto ? 'weakest fringes, automatic' : 'chosen on the left'}). Applied shift ${Math.min(...s.applied).toFixed(3)} to ${Math.max(...s.applied).toFixed(3)} points ` +
      `(${um(Math.min(...s.applied)).toFixed(2)} to ${um(Math.max(...s.applied)).toFixed(2)} µm); the same curve is applied to R, PC Y and PC X of every gate frame. ${ALIGNED() ? '' : '<b>Raw data shown: no shift applied.</b>'}`;
  }

  // ---------------- method + audit ----------------
  function methodSections(f, R) {
    const d = DS(), c = d.conv, s = d.shift, [a, b] = win(), T = activeTerms();
    const src = d.source || {};
    const sec = [
      {title: 'Page', lines: [`template linecut_explorer ${DATA.page.template_version}; build ${DATA.page.build_id}; built by ${DATA.page.build_script || '?'}`,
        `XZtoolbox_v2 at build: ${DATA.page.toolbox || '?'}`, `settings from: ${st.source}${st.savedAt ? ' (' + st.savedAt + ')' : ''}; changed in this session since then: yes if you used the controls`]},
      {title: 'Source', lines: [`${d.origin === 'upload' ? 'uploaded in this page' : 'read by build.py'}: ${src.file || '?'}${src.bytes ? `, ${(src.bytes / 1e6).toFixed(2)} MB` : ''}`,
        `sha256 ${src.sha256 || 'not recorded'}`, `scan name "${src.scan_name || ''}"; ${src.log_end || 'no "Scan finished" line in the log'}`,
        src.hwp !== null && src.hwp !== undefined ? `HWP ${src.hwp}° of [${(src.hwp_all || []).join(', ')}] (one HWP value per dataset)` : 'no HWP level']},
      {title: 'Numbers read', lines: [`PC Y = ${c.pc_getter} × ${c.pc_nA_per_V} nA/V (conversion given ${d.origin === 'upload' ? 'in the upload box' : 'in the build config'}; not recorded in the file)`,
        c.pcx_src ? `PC X = ${c.pcx_src}${c.pcx_src.includes('tan') ? ' (X not recorded; computed, unreliable where |tan θ| is small)' : ''} × ${c.pc_nA_per_V} nA/V` : 'PC X not available (neither X nor Theta recorded)',
        `R = ${c.r_getter} × ${c.r_scale} µV`, `gate axis ${d.gate.channel} (${d.gate.sym}); fixed before the sweep: ${Object.entries(d.fixed || {}).map(([k, v]) => k + ' = ' + v).join(', ') || 'none recorded'}`,
        `complete gate frames used: ${d.gate.values.length} of ${d.gate.all.length}; not measured: ${d.gate.missing.length ? d.gate.missing.join(', ') : 'none'}; partial (left out, not filled): ${d.gate.partial.length ? d.gate.partial.join(', ') : 'none'}`,
        `values stored in the page with 6 significant digits (relative change ≤ 5e-7); nothing interpolated or filled`]},
      {title: 'Position', lines: [`${nPix()} points, ${d.step_um.toFixed(5)} µm per point from the AO0/AO1 line length at ${d.um_per_mV} µm/mV (one scale for both axes); 0 µm = middle point`]},
      {title: 'Alignment', lines: ALIGNED() ? [`aligned(x) = raw(x + shift(φ)), linear interpolation, NaN outside the line; the same shift curve for every gate frame and for R, PC Y, PC X`,
        `shift computed ${s.by} from frame ${d.gate.sym} = ${fmt(s.frame_value, 5)} (${s.auto ? 'weakest fringes' : 'chosen'})`,
        `fringe RMS = std of R/mean minus Gaussian smoothing σ ${s.params.FRINGE_SIGMA} points, points ${s.params.FRINGE_PTS[0]}–${s.params.FRINGE_PTS[1] - 1}`,
        `profile: R/mean per angle, Gaussian σ ${s.params.SMOOTH_SIGMA} points; least-squares shift on ${s.params.GRID_MIN}…${s.params.GRID_MAX} step ${s.params.GRID_STEP} points, ${s.params.N_PASS} passes, ≥ ${s.params.MIN_OVERLAP} overlapping points, mean shift 0`,
        `shift vs φ smoothed with harmonics ${s.params.SHIFT_ORDERS.join(', ')}; applied ${Math.min(...s.applied).toFixed(3)} … ${Math.max(...s.applied).toFixed(3)} points`]
        : ['raw data: no alignment applied']},
      {title: 'Window and curve', lines: [`cursor point ${S.pix}, window ${winTxt()}; curve = mean over the window at each angle, points without a value skipped`,
        `gate frame ${gateTxt()} (index ${S.k})`]},
      {title: 'Fit', lines: [`J(φ) = ${T.map(t => t.label).join(' + ')}, φ in degrees from ${DS().phi[0]} to ${DS().phi[DS().phi.length - 1]}`,
        `linear least squares (Householder QR); s.e. = √diag((XᵀX)⁻¹ · SSR/dof); rms = √(SSR/dof); R² = 1 − SSR/SST (same definitions as XZtoolbox_v2.harmonics.fit)`,
        `toolbox names: ${T.map(t => t.name + ' = ' + t.toolbox).join(', ')}`,
        S.ex360 ? 'φ = 360° left out (repeat of 0°)' : 'all angles used, including 360°',
        f && !f.error ? `this fit: N ${f.N}, k ${f.k}, R² ${f.r2.toFixed(5)}` : `this fit: ${f ? f.error : '—'}`]},
      {title: 'Map with components removed', lines: [`per point (no window) fit with the same terms; removed: ${R ? R.rm.join(', ') || 'none' : '—'}`]},
      {title: 'Colour ranges', lines: [(() => { const L = clim(); return `PC ±${fmt(L.pc, 4)} nA (${L.auto.pc ? '99th percentile of |PC| over the dataset' : 'set by hand'}); R ${fmt(L.rlo, 4)} to ${fmt(L.rhi, 4)} µV (${L.auto.r ? '1st–99th percentile over the dataset' : 'set by hand'})`; })()]},
    ];
    return sec;
  }
  function drawAudit() {
    const d = DS(), items = [];
    if (d.caveat) items.push(esc(d.caveat));
    if (d.gate.missing.length || d.gate.partial.length) items.push(`Gate values not measured: ${d.gate.missing.join(', ') || 'none'}; partial frames left out: ${d.gate.partial.join(', ') || 'none'}. Nothing is filled in.`);
    items.push(`The PC conversion ${d.conv.pc_nA_per_V} nA/V is an assumption about the setup (not recorded in the file).`);
    if (d.conv.pcx_src && d.conv.pcx_src.includes('tan')) items.push('PC X is computed from Y and Theta (X not recorded); unreliable where |tan θ| is small.');
    if (!d.temp) items.push('No temperature getter in this scan.'); else items.push(`Temperature ${d.temp[0].toFixed(2)}–${d.temp[1].toFixed(2)} K (four9_temperature).`);
    if (d.origin === 'upload') items.push('Uploaded in this page: kept only in this browser tab until you use "Save page with current settings".');
    items.push('A fitted term is a description of the curve, not a mechanism: say "consistent with".');
    $('audit').innerHTML = `<div class="caveat"><ul style="margin:0 0 0 16px;padding:0">${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`;
  }

  // ---------------- tables for CSV / view export ----------------
  function tables(ctx) {
    const d = DS(), V = VALS(), head = methodText(ctx).split('\n'), t = {};
    const [a, b] = win();
    t.geo = LV.io.csv(['what', 'AO0_V', 'AO1_V'], [['start', d.ao0[0], d.ao1[0]], ['end', d.ao0[nPix() - 1], d.ao1[nPix() - 1]], ['cursor_point', S.pix, ''], ['window_points', a, b]], head);
    const mapRows = z => { const rows = []; d.phi.forEach((p, i) => d.pos_um.forEach((x, j) => rows.push([p, j, x, z[i][j]]))); return rows; };
    t.maps = LV.io.csv(['phi_deg', 'point', 'position_um', `PC_${CH()}_nA`, 'R_uV'], mapRows(PCC()[S.k]).map((r, n) => r.concat([cube('r')[S.k][Math.floor(n / nPix())][n % nPix()]])), head);
    t.removed = LV.io.csv(['phi_deg', 'point', 'position_um', `PC_${CH()}_minus_${ctx.R.rm.join('_') || 'none'}_nA`], mapRows(ctx.R.z), head);
    t.cuts = LV.io.csv(['phi_deg'].concat(V.map(v => `PC_${CH()}_nA_${SYM()}${v}`), V.map(v => `R_uV_${SYM()}${v}`)), d.phi.map((p, i) => [p].concat(ctx.cPC.map(c => c[i]), ctx.cR.map(c => c[i]))), head);
    const f = ctx.f, y = ctx.cPC[S.k];
    t.fit = LV.io.csv(['phi_deg', `PC_${CH()}_nA`, 'used', 'fit_nA', 'residual_nA'], d.phi.map((p, i) => { const u = f.error ? false : f.used.includes(i);
      return [p, y[i], u ? 1 : 0, f.error ? NaN : f.model(p), u ? y[i] - f.model(p) : NaN]; }),
      head.concat(f.error ? [] : f.names.map(n => `${n} = ${f.coef[n]} +- ${f.err[n]} nA`), f.error ? [] : [`R2 = ${f.r2}, rms = ${f.rms}, N = ${f.N}, k = ${f.k}`]));
    const names = activeTerms().map(q => q.name);
    t.trend = LV.io.csv([SYM()].concat(...names.map(n => [`${n}_nA`, `${n}_se_nA`]), ['R2', 'rms_nA', 'N']),
      ctx.T.map((q, i) => [V[i]].concat(...names.map(n => q.error ? [NaN, NaN] : [q.coef[n], q.err[n]]), q.error ? [NaN, NaN, NaN] : [q.r2, q.rms, q.N])), head);
    if (d.shift) t.shift = LV.io.csv(['phi_deg', 'shift_points_least_squares', 'shift_points_applied', 'shift_um_applied'], d.phi.map((p, i) => [p, d.shift.raw[i], d.shift.applied[i], d.shift.applied[i] * d.step_um]), head);
    return t;
  }
  const methodText = ctx => LV.method.text(methodSections(ctx.f, ctx.R));

  // ---------------- render ----------------
  let CTX = null;
  function render() {
    const d = DS();
    ensureShift(d);
    S.k = Math.max(0, Math.min(S.k, VALS().length - 1)); S.pix = Math.max(0, Math.min(S.pix, nPix() - 1)); S.hw = Math.max(0, S.hw | 0);
    syncControls();
    const cPC = windowMean(PCC()), cR = windowMean(cube('r'));
    drawGeo(); drawMaps();
    const R = drawRemoved();
    drawCuts(cPC, cR);
    const f = drawFit(cPC[S.k]);
    const T = trend(cPC); drawTrend(T);
    drawShift();
    CTX = {f, R, cPC, cR, T};
    LV.method.render($('method'), methodSections(f, R));
    drawAudit();
    banner();
    LV.state.autosave(S);
  }
  let pending = false;
  const schedule = () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; try { render(); } catch (e) { log('error: ' + e.message, 'bad'); console.error(e); } }); };

  function banner() {
    const d = DS(), [a, b] = win();
    $('banner').innerHTML = `<span>${esc(d.id)} · ${esc(d.label)}</span>` +
      `<span class="tag ${ALIGNED() ? 'on' : ''}">${ALIGNED() ? 'aligned' : 'raw'}</span><span class="tag">PC ${CH()}</span>` +
      `<span class="tag">${esc(gateTxt())}</span><span class="tag">${d.pos_um[a].toFixed(1)} to ${d.pos_um[b].toFixed(1)} µm</span>` +
      `<span class="tag ${d.origin === 'upload' ? 'warn' : ''}">${d.origin === 'upload' ? 'uploaded' : 'built'}</span>`;
  }

  // ---------------- controls ----------------
  function fillDatasets() { $('selDs').innerHTML = DATA.datasets.map(d => `<option value="${esc(d.id)}">${esc(d.id)} · ${esc(d.label)}${d.origin === 'upload' ? ' (uploaded)' : ''}</option>`).join(''); }
  function checkboxes(box, keys, obj, label) {
    $(box).innerHTML = keys.map(k => `<label><input type="checkbox" data-k="${k}"> ${esc(label(k))}</label>`).join('');
    $(box).querySelectorAll('input').forEach(el => el.onchange = () => { obj()[el.dataset.k] = el.checked; schedule(); });
  }
  function syncControls() {
    const d = DS(), V = VALS();
    $('selDs').value = d.id;
    $('dsInfo').textContent = `${d.gate.values.length} ${d.gate.sym} values, ${d.phi.length} angles, ${nPix()} points; ${d.origin === 'upload' ? 'uploaded' : 'from the build'}`;
    $('sK').max = V.length - 1; $('sK').value = S.k; $('kTxt').textContent = `${gateTxt()}  (${S.k + 1} of ${V.length})`;
    $('sPix').max = nPix() - 1; $('sPix').value = S.pix; $('iPix').max = nPix() - 1; $('iPix').value = S.pix; $('iHw').value = S.hw;
    $('winTxt').textContent = winTxt();
    document.querySelectorAll('input[name=ch]').forEach(el => { el.checked = el.value === S.ch; el.disabled = el.value === 'X' && !d.pcx; });
    document.querySelectorAll('input[name=view]').forEach(el => { el.checked = el.value === S.view; el.disabled = el.value === 'aligned' && !d.shift; });
    const fr = (S.frames || {})[d.id];
    $('selFrame').innerHTML = `<option value="auto">automatic (weakest fringes)</option>` + V.map((v, i) => `<option value="${i}">${d.gate.sym} = ${fmt(v, 4)}</option>`).join('');
    $('selFrame').value = fr === null || fr === undefined ? 'auto' : String(fr);
    $('frameInfo').textContent = d.shift ? `now: ${d.gate.sym} = ${fmt(d.shift.frame_value, 4)}, computed ${d.shift.by}` : '';
    const L = clim(); $('iPcMax').value = +L.pc.toPrecision(4); $('iRlo').value = +L.rlo.toPrecision(5); $('iRhi').value = +L.rhi.toPrecision(5);
    if (!document.activeElement || document.activeElement.id !== 'iConv') $('iConv').value = S.conv || d.conv.pc_nA_per_V;
    $('termBox').querySelectorAll('input').forEach(el => el.checked = !!S.terms[el.dataset.k]);
    $('rmBox').querySelectorAll('input').forEach(el => { el.checked = !!S.remove[el.dataset.k]; el.disabled = el.dataset.k !== 'D' && !S.terms[el.dataset.k]; });
    $('trBox').querySelectorAll('input').forEach(el => el.checked = !!S.trend[el.dataset.k]);
    $('cEx360').checked = S.ex360; $('cComp').checked = S.comp; $('cLines').checked = S.lines;
    $('setSrc').textContent = `Settings at start-up came from: ${st.source}${st.savedAt ? ' (' + st.savedAt + ')' : ''}. Autosave in this browser only; use "Save page" to keep them in the file.`;
  }
  function wire() {
    $('pageTitle').textContent = DATA.page.title;
    $('buildInfo').textContent = `linecut_explorer ${DATA.page.template_version} · built ${DATA.page.built}`;
    fillDatasets();
    checkboxes('termBox', OPT.map(t => t.name), () => S.terms, k => TERMS.find(t => t.name === k).label);
    checkboxes('rmBox', TERMS.map(t => t.name), () => S.remove, k => k);
    checkboxes('trBox', OPT.map(t => t.name).concat(['L4']), () => S.trend, k => k === 'L4' ? '|L4|' : k);
    $('selDs').onchange = e => { S.ds = e.target.value; schedule(); };
    $('sK').oninput = e => { S.k = +e.target.value; schedule(); };
    $('sPix').oninput = e => { S.pix = +e.target.value; schedule(); };
    $('iPix').onchange = e => { S.pix = +e.target.value; schedule(); };
    $('iHw').onchange = e => { S.hw = Math.max(0, +e.target.value | 0); schedule(); };
    document.querySelectorAll('input[name=ch]').forEach(el => el.onchange = () => { S.ch = el.value; schedule(); });
    document.querySelectorAll('input[name=view]').forEach(el => el.onchange = () => { S.view = el.value; schedule(); });
    $('selFrame').onchange = e => { S.frames = Object.assign({}, S.frames, {[DS().id]: e.target.value === 'auto' ? null : +e.target.value}); schedule(); };
    const cl = () => (S.clim[DS().id] = S.clim[DS().id] || {});
    $('iPcMax').onchange = e => { cl()[`pc${CH()}`] = Math.abs(+e.target.value) || null; schedule(); };
    $('iRlo').onchange = e => { cl().rlo = isNum(+e.target.value) ? +e.target.value : null; schedule(); };
    $('iRhi').onchange = e => { cl().rhi = isNum(+e.target.value) ? +e.target.value : null; schedule(); };
    $('bPcAuto').onclick = () => { delete cl()[`pc${CH()}`]; schedule(); };
    $('bRAuto').onclick = () => { delete cl().rlo; delete cl().rhi; schedule(); };
    $('cEx360').onchange = e => { S.ex360 = e.target.checked; schedule(); };
    $('cComp').onchange = e => { S.comp = e.target.checked; schedule(); };
    $('cLines').onchange = e => { S.lines = e.target.checked; schedule(); };
    $('iConv').onchange = e => { S.conv = +e.target.value > 0 ? +e.target.value : null; LV.state.autosave(S); };
    $('bUp').onclick = () => $('fUp').click();
    $('fUp').onchange = e => { upload([...e.target.files]); e.target.value = ''; };
    $('bSavePage').onclick = savePage;
    $('bExpSet').onclick = () => LV.io.download(`${LV.io.safeName(DATA.page.id)}_settings_${stamp()}.json`, LV.state.settingsFile(S), 'application/json');
    $('bImpSet').onclick = () => $('fImp').click();
    $('fImp').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { const r = LV.state.parseSettingsFile(await f.text()); S = r.settings; log(`settings imported from ${f.name}` + (r.warn ? ' — ' + r.warn : ''), r.warn ? 'warn' : 'ok');
        if (!DATA.datasets.some(d => d.id === S.ds)) { log(`dataset ${S.ds} of that file is not in this page; showing ${DATA.datasets[0].id}`, 'warn'); S.ds = DATA.datasets[0].id; }
        schedule(); } catch (err) { log(`import failed: ${err.message}`, 'bad'); } };
    $('bExpView').onclick = () => { const t = tables(CTX); LV.io.download(`${stem('view')}.json`, LV.io.viewBundle({page: DATA.page.id, build: DATA.page.build_id, settings: S, method: methodText(CTX), tables: t}), 'application/json'); log('view exported (settings + method + CSV of every plot)', 'ok'); };
    $('bReset').onclick = () => { S = JSON.parse(JSON.stringify(DEFAULTS)); LV.state.clearAutosave(); log('settings reset to the template defaults; autosave cleared'); schedule(); };
    document.querySelectorAll('button[data-csv]').forEach(bt => bt.onclick = () => { const k = bt.dataset.csv, t = tables(CTX);
      if (!t[k]) { log(`nothing to export for ${k}`, 'warn'); return; } LV.io.download(`${stem(k)}.csv`, t[k], 'text/csv'); });
  }
  function clickToCursor() {   // click on a map sets the cursor point (Plotly attaches .on after the first plot)
    ['pMapPC', 'pMapR', 'pMapRm', 'pR2pos'].forEach(id => { const el = $(id); if (el.on && !el._lvClick) { el._lvClick = true;
      el.on('plotly_click', ev => { const x = ev.points[0].x, P = DS().pos_um; let best = 0; P.forEach((p, j) => { if (Math.abs(p - x) < Math.abs(P[best] - x)) best = j; }); S.pix = best; schedule(); }); } });
  }
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');

  async function upload(files) {
    const conv = +$('iConv').value, msgs = [];
    const show = extra => { $('upStatus').innerHTML = msgs.join('\n') + (extra ? '\n' + extra : ''); };
    for (const file of files) {
      show(`reading ${esc(file.name)} …`);
      await new Promise(r => setTimeout(r, 20));
      try {
        if (!(conv > 0)) throw new Error('give the PC conversion (nA per V) first');
        const info = await LV.io.readFile(file);
        const scan = LV.zmeter.parse(info.text, file.name);
        const made = LV.linecut.extract(scan, {pc_nA_per_V: conv, um_per_mV: DATA.um_per_mV, file: info});
        for (const ds of made) {
          LV.linecut.alignDataset(ds);
          ds.pc = round3(ds.pc).map(a => a.map(b => b.map(v => v === null ? NaN : v)));
          ds.pcx = ds.pcx ? round3(ds.pcx).map(a => a.map(b => b.map(v => v === null ? NaN : v))) : null;
          ds.r = round3(ds.r).map(a => a.map(b => b.map(v => v === null ? NaN : v)));
          let id = ds.id, n = 2; while (DATA.datasets.some(d => d.id === id)) id = `${ds.id}#${n++}`;
          ds.id = id;
          DATA.datasets.push(ds);
          log(`${file.name}: added ${id}, ${ds.gate.values.length} of ${ds.gate.all.length} ${ds.gate.sym} frames complete; shift from ${ds.gate.sym} = ${fmt(ds.shift.frame_value, 4)}; sha256 ${String(info.sha256).slice(0, 12)}…`, 'ok');
          S.ds = id;
        }
        msgs.push(`<span class="ok">${esc(file.name)}: added ${made.map(d => esc(d.id)).join(', ')}</span>`);
      } catch (err) {
        const [head, ...rest] = err.message.split('\n');
        msgs.push(`<span class="bad">${esc(file.name)} refused: ${esc(head)}</span>` + (rest.length ? `<details><summary class="muted">what was expected / what the file has</summary>${esc(rest.join('\n').trim())}</details>` : ''));
        log(`${file.name} refused: ${head}`, 'bad');
      }
      show();
    }
    fillDatasets(); schedule();
  }

  async function savePage() {
    const out = JSON.parse(JSON.stringify(DATA, (k, v) => (typeof v === 'number' && !isNum(v)) ? null : v));
    const name = `${LV.io.safeName(DATA.page.id)}_saved_${stamp()}.html`;
    try {
      const r = await LV.state.savePage(name, out, S);
      log(r.how === 'cancelled' ? 'save cancelled' : `page ${r.how}: ${name} (${(r.bytes / 1e6).toFixed(2)} MB) with these settings and ${DATA.datasets.length} datasets`, r.how === 'cancelled' ? '' : 'ok');
      if (r.bytes > 100e6) log('the saved page is above 100 MB: consider fewer datasets per page', 'warn');
    } catch (err) { log(`save failed: ${err.message}`, 'bad'); }
  }

  // expose a small handle for tests (read-only use)
  window.LVAPP = {DATA, get S() { return S; }, set S(v) { S = v; }, render, upload, tables: () => tables(CTX), ctx: () => CTX, fitCurve, windowMean, cube, savePageHtml: () => LV.state.pageHtml(JSON.parse(JSON.stringify(DATA, (k, v) => (typeof v === 'number' && !isNum(v)) ? null : v)), S)};

  wire();
  log(`page started; settings from ${st.source}`);
  render();
  clickToCursor();
  const mo = setInterval(() => { clickToCursor(); }, 1000); setTimeout(() => clearInterval(mo), 10000);
})();
