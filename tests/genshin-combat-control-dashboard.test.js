'use strict';

const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

for (const id of ['genshinCombatControlPanel', 'genshinCombatControlSummary', 'genshinCombatControlList']) {
  if (!html.includes('id="' + id + '"')) throw new Error('Missing calibrated combat control UI: ' + id);
}
if (!html.includes('perception.calibratedCombatControls') || !html.includes('detection.matches')) {
  throw new Error('Calibrated OCR control candidates are not rendered from perception');
}
if (!html.includes('لا تنفذ أي لمس') || !html.includes('لا تنفيذ')) {
  throw new Error('Control candidate panel must explicitly remain non-dispatching');
}
