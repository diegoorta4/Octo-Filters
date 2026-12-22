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
  let cmp = 'unchanged';
  try { cmp = setCompareTitle(octoDir, !(config && config.compareTitle === false)); } catch (e) { /* sigue con el HTML */ }
  try { if (setSessionHook(octoDir, !(config && config.taskTree === false)) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setHandlerHook(octoDir, !(config && config.taskTree === false)) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setCardHook(octoDir, !(config && config.taskTree === false)) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setSolutionsHook(octoDir, true) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setSolutionsLoadAll(octoDir, true) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  if (next === html) { return cmp === 'applied' || paged === 'applied' || all === 'applied' || bq === 'applied' || docs === 'applied' ? 'applied' : 'unchanged'; }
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
  let cmp = 'unchanged';
  try { cmp = setCompareTitle(octoDir, false); } catch (e) { /* sigue con el HTML */ }
  try { if (setSessionHook(octoDir, false) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setHandlerHook(octoDir, false) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setCardHook(octoDir, false) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setSolutionsHook(octoDir, false) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  try { if (setSolutionsLoadAll(octoDir, false) === 'applied') { cmp = 'applied'; } } catch (e) { /* sigue con el HTML */ }
  const f = path.join(octoDir, INJECTION_FILE);
  const html = fs.readFileSync(f, 'utf8');
  if (!hasAnyMarker(html)) { return cmp === 'applied' || paged === 'applied' || all === 'applied' || bq === 'applied' || docs === 'applied' ? 'removed' : 'absent'; }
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

// ---- Título de la pestaña al comparar («Compare with Production / Revision») -------
// Octo abre la comparación de VS Code sin título y con el mismo nombre a los dos lados, y al
// editor solo le pasa el texto del fuente de la izquierda, no de dónde sale. Se añade:
//   1. main*.js (la vista): al leer el fuente de la izquierda se apunta su biblioteca, fichero
//      y miembro, y viajan junto al texto (octoFiltersLeft).
//      El asistente de revisiones se abre con un enlace sin la biblioteca del fuente de la
//      tarea, y sin ella Octo no sabe la ruta de la derecha: se añade al enlace
//      (octoFiltersSource) y viaja igual (octoFiltersRight). Solo para el título: la
//      solución que usa Octo para guardar no se toca.
//   2. dist/extension.js: con eso y la ruta del fuente de la derecha, el título de vscode.diff.
// Todo son inserciones entre /*OCTO-FILTERS:CMP*/ y /*OCTO-FILTERS:CMP-END*/: se quita borrándolas.
// Si a la extensión no le llega el dato (vista abierta sin recargar), Octo queda como siempre.
const CMP_BEGIN = '/*OCTO-FILTERS:CMP*/';
const CMP_END = '/*OCTO-FILTERS:CMP-END*/';
const CMP_STRIP = /\/\*OCTO-FILTERS:CMP\*\/[\s\S]*?\/\*OCTO-FILTERS:CMP-END\*\//g;
const CMP_PROD_RE = /const ([\w$]+)=[\w$]+\.records\[0\],[\w$]+=yield [\w$]+\.getSourceFileContent\([\w$]+\.convertObjectOrDetailToSolution\(\1\)\);/;
const CMP_REV_RE = /fetchDumpSourceFileContent=\([\w$]+,([\w$]+),[\w$]+\)=>\{/;
const CMP_LINK_RE = /static buildCompareWithRevisionUrl=\(([\w$]+),[\w$]+,[\w$]+\)=>\{[\s\S]{0,900}?\.set\([\w$]+\.REVEAL_SOLUTION,[\w$]+\)/g;
const CMP_OPEN_RE = /([\w$]+)\.get\([\w$]+\.OBJECT_LIBRARY\)\?\?void 0;(?=let ([\w$]+)=new [\w$]+;\2\.setApplicationCode\([\s\S]{0,400}?\.solution=\2,[\w$]+\._fetchDumpedSources\(\))/;
const CMP_SEND_RE = /\{\[[\w$]+\.COMPARE_SOURCE_CODE\]:[\w$]+(?=\})/g;
const CMP_RECV_RE = /let [\w$]+=([\w$]+)\.properties\.get\(([\w$.]+\.KEY_TDOMS_COMPARE_SOURCE_CODE)\)\?\.get\([\w$.]+\.COMPARE_SOURCE_CODE\)\?\?void 0;/;
const CMP_DIFF_RE = /\{fileId:([\w$]+),fileName:[\w$]+\}=this\.getSourceFileIdentity\([^)]*\)[\s\S]{0,1200}?"vscode\.diff",[\w$]+\.fileUri,[\w$]+\.fileUri(?=\))/;

/** Origen del fuente de la izquierda: 'LIB/FICH/MIEMBRO[|AAAAMMDD]' o ruta IFS. Se copia tal cual en la vista de Octo. */
function compareLeft(o, revision) {
  try {
    const g = (n) => String((typeof o[n] === 'function' && o[n]()) || '').trim();
    if (revision) {
      const d = g('getSaveDate').padStart(7, '0');
      const date = /^[01]\d{6}$/.test(d) && +d ? '|' + (19 + +d[0]) + d.slice(1) : '';
      const member = [g('getSaveSourceLibrary'), g('getSourceFile'), g('getSaveSourceMember')];
      return (member.every(Boolean) ? member.join('/') : g('getSaveSourceLibrary') || '?') + date;
    }
    if (g('getIFSDirectoryCode')) { return g('getIFSDirectoryCode') + g('getIFSObjectCode'); }
    const source = [g('getSourceLibrary'), g('getSourceFile'), g('getSourceMember')];
    return (source.every(Boolean) ? source : [g('getObjectLibrary'), g('getObjectCode'), g('getMemberCode')]).join('/');
  } catch (e) { return '?'; }
}

/** Fuente de la tarea (derecha): 'LIB/FICH/MIEMBRO', ruta IFS o '' si faltan datos. Se copia tal cual en la vista de Octo. */
function compareRight(o) {
  try {
    const g = (n) => String((typeof o[n] === 'function' && o[n]()) || '').trim();
    if (g('getIFSDirectoryCode')) { return g('getIFSDirectoryCode') + g('getIFSObjectCode'); }
    const p = g('getMemberCode')
      ? [g('getObjectLibrary'), g('getObjectCode'), g('getMemberCode')]
      : [g('getSourceLibrary'), g('getSourceFile'), g('getSourceMember')];
    return p.every(Boolean) ? p.join('/') : '';
  } catch (e) { return ''; }
}

/** Título de la comparación, o undefined (el de Octo). Se copia tal cual en dist/extension.js. */
function compareTitle(left, right) {
  try {
    if (!left || !right) { return undefined; }
    const split = (s) => {
      const p = s.split(/[\\/]/);
      return p.length === 3 && p[0] ? { where: p[0] + '/' + p[1], mbr: p[2] } : { where: s };
    };
    const at = left.split('|');
    const d = at[1] ? ' (' + at[1].slice(6) + '/' + at[1].slice(4, 6) + '/' + at[1].slice(0, 4) + ')' : '';
    const r = split(right);
    if (!r.mbr) { return (left === '-' ? '(sin fuente)' : at[0] + d) + ' \u2194 ' + right; }
    r.mbr = r.mbr.replace(/\.[^.]*$/, '');
    const l = split(at[0]);
    const from = left === '-' ? '(sin fuente)' : l.mbr && l.mbr !== r.mbr ? l.where + '(' + l.mbr + ')' : l.where;
    return r.mbr + ': ' + from + d + ' \u2194 ' + r.where;
  } catch (e) { return undefined; }
}

/** Inserta code justo detrás de lo que encuentra re (que no es global). null si no está. */
function insertAfter(src, re, code) {
  const m = re.exec(src);
  if (!m) { return null; }
  const at = m.index + m[0].length;
  return src.slice(0, at) + CMP_BEGIN + code(m) + CMP_END + src.slice(at);
}

/** main*.js con el origen de la izquierda añadido, o null si el código de Octo es otro. */
function compareView(src) {
  const note = (v, revision) => 'window.__octoFiltersLeft=(' + compareLeft + ')(' + v + ',' + revision + ');';
  let out = insertAfter(src, CMP_PROD_RE, (m) => note(m[1], false));
  out = out && insertAfter(out, CMP_REV_RE, (m) => note(m[1], true));
  // Si el enlace no trae el fuente (p. ej. uno copiado), al menos la biblioteca del objeto.
  out = out && insertAfter(out, CMP_OPEN_RE, (m) => 'window.__octoFiltersRight=' + m[1] + '.get("octoFiltersSource")||' + m[1] + '.get("objectLibrary")||"";');
  if (!out || out.search(CMP_SEND_RE) < 0 || out.search(CMP_LINK_RE) < 0) { return null; }
  out = out.replace(CMP_LINK_RE, (m, sol) => m + CMP_BEGIN +
    '.set("octoFiltersSource",encodeURIComponent((' + compareRight + ')(' + sol + ')||window.__octoFiltersRight||""))' + CMP_END);
  // '-': no se leyó ningún fuente (no hay versión en producción). Se gasta al enviarlo.
  return out.replace(CMP_SEND_RE, (m) => m + CMP_BEGIN +
    ',octoFiltersLeft:(()=>{const v=window.__octoFiltersLeft||"-";window.__octoFiltersLeft=void 0;return v})(),octoFiltersRight:window.__octoFiltersRight||""' + CMP_END);
}

/** dist/extension.js con el título en vscode.diff, o null si el código de Octo es otro. */
function compareExtension(src) {
  const out = insertAfter(src, CMP_RECV_RE, (m) => {
    const read = (key) => m[1] + '.properties.get(' + m[2] + ')?.get("' + key + '")';
    return 'const __octoFiltersLeft=' + read('octoFiltersLeft') + ',__octoFiltersRight=' + read('octoFiltersRight') + ';';
  });
  return out && insertAfter(out, CMP_DIFF_RE, (m) => ',(' + compareTitle + ')(__octoFiltersLeft,' + m[1] + '||__octoFiltersRight)');
}

/**
 * Pone (on) o quita el título de la comparación. Devuelve 'applied', 'unchanged' o
 * 'notfound' (versión de Octo con otro código). Se nota tras recargar la ventana.
 */
function setCompareTitle(octoDir, on) {
  let views = 0, changed = false;
  const patch = (f, fn) => {
    const src = fs.readFileSync(f, 'utf8');
    const clean = src.replace(CMP_STRIP, '');
    const next = on ? fn(clean) : clean;
    const out = next === null ? clean : next;
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
    return next !== null;
  };
  for (const f of mainFiles(octoDir)) { if (patch(f, compareView)) { views++; } }
  const ext = path.join(octoDir, EXT_FILE);
  const found = fs.existsSync(ext) && patch(ext, compareExtension) && views > 0;
  return changed ? 'applied' : found ? 'unchanged' : 'notfound';
}

// ---- Sesión de la vista (árbol de fuentes en la lista de tareas) ----------------------
// main*.js guarda el servidor y el token de la sesión en ConnectionInfo (un singleton). Se deja
// la clase a mano para nuestro script, que con ellos pide los fuentes de una tarea:
//   original:  static getInstance(){return t.instance||(t.instance=new t,...),t.instance}getConfiguration(){...
//   parcheado: static getInstance(){/*OCTO-FILTERS:CI*/(window.__octoFiltersCI=...||new Set).add(t);/*OCTO-FILTERS:CI-END*/return t.instance...
const CI_BEGIN = '/*OCTO-FILTERS:CI*/';
const CI_END = '/*OCTO-FILTERS:CI-END*/';
const CI_STRIP = /\/\*OCTO-FILTERS:CI\*\/[\s\S]*?\/\*OCTO-FILTERS:CI-END\*\//g;
const CI_RE = /static getInstance\(\)\{(?=return ([\w$]+)\.instance\|\|\(\1\.instance=new \1,\1\.isInitialized=!0\),\1\.instance\}getConfiguration\(\)\{return this\._configuration\|\|)/;

/** Pone (on) o quita el gancho de ConnectionInfo en main*.js. Devuelve 'applied', 'unchanged' o 'notfound'. */
function setSessionHook(octoDir, on) {
  let found = false, changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    const clean = src.replace(CI_STRIP, '');
    // There may be more than one such class (two in Octo 1.6.2261210): all are kept, and the
    // script uses the one that has a server and a token.
    if (CI_RE.test(clean)) { found = true; }
    const out = on ? clean.replace(new RegExp(CI_RE.source, 'g'), (m0, cls) =>
      m0 + CI_BEGIN + '(window.__octoFiltersCI=window.__octoFiltersCI||new Set).add(' + cls + ');' + CI_END) : clean;
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return changed ? 'applied' : found ? 'unchanged' : 'notfound';
}

// ---- Acciones del menú de un fuente en el árbol de la lista de tareas ------------------------
// Checkout, Promote, Move, Add to Build Queue y los Compare los hace la tarjeta de un fuente de la
// pestaña Solutions (componente "tdoms-task-solution"). Se deja su clase a mano para que el script
// cree una tarjeta suelta con el fuente del árbol y llame a los mismos métodos que su menú:
//   original:  static \u0275cmp=tt({type:t,selectors:[["tdoms-task-solution"]],...
//   parcheado: /*OCTO-FILTERS:TS*/static __oegTS=(window.__octoFiltersTS=...||new Set).add(t);/*OCTO-FILTERS:TS-END*/static \u0275cmp=...
const TS_BEGIN = '/*OCTO-FILTERS:TS*/';
const TS_END = '/*OCTO-FILTERS:TS-END*/';
const TS_STRIP = /\/\*OCTO-FILTERS:TS\*\/[\s\S]*?\/\*OCTO-FILTERS:TS-END\*\//g;
const TS_RE = /static \\u0275cmp=[\w$]+\(\{type:([\w$]+),selectors:\[\["tdoms-task-solution"\]\]/;

/** Pone (on) o quita el gancho de la tarjeta de un fuente en main*.js. Devuelve 'applied', 'unchanged' o 'notfound'. */
function setCardHook(octoDir, on) {
  let found = false, changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    const clean = src.replace(TS_STRIP, '');
    if (TS_RE.test(clean)) { found = true; }
    const out = on ? clean.replace(new RegExp(TS_RE.source, 'g'), (m0, cls) =>
      TS_BEGIN + 'static __oegTS=(window.__octoFiltersTS=window.__octoFiltersTS||new Set).add(' + cls + ');' + TS_END + m0) : clean;
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return changed ? 'applied' : found ? 'unchanged' : 'notfound';
}

// ---- Abrir un fuente desde el árbol de la lista de tareas ------------------------------
// Octo abre los fuentes de Solutions con su TdOmsOctoEventHandler (dist/extension.js), que guarda
// su instancia en la clase. Se deja la clase a mano para nuestro comando octoFilters.abrirSolucion:
//   original:  t.TdOmsOctoEventHandler=I}
//   parcheado: t.TdOmsOctoEventHandler=I/*OCTO-FILTERS:HND*/,globalThis.__octoFiltersHandler=I/*OCTO-FILTERS:HND-END*/}
const HND_STRIP = /\/\*OCTO-FILTERS:HND\*\/[\s\S]*?\/\*OCTO-FILTERS:HND-END\*\//g;
const HND_RE = /t\.TdOmsOctoEventHandler=(?!void\b)([\w$]+)(?=\})/;

/** Pone (on) o quita el gancho del manejador de fuentes. Devuelve 'applied', 'unchanged' o 'notfound'. */
function setHandlerHook(octoDir, on) {
  const f = path.join(octoDir, EXT_FILE);
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch (e) { return 'notfound'; }
  const clean = src.replace(HND_STRIP, '');
  const m = HND_RE.exec(clean);
  let out = clean;
  if (m && on) {
    const at = m.index + m[0].length;
    out = clean.slice(0, at) + '/*OCTO-FILTERS:HND*/,globalThis.__octoFiltersHandler=' + m[1] + '/*OCTO-FILTERS:HND-END*/' + clean.slice(at);
  }
  if (out !== src) { fs.writeFileSync(f, out, 'utf8'); return 'applied'; }
  return m ? 'unchanged' : 'notfound';
}

// ---- Lista de soluciones de una tarea: qué tarea es y cuántas tiene -------------------
// La pestaña Solutions pide las soluciones de 50 en 50 (el servidor no admite más) y las pinta
// por páginas, así que las pastillas solo verían la página que se ve. Para contar toda la tarea,
// el script necesita saber de qué tarea es la lista. Se apunta el componente de Octo cada vez
// que pide soluciones, por su id (el de "solutionsContainer" + id en la página):
//   original:  fetchSolutions=(()=>{var a=this;return function(){var e=B()()(function*(i){a.isLoading=!0,...
//   parcheado: ...(function*(i){/*OCTO-FILTERS:SOL*/(window.__octoFiltersSol=window.__octoFiltersSol||{})[a.id]=a;/*OCTO-FILTERS:SOL-END*/a.isLoading=!0,...
const SOL_BEGIN = '/*OCTO-FILTERS:SOL*/';
const SOL_END = '/*OCTO-FILTERS:SOL-END*/';
const SOL_STRIP = /\/\*OCTO-FILTERS:SOL\*\/[\s\S]*?\/\*OCTO-FILTERS:SOL-END\*\//g;
const SOL_RE = /fetchSolutions=\(\(\)=>\{var ([\w$]+)=this;return function\(\)\{var [\w$]+=[\w$]+\(\)\(\)\(function\*\([\w$]+\)\{(?=\1\.isLoading=!0,\1\.onLoadingStateChangeCallback)/;

/** Pone (on) o quita el gancho de la lista de soluciones en main*.js. Devuelve 'applied', 'unchanged' o 'notfound'. */
function setSolutionsHook(octoDir, on) {
  let found = false, changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    const clean = src.replace(SOL_STRIP, '');
    if (SOL_RE.test(clean)) { found = true; }
    const out = on ? clean.replace(new RegExp(SOL_RE.source, 'g'), (m0, self) =>
      m0 + SOL_BEGIN + '(window.__octoFiltersSol=window.__octoFiltersSol||{})[' + self + '.id]=' + self + ';' + SOL_END) : clean;
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return changed ? 'applied' : found ? 'unchanged' : 'notfound';
}

// ---- Todas las páginas de la lista de soluciones de una tarea ----------------------------
// Al pedir la página 1, se piden también las siguientes (de 50 en 50: el servidor no admite más) y
// se juntan en una sola lista antes de que Octo la pinte. Así cada tipo sale junto (los 5 CLP, no 3
// en una página y los otros en otras) y los filtros y grupos ven toda la tarea. Si la tarea tiene
// más de SOL_MAX_PAGES páginas, Octo sigue por páginas (pintar cientos de tarjetas lo bloquearía).
// El componente queda con __oegAll=true y el script oculta el paginador. Se inserta en fetchSolutions,
// justo antes de que Octo guarde lo leído:
//   ...const c=a.objectToMap(s);/*OCTO-FILTERS:SALL*/...bucle.../*OCTO-FILTERS:SALL-END*/a.currentSolutionsPage=c.get(Di.RECORDS),...
const SALL_BEGIN = '/*OCTO-FILTERS:SALL*/';
const SALL_END = '/*OCTO-FILTERS:SALL-END*/';
const SALL_STRIP = /\/\*OCTO-FILTERS:SALL\*\/[\s\S]*?\/\*OCTO-FILTERS:SALL-END\*\//g;
const SALL_RE = /const ([\w$]+)=new [\w$]+\(([\w$]+)\.connectionInfo\.getConfiguration\(\)\);\2\.solutionRequest\.getListInput\(\)\.setPageNumber\(([\w$]+)\);const ([\w$]+)=yield \1\.getTaskSolutionsResponse\(\2\.solutionRequest\)[\s\S]{0,1200}?const ([\w$]+)=\2\.objectToMap\(\4\);(?=\2\.currentSolutionsPage=\5\.get\(([\w$]+)\.RECORDS\))/;
const SOL_MAX_PAGES = 10;    // 10 x 50 = 500 soluciones como mucho
// Versiones de prueba anteriores (nunca publicadas) ordenaban en el servidor: se limpia si queda.
const ORD_STRIP = /\/\*OCTO-FILTERS:ORD\*\/[\s\S]*?\/\*OCTO-FILTERS:ORD-END\*\//g;

function solLoadAllCode(m) {
  const svc = m[1], self = m[2], page = m[3], map = m[5], ns = m[6];
  const req = self + '.solutionRequest.getListInput()';
  return SALL_BEGIN +
    self + '.__oegAll=!1;' +
    'if(1===' + page + '&&' + self + '.totalRecords>50){const __oP=Math.ceil(' + self + '.totalRecords/50);' +
    'if(__oP<=' + SOL_MAX_PAGES + '){let __oR=' + map + '.get(' + ns + '.RECORDS)||[],__oD=1;' +
    'for(let __oK=2;__oK<=__oP;__oK++){try{' + req + '.setPageNumber(__oK);' +
    'const __oS=yield ' + svc + '.getTaskSolutionsResponse(' + self + '.solutionRequest);' +
    'if("*NORM"!==__oS?.getReturnStatus()?.getStatus())break;' +
    '__oR=__oR.concat(' + self + '.objectToMap(__oS).get(' + ns + '.RECORDS)||[]);__oD=__oK}catch(__oE){break}}' +
    req + '.setPageNumber(1);' +
    'if(__oD===__oP){' + map + '.set(' + ns + '.RECORDS,__oR);' + self + '.__oegAll=!0}}}' +
    SALL_END;
}

/** Pone (on) o quita la carga de todas las páginas de la lista de soluciones. Devuelve 'applied', 'unchanged' o 'notfound'. */
function setSolutionsLoadAll(octoDir, on) {
  let found = false, changed = false;
  for (const f of mainFiles(octoDir)) {
    const src = fs.readFileSync(f, 'utf8');
    const clean = src.replace(SALL_STRIP, '').replace(ORD_STRIP, '');
    const m = SALL_RE.exec(clean);
    if (m) { found = true; }
    const out = on && m ? clean.slice(0, m.index + m[0].length) + solLoadAllCode(m) + clean.slice(m.index + m[0].length) : clean;
    if (out !== src) { fs.writeFileSync(f, out, 'utf8'); changed = true; }
  }
  return changed ? 'applied' : found ? 'unchanged' : 'notfound';
}

function isApplied(octoDir) {
  try { return fs.readFileSync(path.join(octoDir, INJECTION_FILE), 'utf8').indexOf(BEGIN) >= 0; } catch (e) { return false; }
}

module.exports = { findOctoDirs, apply, remove, isApplied, strip, buildBlock, setTaskPageSize, PAGE_RES, setLoadAllTasks, LOADALL_RE, removeBuildQueueHook, setDocsHook, setCompareTitle, setSessionHook, setHandlerHook, setCardHook, setSolutionsHook, setSolutionsLoadAll, compareLeft, compareRight, compareTitle, INJECTION_FILE, BEGIN, END };
