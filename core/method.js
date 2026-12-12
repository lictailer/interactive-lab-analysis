/* lab-viz-templates core: the live Method panel (see rules/method-panel.md).
 *
 * A tool describes what it does right now as sections of plain-text lines:
 *   [{title: 'Source', lines: ['file 0165_....json, 8.44 MB, sha256 ...', ...]}, ...]
 * render() shows them in the page; text() gives the same content for every export, so a saved CSV
 * or bundle always says how its numbers were made.
 *
 * API (globalThis.LV.method): render(el, sections), text(sections) -> string
 */
(function (root) {
  'use strict';
  const LV = root.LV = root.LV || {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  function render(el, sections) {
    el.innerHTML = sections.map(s => `<h4>${esc(s.title)}</h4><ul>${s.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`).join('');
  }
  function text(sections) { return sections.map(s => `[${s.title}]\n` + s.lines.map(l => '- ' + l).join('\n')).join('\n'); }
  LV.method = {render, text, esc};
  if (typeof module !== 'undefined' && module.exports) module.exports = LV.method;
})(typeof globalThis !== 'undefined' ? globalThis : window);
