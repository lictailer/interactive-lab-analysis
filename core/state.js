/* lab-viz-templates core: page settings that travel with the file.
 *
 * Page layout contract (the build writes these two blocks; see rules/settings-and-export.md):
 *   <script type="application/json" id="lv-data">  {...page data, datasets...}  </script>
 *   <script type="application/json" id="lv-state"> {"settings": {...}, "saved_at": "..."} or null </script>
 *
 * Start-up order: settings embedded in the file > browser autosave of this page and build > template defaults.
 * "Save page with current settings" writes a NEW html file = this page with both blocks replaced
 * (settings + every dataset, including datasets added with "Add dataset"). A page cannot overwrite the
 * file it was opened from; the browser saves a copy (Save-As dialog in Chrome/Edge, else Downloads).
 *
 * API (globalThis.LV.state):
 *   captureSource()                      call first thing in the main script, before anything is drawn
 *   readJSONBlock(id)                    parsed content of a json script block (null if empty)
 *   start({pageId, buildId, defaults})   -> {settings, source, savedAt}
 *   autosave(settings)                   debounced localStorage write (key lvt:<pageId>:<buildId>)
 *   clearAutosave()
 *   pageHtml(data, settings)             -> html text of a copy with data + settings embedded
 *   savePage(fileName, data, settings)   -> Promise (download / Save-As)
 *   settingsFile(settings) / parseSettingsFile(text) -> export / import of a settings JSON
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};
  let SOURCE = null, CTX = null, timer = null;

  function captureSource() {
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll('style[id^="plotly"], [data-lv-runtime]').forEach(e => e.remove());
    SOURCE = '<!DOCTYPE html>\n' + clone.outerHTML;
  }
  function readJSONBlock(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    const t = el.textContent.trim();
    return t ? JSON.parse(t) : null;
  }
  const key = () => `lvt:${CTX.pageId}:${CTX.buildId}`;

  function start(ctx) {
    CTX = ctx;
    const emb = readJSONBlock('lv-state');
    if (emb && emb.settings) return {settings: merge(ctx.defaults, emb.settings), source: 'embedded', savedAt: emb.saved_at || ''};
    try {
      const a = JSON.parse(localStorage.getItem(key()) || 'null');
      if (a && a.settings) return {settings: merge(ctx.defaults, a.settings), source: 'autosave', savedAt: a.saved_at || ''};
    } catch (e) { /* storage blocked or unreadable: defaults */ }
    return {settings: JSON.parse(JSON.stringify(ctx.defaults)), source: 'defaults', savedAt: ''};
  }
  // defaults first, saved values on top (keys unknown to this build are kept, so nothing is silently lost)
  function merge(def, saved) {
    const out = JSON.parse(JSON.stringify(def));
    Object.entries(saved || {}).forEach(([k, v]) => {
      out[k] = (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) ? merge(out[k], v) : v;
    });
    return out;
  }
  function autosave(settings) {
    clearTimeout(timer);
    timer = setTimeout(() => { try { localStorage.setItem(key(), JSON.stringify({settings, saved_at: new Date().toISOString()})); } catch (e) { /* ignore */ } }, 400);
  }
  function clearAutosave() { try { localStorage.removeItem(key()); } catch (e) { /* ignore */ } }

  const jsonForScript = o => JSON.stringify(o).replace(/</g, '\\u003c');   // keeps the closing script tag and the HTML comment opener out of the block
  function replaceBlock(html, id, text) {
    const open = `<script type="application/json" id="${id}">`;
    const a = html.indexOf(open);
    if (a < 0) throw new Error(`block ${id} not found in the page source`);
    const b = html.indexOf('</script>', a + open.length);
    return html.slice(0, a + open.length) + text + html.slice(b);
  }
  function pageHtml(data, settings) {
    if (!SOURCE) throw new Error('page source was not captured at start-up');
    let h = replaceBlock(SOURCE, 'lv-data', jsonForScript(data));
    h = replaceBlock(h, 'lv-state', jsonForScript({settings, saved_at: new Date().toISOString()}));
    return h;
  }
  async function savePage(fileName, data, settings) {
    const html = pageHtml(data, settings);
    const blob = new Blob([html], {type: 'text/html'});
    if (root.showSaveFilePicker) {
      try {
        const h = await root.showSaveFilePicker({suggestedName: fileName, types: [{description: 'HTML page', accept: {'text/html': ['.html']}}]});
        const w = await h.createWritable(); await w.write(blob); await w.close();
        return {bytes: blob.size, how: 'saved with the Save-As dialog'};
      } catch (e) { if (e && e.name === 'AbortError') return {bytes: 0, how: 'cancelled'}; }
    }
    LV.io.downloadBlob(fileName, blob);
    return {bytes: blob.size, how: 'downloaded'};
  }
  function settingsFile(settings) {
    return JSON.stringify({kind: 'lab-viz-settings', page: CTX.pageId, build: CTX.buildId, saved_at: new Date().toISOString(), settings}, null, 1);
  }
  function parseSettingsFile(text) {
    const o = JSON.parse(text);
    const s = o.kind === 'lab-viz-view' ? o.settings : (o.kind === 'lab-viz-settings' ? o.settings : null);
    if (!s) throw new Error('not a settings or view file of these tools');
    const warn = o.page && o.page !== CTX.pageId ? `made by page "${o.page}", this is "${CTX.pageId}": only matching keys apply` : '';
    return {settings: merge(CTX.defaults, s), warn};
  }

  LV.state = {captureSource, readJSONBlock, start, merge, autosave, clearAutosave, pageHtml, savePage, settingsFile, parseSettingsFile};
})(typeof globalThis !== 'undefined' ? globalThis : window);
