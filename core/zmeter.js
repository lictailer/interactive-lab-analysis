/* lab-viz-templates core: ZMeter JSON reader for the browser and node (read-only).
 *
 * Port of XZtoolbox_v2.zmeter._from_json (D:\Github_repo\XZtoolbox_v2\XZtoolbox_v2\zmeter.py).
 * Array layout as in the toolbox: a getter recorded at level K has shape (n_{N-1}, ..., n_K),
 * i.e. the levels in reversed order, so level0 (innermost, fastest loop) is the last axis.
 * Values are kept as nested JS arrays; JSON null (a point not measured) becomes NaN, never 0.
 *
 * API (all on globalThis.LV.zmeter):
 *   parse(text or object, fileName) -> Scan {name, levels: [{name, setters: {ch: Float64Array},
 *        getters: {name: nested array}, nPoints, manualSetBefore: {ch: value}, setterSpecs: {ch: spec}}],
 *        comments, log, extraKeys, fileName}
 *   getter(scan, name[, levelIndex]) -> nested array (lowest level that records it)
 *   setter(scan, name[, levelIndex]) -> Float64Array (duplicate channels in a level merged, as the toolbox)
 *   describe(scan) -> short text of levels, setters and getters (for refusal messages and the Method panel)
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};

  const toNum = v => (v === null || v === undefined) ? NaN : Number(v);
  function deepNum(a) { return Array.isArray(a) ? a.map(deepNum) : toNum(a); }

  // ZMeter (Python json) writes bare NaN / Infinity, which JSON.parse rejects. Replace those tokens outside strings
  // by null (= not a finite value; Python's isfinite treats them the same way). Strings are left as they are.
  function parseLoose(text) {
    try { return JSON.parse(text); } catch (e) { /* fall through */ }
    let out = '', i = 0, last = 0, inStr = false;
    const n = text.length;
    while (i < n) {
      const c = text.charCodeAt(i);
      if (inStr) { if (c === 92) i += 2; else { if (c === 34) inStr = false; i++; } continue; }
      if (c === 34) { inStr = true; i++; continue; }
      if (c === 78 && text.startsWith('NaN', i)) { out += text.slice(last, i) + 'null'; i += 3; last = i; continue; }
      if (c === 73 && text.startsWith('Infinity', i)) { const neg = out.length + (i - last) > 0 && text[i - 1] === '-';
        out += text.slice(last, neg ? i - 1 : i) + 'null'; i += 8; last = i; continue; }
      i++;
    }
    return JSON.parse(out + text.slice(last));
  }

  function parse(src, fileName) {
    const j = typeof src === 'string' ? parseLoose(src) : src;
    if (!j || typeof j !== 'object' || !j.levels || !j.data) {
      throw new Error(`${fileName || 'file'} is not a ZMeter scan: it has no "levels" and "data" keys.`);
    }
    const levels = [];
    Object.entries(j.levels).forEach(([ln, lv], i) => {
      const specs = Object.values(lv.setters || {});
      const channels = specs.map(s => s.channel);
      const flat = deepNum(lv.setting_array || []).flat(Infinity);
      const nPts = channels.length ? flat.length / channels.length : 1;
      if (channels.length && !Number.isInteger(nPts)) throw new Error(`${ln}: setting_array does not split into ${channels.length} setter rows.`);
      const setters = {}, setterSpecs = {};
      channels.forEach((ch, k) => {
        const row = Float64Array.from(flat.slice(k * nPts, (k + 1) * nPts));
        if (ch in setters) {           // duplicate channel in one level: fill NaN of the first from the second (toolbox rule)
          const a = setters[ch]; for (let p = 0; p < a.length; p++) if (Number.isNaN(a[p])) a[p] = row[p];
        } else { setters[ch] = row; setterSpecs[ch] = specs[k]; }
      });
      const getters = {};
      (lv.getters || []).forEach((g, k) => { if (g !== 'none') getters[g] = deepNum(((j.data || [])[i] || [])[k]); });
      const msb = {};
      const ms = lv.manual_set_before || []; (Array.isArray(ms) ? ms : [ms]).forEach(d => Object.assign(msb, d));
      levels.push({name: ln, setters, setterSpecs, getters, nPoints: channels.length ? nPts : 1, manualSetBefore: msb});
    });
    return {name: j.name || (fileName || '').replace(/\.json$/i, ''), levels, comments: j.comments || '',
            log: j.scan_log || [], extraKeys: Object.keys(j).filter(k => !['levels', 'data', 'name', 'comments', 'scan_log'].includes(k)),
            fileName: fileName || ''};
  }

  function getter(scan, name, level) {
    const lvs = level === undefined ? scan.levels : [scan.levels[level]];
    for (const lv of lvs) if (lv && name in lv.getters) return lv.getters[name];
    throw new Error(`getter "${name}" not in ${scan.fileName || scan.name}; recorded: ${scan.levels.map(l => Object.keys(l.getters).join(', ')).join(' | ')}`);
  }
  function setter(scan, name, level) {
    const lvs = level === undefined ? scan.levels : [scan.levels[level]];
    for (const lv of lvs) if (lv && name in lv.setters) return lv.setters[name];
    throw new Error(`setter "${name}" not in ${scan.fileName || scan.name}`);
  }
  function hasGetter(scan, name) { return scan.levels.some(l => name in l.getters); }
  function describe(scan) {
    return scan.levels.map(l => `${l.name} (${l.nPoints} pts): setters ${Object.keys(l.setters).join(', ') || '-'}; getters ${Object.keys(l.getters).join(', ') || '-'}`).join('\n');
  }
  function shape(a) { const s = []; let x = a; while (Array.isArray(x)) { s.push(x.length); x = x[0]; } return s; }

  LV.zmeter = {parse, getter, setter, hasGetter, describe, shape};
  if (typeof module !== 'undefined' && module.exports) module.exports = LV.zmeter;
})(typeof globalThis !== 'undefined' ? globalThis : window);
