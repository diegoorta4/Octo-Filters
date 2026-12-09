'use strict';
/*
 * Aplica / quita el script de entornos en la extensión Octo (Remain Software).
 *
 * Octo genera todas sus webviews leyendo dist/octo-app/index.html e insertando,
 * antes de <root>, el contenido de script-injection/plugin_webview_bridge_injection.html.
 * Añadimos al final de ese fichero un <script> entre marcadores. El fichero se lee
 * cada vez que Octo abre una ventana, así que basta con volver a abrir la tarea.
 *
 * Sin dependencias de la API de VS Code: lo usan extension.js y uninstall.js.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const BEGIN = '<!-- OCTO-FILTERS:BEGIN -->';
const END = '<!-- OCTO-FILTERS:END -->';
// Marcadores de versiones anteriores (parche manual y extensión "Octo Entornos"):
// se quitan también, para que nunca haya dos copias del script.
const ALL_MARKERS = [
  [BEGIN, END],
  ['<!-- OCTO-ENV-GROUPS:BEGIN -->', '<!-- OCTO-ENV-GROUPS:END -->']
];
const INJECTION_FILE = path.join('script-injection', 'plugin_webview_bridge_injection.html');
const OCTO_PREFIX = 'remainsoftware.octo-tdoms-';

/** Carpetas de Octo instaladas que tienen el fichero de inyección. */
function findOctoDirs(roots) {
  const list = roots && roots.length ? roots : [path.join(os.homedir(), '.vscode', 'extensions')];
  const out = [];
  for (const root of list) {
    let names = [];
    try { names = fs.readdirSync(root); } catch (e) { continue; }
    for (const n of names) {
      if (!n.toLowerCase().startsWith(OCTO_PREFIX)) { continue; }
      const dir = path.join(root, n);
      if (fs.existsSync(path.join(dir, INJECTION_FILE))) { out.push(dir); }
    }
  }
  return out;
}

/** Quita todos los bloques nuestros (actuales y antiguos) del HTML. */
function strip(html) {
  let s = html;
  for (const [b, e] of ALL_MARKERS) {
    for (;;) {
      const i = s.indexOf(b);
      if (i < 0) { break; }
      const j = s.indexOf(e, i);
      s = j < 0 ? s.slice(0, i) : s.slice(0, i).replace(/\s+$/, '') + '\n' + s.slice(j + e.length).replace(/^\s+/, '');
    }
  }
  return s;
}

function hasAnyMarker(html) {
  return ALL_MARKERS.some(([b]) => html.indexOf(b) >= 0);
}

function buildBlock(js, config) {
  if (/<\/script/i.test(js)) { throw new Error('octo-env.js no puede contener "</script"'); }
  const cfg = JSON.stringify(config || {}).replace(/</g, '\\u003c');
  return BEGIN + '\n<script>\nwindow.__octoEnvConfig = ' + cfg + ';\n' + js + '\n</script>\n' + END + '\n';
}

/** Aplica el parche en una carpeta de Octo. Devuelve 'applied' o 'unchanged'. */
function apply(octoDir, js, config) {
  const f = path.join(octoDir, INJECTION_FILE);
  const html = fs.readFileSync(f, 'utf8');
  const next = strip(html).replace(/\s+$/, '') + '\n' + buildBlock(js, config);
  let paged = 'unchanged', all = 'unchanged', bq = 'unchanged';
  if (config && config.tasksPageSize !== undefined) { paged = setTaskPageSize(octoDir, config.tasksPageSize); }
  if (config && config.tasksLoadAll !== undefined) { all = setLoadAllTasks(octoDir, !!config.tasksLoadAll); }
  try { bq = removeBuildQueueHook(octoDir); } catch (e) { /* sigue con el HTML */ }
  let docs = 'unchanged';
  try { docs = setDocsHook(octoDir, !(config && config.editorBuildQueue === false)); } catch (e) { /* sigue con el HTML */ }
  if (next === html) { return paged === 'applied' || all === 'applied' || bq === 'applied' || docs === 'applied' ? 'applied' : 'unchanged'; }
  fs.writeFileSync(f, next, 'utf8');
  return 'applied';
}

/** Quita el parche de una carpeta de Octo. Devuelve 'removed' o 'absent'. */
function remove(octoDir) {
  let paged = 'unchanged', all = 'unchanged', bq = 'unchanged';
  try { paged = setTaskPageSize(octoDir, 0); } catch (e) { /* sigue con el HTML */ }
  try { all = setLoadAllTasks(octoDir, false); } catch (e) { /* sigue con el HTML */ }
  try { bq = removeBuildQueueHook(octoDir); } catch (e) { /* sigue con el HTML */ }
  let docs = 'unchanged';
  try { docs = setDocsHook(octoDir, false); } catch (e) { /* sigue con el HTML */ }
  const f = path.join(octoDir, INJECTION_FILE);
  const html = fs.readFileSync(f, 'utf8');
  if (!hasAnyMarker(html)) { return paged === 'applied' || all === 'applied' || bq === 'applied' || docs === 'applied' ? 'removed' : 'absent'; }
  fs.writeFileSync(f, strip(html).replace(/\s+$/, '') + '\n', 'utf8');
  return 'removed';
}

// ---- Tamaño de página de la lista de tareas (Work Management) -------------
// Octo pide las tareas de 50 en 50 (fijo en su código, sin ajuste) y las muestra
// en páginas. Cambiamos ese 50 en dist/octo-app/main*.js dejando el valor original
// en un comentario, para poder volver atrás:
//   original: initTaskRequest(){try{this.taskRequest||(this.taskRequest=new aa),this.recordsPerPage=50;
//   parcheado: ...this.recordsPerPage=/*OCTO-FILTERS:50*/1000;
// Octo oculta el paginador cuando todo cabe en una página.
// Octo tiene dos vistas Work Management (la web y la de VS Code), cada una con su 50:
//   web:     initTaskRequest(){...this.recordsPerPage=50;
//   VS Code: ...totalTaskRecords=0;recordsPerPage=50;filteredApplications=[]...
const APP_DIR = path.join('dist', 'octo-app');
const MAX_PAGE_SIZE = 200;
const PAGE_RES = [
  /(initTaskRequest\(\)\{try\{this\.taskRequest\|\|\(this\.taskRequest=new [\w$]+\),this\.recordsPerPage=)(?:\/\*OCTO-FILTERS:(\d+)\*\/)?(\d+);/,
  /(totalTaskRecords=0;recordsPerPage=)(?:\/\*OCTO-FILTERS:(\d+)\*\/)?(\d+);(?=filteredApplications=)/
];

function mainFiles(octoDir) {
  const d = path.join(octoDir, APP_DIR);
  let names = [];
  try { names = fs.readdirSync(d); } catch (e) { return []; }
  return names.filter((n) => /^main[.\w-]*\.js$/i.test(n)).map((n) => path.join(d, n));
}

/**
 * Pone el tamaño de página de la lista de tareas (0 = el de Octo).
 * Devuelve 'applied', 'unchanged' o 'notfound' (versión de Octo con otro código).
 */
function setTaskPageSize(octoDir, size) {
  // El servidor de TD/OMS rechaza valores altos ("Value '999' is not valid for field 'recordsPerPage'"): máximo 200.
  const n = Math.min(MAX_PAGE_SIZE, Math.max(0, Math.floor(+size || 0)));
  let found = false, changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    let out = src;
    for (const re of PAGE_RES) {
      const m = re.exec(out);
      if (!m) { continue; }
      found = true;
      const orig = m[2] || m[3];
      const repl = m[1] + (n > 0 && String(n) !== orig ? '/*OCTO-FILTERS:' + orig + '*/' + n : orig) + ';';
      out = out.slice(0, m.index) + repl + out.slice(m.index + m[0].length);
    }
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return !found ? 'notfound' : changed ? 'applied' : 'unchanged';
}

// ---- Cargar todas las páginas de la lista de tareas (vista de VS Code) ---------
// El servidor no admite páginas de más de 50 (o poco más), así que, después de pedir la
// página 1, se piden también las páginas 2, 3... de 50 en 50 y se juntan en una sola
// lista. Se inserta justo después de leer la página 1 en fetchTasks:
//   ...i.totalTaskRecords=l.getTotalRecords();let u=o.get(Ni.RECORDS);/*OCTO-FILTERS:ALL*/...bucle.../*OCTO-FILTERS:ALL-END*/
// Los nombres minificados (i, n, u, Ni...) se leen del propio código. Se quita borrando
// el bloque entre los dos comentarios.
const LOADALL_BEGIN = '/*OCTO-FILTERS:ALL*/';
const LOADALL_END = '/*OCTO-FILTERS:ALL-END*/';
const LOADALL_STRIP = /\/\*OCTO-FILTERS:ALL\*\/[\s\S]*?\/\*OCTO-FILTERS:ALL-END\*\//g;
const LOADALL_RE = /\.setPageNumber\(([\w$]+)\);const ([\w$]+)=yield ([\w$]+)\.getTasksWithResponse\(([\w$]+)\.taskRequest\),([\w$]+)=\4\.objectToMap\(\2\)[\s\S]{0,600}?\4\.totalTaskRecords=([\w$]+)\.getTotalRecords\(\);let ([\w$]+)=\5\.get\(([\w$]+)\.RECORDS\);/;
const MAX_LOAD_PAGES = 40;   // 40 x 50 = 2000 tareas como mucho

// Solo actúa si el script de la extensión pide un filtro (window.__octoTaskFilter() devuelve
// una función: hay programadores marcados). Entonces carga todas las páginas y se queda con
// las tareas que pasan el filtro ANTES de que Octo las pinte: cada tarea pintada hace sus
// propias consultas al servidor, así que pintar las 379 bloquearía Octo. Sin filtro, Octo
// funciona como siempre (páginas de 50).
function loadAllCode(m) {
  const page = m[1], svc = m[3], self = m[4], u = m[7], ns = m[8];
  return LOADALL_BEGIN +
    'window.__octoLoadedAll=!1;' +
    'const __oF=' + page + '===1&&window.__octoTaskFilter&&window.__octoTaskFilter();' +
    'if(__oF){const __oL=' + self + '.taskRequest.getListInput(),__oN=__oL.getRecordsPerPage()||50,' +
    '__oP=Math.min(' + MAX_LOAD_PAGES + ',Math.ceil(' + self + '.totalTaskRecords/__oN));let __oD=1;' +
    'for(let __oK=2;__oK<=__oP;__oK++){try{__oL.setPageNumber(__oK);' +
    'const __oS=yield ' + svc + '.getTasksWithResponse(' + self + '.taskRequest);' +
    u + '=' + u + '.concat(' + self + '.objectToMap(__oS).get(' + ns + '.RECORDS)||[]);__oD=__oK}catch(__oE){break}}' +
    '__oL.setPageNumber(1);' + u + '=' + u + '.filter(__oF);' + self + '.totalTaskRecords=' + u + '.length;' +
    'window.__octoLoadedAll=__oD===__oP}' +
    LOADALL_END;
}

/**
 * Activa (on) o quita la carga de todas las páginas de la lista de tareas.
 * Devuelve 'applied', 'unchanged' o 'notfound' (versión de Octo con otro código).
 */
function setLoadAllTasks(octoDir, on) {
  let found = false, changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    let out = src.replace(LOADALL_STRIP, '');
    if (on) {
      const m = LOADALL_RE.exec(out);
      if (m) {
        found = true;
        const at = m.index + m[0].length;
        out = out.slice(0, at) + loadAllCode(m) + out.slice(at);
      }
    } else if (out !== src || LOADALL_RE.test(out)) {
      found = true;
    }
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return !found ? 'notfound' : changed ? 'applied' : 'unchanged';
}

// ---- Limpieza del enganche a la Build Queue de 1.7.1–1.7.2 ----------------------
// Aquellas versiones añadían a main*.js un campo entre /*OCTO-FILTERS:BQ*/ y /*OCTO-FILTERS:BQ-END*/
// (para «compilar con clic derecho», que se quitó en 1.7.3). Solo queda quitarlo si aún está.
const BQ_STRIP = /\/\*OCTO-FILTERS:BQ\*\/[\s\S]*?\/\*OCTO-FILTERS:BQ-END\*\//g;

/** Quita el enganche antiguo de la Build Queue. Devuelve 'applied' (lo quitó) o 'unchanged'. */
function removeBuildQueueHook(octoDir) {
  let changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    const out = src.replace(BQ_STRIP, '');
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return changed ? 'applied' : 'unchanged';
}

// ---- Fuentes abiertos en el editor (clic derecho «Add to Build Queue») ----------
// Octo guarda los fuentes abiertos (esquema octofs:) en un Map estático de su
// dist/extension.js, con la solución (aplicación, tarea, objeto...) de cada uno.
// Lo dejamos visible en globalThis para que nuestro comando del editor lo lea:
//   original:  static OCTO_TEXT_DOCUMENTS=new Map;
//   parcheado: static OCTO_TEXT_DOCUMENTS=/*OCTO-FILTERS:DOCS*/(globalThis.__octoFiltersDocs=new Map)/*OCTO-FILTERS:DOCS-END*/;
const EXT_FILE = path.join('dist', 'extension.js');
const DOCS_ORIG = 'static OCTO_TEXT_DOCUMENTS=new Map;';
const DOCS_PATCHED = 'static OCTO_TEXT_DOCUMENTS=/*OCTO-FILTERS:DOCS*/(globalThis.__octoFiltersDocs=new Map)/*OCTO-FILTERS:DOCS-END*/;';
const DOCS_STRIP = /\/\*OCTO-FILTERS:DOCS\*\/\(globalThis\.__octoFiltersDocs=new Map\)\/\*OCTO-FILTERS:DOCS-END\*\//g;

/**
 * Expone (on) o deja como estaba el Map de fuentes abiertos de Octo.
 * Devuelve 'applied', 'unchanged' o 'notfound'. Se nota tras recargar la ventana.
 */
function setDocsHook(octoDir, on) {
  const f = path.join(octoDir, EXT_FILE);
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch (e) { return 'notfound'; }
  let out = src.replace(DOCS_STRIP, 'new Map');
  if (on) {
    const i = out.indexOf(DOCS_ORIG);
    if (i < 0 || out.indexOf(DOCS_ORIG, i + 1) >= 0) { return 'notfound'; }
    out = out.slice(0, i) + DOCS_PATCHED + out.slice(i + DOCS_ORIG.length);
  } else if (out === src && out.indexOf(DOCS_ORIG) < 0) {
    return 'notfound';
  }
  if (out === src) { return 'unchanged'; }
  fs.writeFileSync(f, out, 'utf8');
  return 'applied';
}

function isApplied(octoDir) {
  try { return fs.readFileSync(path.join(octoDir, INJECTION_FILE), 'utf8').indexOf(BEGIN) >= 0; } catch (e) { return false; }
}

module.exports = { findOctoDirs, apply, remove, isApplied, strip, buildBlock, setTaskPageSize, PAGE_RES, setLoadAllTasks, LOADALL_RE, removeBuildQueueHook, setDocsHook, INJECTION_FILE, BEGIN, END };
