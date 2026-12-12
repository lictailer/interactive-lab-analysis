/* A file that does not match the template must be refused with a clear message, never half-read.
 * Usage: node refusal_check.js FILE.json [FILE2.json ...]   (files are only read)
 * Exit code 1 if any file is accepted.
 */
'use strict';
const fs = require('fs'), path = require('path');
const core = path.join(__dirname, '..', '..', '..', 'core');
['zmeter.js', 'fit.js', 'align.js'].forEach(f => require(path.join(core, f)));
require(path.join(__dirname, '..', 'analysis.js'));
const LV = globalThis.LV;
let fail = false;
for (const f of process.argv.slice(2)) {
  try {
    const scan = LV.zmeter.parse(fs.readFileSync(f, 'utf8'), path.basename(f));
    const ds = LV.linecut.extract(scan, {pc_nA_per_V: 1e5});
    console.log(`FAIL ${path.basename(f)} was accepted (${ds.length} datasets)`); fail = true;
  } catch (e) {
    console.log(`ok   ${path.basename(f)} refused:\n     ${e.message.split('\n').slice(0, 3).join('\n     ')}`);
  }
}
process.exit(fail ? 1 : 0);
