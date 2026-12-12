/* lab-viz-templates core: downloads, CSV, view bundles, file reading, checksums (browser; csv/sha256 also in node).
 *
 * API (globalThis.LV.io):
 *   download(name, text, mime) / downloadBlob(name, blob)
 *   csv(header, rows, comments)   -> text; numbers at full precision, NaN -> empty cell; comment lines start with '#'
 *   viewBundle({page, build, settings, method, tables}) -> JSON text (kind 'lab-viz-view'); re-importable
 *   safeName(s)                   -> file-name safe string
 *   readFile(file)                -> Promise<{text, bytes, sha256, name, size}>  (file is only read)
 *   sha256(arrayBuffer)           -> Promise<hex> or 'not available'
 *   plotConfig(fileStem)          -> Plotly config: PNG button at 2x with a descriptive file name
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};

  function downloadBlob(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const download = (name, text, mime) => downloadBlob(name, new Blob([text], {type: mime || 'text/plain'}));
  const cell = v => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
    const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  function csv(header, rows, comments) {
    const c = (comments || []).map(l => '# ' + String(l).replace(/\n/g, ' '));
    return c.concat([header.map(cell).join(','), ...rows.map(r => r.map(cell).join(','))]).join('\n') + '\n';
  }
  function viewBundle(o) {
    return JSON.stringify({kind: 'lab-viz-view', page: o.page, build: o.build, saved_at: new Date().toISOString(),
                           settings: o.settings, method: o.method, tables: o.tables}, null, 1);
  }
  const safeName = s => String(s).replace(/[^A-Za-z0-9._+=-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  async function sha256(buf) {
    const c = root.crypto && root.crypto.subtle;
    if (!c) return 'not available (no secure context)';
    const h = await c.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function readFile(file) {
    const buf = await file.arrayBuffer();
    return {text: new TextDecoder('utf-8').decode(buf), bytes: buf.byteLength, sha256: await sha256(buf), name: file.name, size: file.size};
  }
  const plotConfig = stem => ({responsive: true, displaylogo: false,
    toImageButtonOptions: {format: 'png', scale: 2, filename: safeName(stem || 'plot')}});

  LV.io = {download, downloadBlob, csv, viewBundle, safeName, sha256, readFile, plotConfig};
  if (typeof module !== 'undefined' && module.exports) module.exports = LV.io;
})(typeof globalThis !== 'undefined' ? globalThis : window);
