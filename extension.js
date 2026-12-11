'use strict';
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const patcher = require('./patcher');
const { activateLineDates } = require('./lineDates');

const OCTO_ID = 'remainsoftware.octo-tdoms';
const SECTION = 'octoFilters';
let ctx;
let log;

const TASK_GROUP_MAP = { 'ninguna': 'none', 'app': 'app', 'programador': 'prog', 'app-programador': 'app,prog', 'programador-app': 'prog,app' };

function settings() {
  const c = vscode.workspace.getConfiguration(SECTION);
  return {
    enabled: c.get('activado', true),
    config: {
      environments: c.get('entornos'),
      types: (c.get('tipos') || []).map((t) => ({ name: t.name, color: t.color, match: t.tipos })),
      textColor: c.get('colorTexto'),
      colorize: c.get('colorear', true),
      filtersEnabled: c.get('filtrosActivosPorDefecto', true),
      apps: c.get('apps'),
      tasksEnabled: c.get('tareasOrdenarPorDefecto', true),
      tasksGroupBy: TASK_GROUP_MAP[c.get('tareasAgrupacionPorDefecto', 'ninguna')] || 'none',
      maxProgrammers: c.get('maxProgramadores', 5),
      tasksPageSize: c.get('tareasPorPagina', 0),
      tasksLoadAll: c.get('tareasCargarTodas', true),
      groupTransfer: c.get('botonesGrupo', true),
      compactCards: c.get('fuentesEnUnaLinea', true),
      buildQueueSort: c.get('ordenarBuildQueue', true),
      sdButton: sdScript() !== ''
    }
  };
}

/**
 * Personal SD script («Generate SD» in Octo's Create Task form). Machine setting: only the user
 * who sets it sees the button; nothing about the help desk is in this extension.
 * @returns {string} absolute path of an existing script, or ''
 */
function sdScript() {
  const p = String(vscode.workspace.getConfiguration(SECTION).get('scriptSD', '') || '').trim();
  try { return p && path.isAbsolute(p) && fs.statSync(p).isFile() ? p : ''; } catch (e) { return ''; }
}

/**
 * Runs the personal SD script with the task's descriptions and returns the SD number.
 * Called from Octo's webview through Octo's own command bridge: arg is a JSON string.
 */
function createSd(arg) {
  const script = sdScript();
  if (!script) { return Promise.resolve({ ok: false, msg: 'no hay script de SD configurado (octoFilters.scriptSD)' }); }
  let data = {};
  try { data = JSON.parse(String(arg || '{}')); } catch (e) { /* empty */ }
  const asunto = String(data.asunto || '').trim();
  const descripcion = String(data.descripcion || '').trim() || asunto;
  if (!asunto) { return Promise.resolve({ ok: false, msg: 'falta la Short Description' }); }
  log.appendLine('Generate SD: ' + asunto);
  return new Promise((resolve) => {
    // execFile, no shell: the texts go as arguments, never as a command line.
    require('child_process').execFile('powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Asunto', asunto, '-Descripcion', descripcion],
      { windowsHide: true, timeout: 60000 },
      (err, stdout, stderr) => {
        const out = String(stdout || '');
        const m = /SD\D{0,20}?(\d{4,})/i.exec(out) || /(\d{5,})/.exec(out);
        if (err || !m) {
          const why = String(stderr || '').trim() || (err && err.message) || out.trim() || 'sin respuesta';
          log.appendLine('Generate SD failed: ' + why);
          vscode.window.showErrorMessage('Octo-Filters: no se pudo crear la SD. ' + why.split('\n')[0]);
          resolve({ ok: false, msg: why.split('\n')[0] });
          return;
        }
        log.appendLine('Generate SD: SD' + m[1] + ' created');
        resolve({ ok: true, sd: m[1] });
      });
  });
}

/** Carpetas de Octo a parchear: la que está en uso y cualquier otra versión instalada. */
function octoDirs() {
  const ext = vscode.extensions.getExtension(OCTO_ID);
  const roots = [path.join(require('os').homedir(), '.vscode', 'extensions')];
  if (ext) { roots.unshift(path.dirname(ext.extensionPath)); }
  return Array.from(new Set(patcher.findOctoDirs(Array.from(new Set(roots)))));
}

function applyAll(opts) {
  const o = opts || {};
  const dirs = octoDirs();
  if (!dirs.length) {
    log.appendLine('No se ha encontrado Octo (remainsoftware.octo-tdoms) con el fichero de inyección.');
    if (!o.silent) {
      vscode.window.showWarningMessage('Octo-Filters: no se encuentra la extensión Octo (o su versión no admite el parche).');
    }
    return;
  }
  const js = fs.readFileSync(ctx.asAbsolutePath(path.join('media', 'octo-env.js')), 'utf8');
  const cfg = settings().config;
  let applied = 0;
  for (const d of dirs) {
    try {
      const r = patcher.apply(d, js, cfg);
      log.appendLine(`${path.basename(d)}: ${r}`);
      if (r === 'applied') { applied++; }
    } catch (e) {
      log.appendLine(`${path.basename(d)}: ERROR ${e.message}`);
      vscode.window.showErrorMessage(`Octo-Filters: no se pudo aplicar en ${path.basename(d)}: ${e.message}`);
    }
  }
  if (applied) {
    // Octo's views that were already open (e.g. the Work Management sidebar, which is
    // created at startup and kept alive) still run the previous script: offer a reload.
    vscode.window.showInformationMessage(
      'Octo-Filters actualizado. Recarga la ventana para verlo en todas las vistas de Octo (también en la lista de tareas).',
      'Recargar ventana'
    ).then((choice) => {
      if (choice) { vscode.commands.executeCommand('workbench.action.reloadWindow'); }
    });
  } else if (!o.silent) {
    vscode.window.showInformationMessage('Octo-Filters ya estaba aplicado y al día.');
  }
}

function removeAll() {
  let removed = 0;
  for (const d of octoDirs()) {
    try {
      const r = patcher.remove(d);
      log.appendLine(`${path.basename(d)}: ${r}`);
      if (r === 'removed') { removed++; }
    } catch (e) {
      log.appendLine(`${path.basename(d)}: ERROR ${e.message}`);
    }
  }
  return removed;
}

// ---- Clic derecho en el editor: «Add to Build Queue» ------------------------------
// El fuente abierto (octofs:/LIB\FICH\MIEMBRO.TIPO) no lleva la tarea en la URI; la
// solución la guarda Octo en su Map de fuentes abiertos, que patcher.setDocsHook deja
// en globalThis.__octoFiltersDocs. Con ella abrimos la vista Build Queue de Octo con
// mode=add (lo mismo que hace su propio botón «Add to Build Queue»).
function call(o, name) {
  try { const v = o && typeof o[name] === 'function' ? o[name]() : undefined; return v == null ? '' : String(v).trim(); } catch (e) { return ''; }
}

function describe(v) {
  if (v == null) { return String(v); }
  if (typeof v !== 'object') { return typeof v; }
  const name = v.constructor && v.constructor.name || 'Object';
  const fx = ['getApplicationCode', 'getFixNumber', 'getTaskNumber', 'getObjectCode', 'getObjectType'].filter((m) => typeof v[m] === 'function');
  return name + '[' + fx.join(',') + ']';
}

function solutionOf(uri) {
  const docs = globalThis.__octoFiltersDocs;
  if (!docs || typeof docs.get !== 'function') { return { error: 'reload' }; }
  const key = uri.toString();
  let h = docs.get(key);
  if (!h) {
    // Misma ruta escrita de otra forma (mayúsculas, barras, codificación).
    const norm = (s) => { try { return decodeURIComponent(s).replace(/\\/g, '/').toLowerCase(); } catch (e) { return String(s).toLowerCase(); } };
    const want = norm(uri.path);
    for (const [k, v] of docs) {
      try { if (norm(vscode.Uri.parse(k).path) === want) { h = v; break; } } catch (e) { /* sigue */ }
    }
  }
  log.appendLine('Add to Build Queue: fuente ' + key + ' · abiertos en Octo: ' + docs.size + ' · encontrado: ' + !!h);
  if (!h) { log.appendLine('  claves: ' + Array.from(docs.keys()).slice(0, 15).join(' | ')); return { error: 'nodata' }; }
  const data = h.data || h.fileData;
  const entries = !data ? [] : typeof data.entries === 'function' ? Array.from(data.entries()) : Object.entries(data);
  log.appendLine('  datos: ' + (entries.map(([k, v]) => k + '=' + describe(v)).join(' | ') || '(ninguno)'));
  const isSol = (v) => v && typeof v === 'object' && typeof v.getObjectCode === 'function' && typeof v.getApplicationCode === 'function' &&
    (typeof v.getFixNumber === 'function' || typeof v.getTaskNumber === 'function');
  const first = entries.find(([k, v]) => k === 'solution' && isSol(v)) || entries.find(([, v]) => isSol(v));
  return first ? { sol: first[1] } : { error: 'nodata' };
}

async function addEditorToBuildQueue(uri) {
  const target = uri && uri.scheme ? uri : vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.uri;
  if (!target || target.scheme !== 'octofs') {
    vscode.window.showWarningMessage('Octo-Filters: abre un fuente de una tarea de Octo para añadirlo a la Build Queue.');
    return;
  }
  const r = solutionOf(target);
  if (r.error === 'reload') {
    vscode.window.showWarningMessage('Octo-Filters: recarga la ventana (Developer: Reload Window) para activar «Add to Build Queue» en el editor.', 'Recargar ventana')
      .then((c) => { if (c) { vscode.commands.executeCommand('workbench.action.reloadWindow'); } });
    return;
  }
  if (r.error) {
    vscode.window.showWarningMessage('Octo-Filters: no encuentro la tarea de este fuente. Ciérralo, vuelve a abrirlo desde la tarea y prueba otra vez; si sigue igual, mira la salida «Octo-Filters».', 'Ver salida')
      .then((c) => { if (c) { log.show(true); } });
    return;
  }
  const s = r.sol;
  const p = {
    applicationCode: call(s, 'getApplicationCode'),
    taskNumber: call(s, 'getFixNumber') || call(s, 'getTaskNumber'),
    objectCode: call(s, 'getObjectCode'),
    objectType: call(s, 'getObjectType'),
    objectLibrary: call(s, 'getObjectLibrary'),
    memberCode: call(s, 'getMemberCode'),
    routeCode: call(s, 'getRouteCode'),
    pathExtensionLibraryCode: call(s, 'getPathExtensionLibraryCode')
  };
  // Sin objeto, Octo añadiría la tarea entera: nunca lo permitimos.
  if (!p.applicationCode || !p.taskNumber || !p.objectCode || !p.objectType) {
    log.appendLine('Add to Build Queue: faltan datos ' + JSON.stringify(p));
    vscode.window.showWarningMessage('Octo-Filters: no se ha podido leer el objeto o la tarea de este fuente; no se añade nada.');
    return;
  }
  let url = 'tdoms&view=buildqueue';
  for (const k of ['applicationCode', 'taskNumber']) { url += '&' + k + '=' + encodeURIComponent(p[k]); }
  url += '&mode=add';
  for (const k of ['objectCode', 'objectLibrary', 'objectType', 'memberCode', 'routeCode', 'pathExtensionLibraryCode']) {
    if (p[k]) { url += '&' + k + '=' + encodeURIComponent(p[k]); }
  }
  log.appendLine('Add to Build Queue: ' + url);
  try {
    // Abre antes la vista Build Queue: si aún no se había creado, Octo ignoraría el enlace.
    try { await vscode.commands.executeCommand('plugin_tdoms_build_queue.focus'); await new Promise((res) => setTimeout(res, 500)); } catch (e) { /* Octo la abrirá en un panel */ }
    await vscode.commands.executeCommand('octo.tdoms.command.octoUrlApi', url, 'Build Queue');
    vscode.window.setStatusBarMessage(`Octo-Filters: ${p.objectCode} (${p.objectType}) enviado a la Build Queue de ${p.taskNumber}`, 5000);
  } catch (e) {
    log.appendLine('Add to Build Queue: ERROR ' + (e && e.message));
    vscode.window.showErrorMessage('Octo-Filters: Octo no ha abierto la Build Queue: ' + (e && e.message));
  }
}

function activate(context) {
  ctx = context;
  log = vscode.window.createOutputChannel('Octo-Filters');
  context.subscriptions.push(log);

  context.subscriptions.push(
    vscode.commands.registerCommand('octoFilters.aplicar', async () => {
      await vscode.workspace.getConfiguration(SECTION).update('activado', true, vscode.ConfigurationTarget.Global);
      applyAll({ silent: false });
    }),
    vscode.commands.registerCommand('octoFilters.quitar', async () => {
      await vscode.workspace.getConfiguration(SECTION).update('activado', false, vscode.ConfigurationTarget.Global);
      removeAll();
      vscode.window.showInformationMessage('Octo-Filters desactivado: Octo queda como estaba. Vuelve a abrir la tarea en Octo.');
    }),
    vscode.commands.registerCommand('octoFilters.addToBuildQueue', addEditorToBuildQueue),
    vscode.commands.registerCommand('octoFilters.crearSd', createSd),
    // Same as «mostrar/ocultar fechas de línea», with a short title for the editor's right-click menu.
    vscode.commands.registerCommand('octoFilters.alternarFechasLineaMenu', async () => {
      const cfg = vscode.workspace.getConfiguration(SECTION);
      const value = !cfg.get('fechasLinea', true);
      log.appendLine('Line dates: ' + (value ? 'on' : 'off') + ' (right-click menu)');
      await cfg.update('fechasLinea', value, vscode.ConfigurationTarget.Global);
      vscode.window.setStatusBarMessage(value ? 'Octo-Filters: fechas de línea visibles' : 'Octo-Filters: fechas de línea ocultas', 3000);
      // The dates are read through Code for IBM i: without a connection nothing is shown.
      if (value) {
        let conn;
        try {
          const c4i = vscode.extensions.getExtension('halcyontechltd.code-for-ibmi');
          conn = c4i && c4i.isActive ? c4i.exports.instance.getConnection() : undefined;
        } catch (e) { conn = undefined; }
        if (!conn) {
          vscode.window.showWarningMessage('Octo-Filters: para ver las fechas de línea hay que conectarse con Code for IBM i (icono IBM i de la barra lateral).');
        }
      }
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      // fechasLinea solo decora el editor: no hace falta volver a parchear Octo.
      if (!e.affectsConfiguration(SECTION) || e.affectsConfiguration(SECTION + '.activado') ||
          e.affectsConfiguration(SECTION + '.fechasLinea')) { return; }
      if (settings().enabled) { applyAll({ silent: true }); }
    }),
    // Octo instalado o actualizado mientras VS Code está abierto.
    vscode.extensions.onDidChange(() => {
      if (settings().enabled) { applyAll({ silent: true }); }
    })
  );

  if (settings().enabled) { applyAll({ silent: true }); }

  // Fechas de línea (SRCDAT) en los fuentes abiertos desde Octo. Va aparte de «activado»:
  // no parchea Octo, solo decora el editor, y lee las fechas con Code for IBM i.
  activateLineDates(context, {
    section: SECTION,
    setting: 'fechasLinea',
    command: 'octoFilters.alternarFechasLinea',
    log: (msg) => log.appendLine('Line dates: ' + msg)
  });
}

function deactivate() { /* el parche se mantiene; se quita con el comando o al desinstalar */ }

module.exports = { activate, deactivate };
