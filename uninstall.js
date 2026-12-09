'use strict';
// Se ejecuta (vscode:uninstall) cuando se desinstala la extensión: deja Octo como estaba.
const path = require('path');
const patcher = require(path.join(__dirname, 'patcher.js'));
for (const d of patcher.findOctoDirs()) {
  try { patcher.remove(d); } catch (e) { /* nada que hacer */ }
}
