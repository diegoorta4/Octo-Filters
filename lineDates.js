'use strict';
/**
 * Line dates (SRCDAT) in the sources Octo opens.
 *
 * Octo opens task sources through its own file system (octofs:), and the
 * source-date gutter of Code for IBM i only works on its own documents
 * (member:). This module fills that gap:
 *   1. Finds library/file/member for an Octo document:
 *      - normal tab:  octofs:/LIBRARY\FILE\MEMBER.TYPE
 *      - compare tab: octofs:/MEMBER.TYPE (name only), resolved from the tab
 *        title Octo-Filters sets («MBR: LIB/FILE ↔ LIB/FILE», both sides) or,
 *        without it, from another open Octo tab of the same member or from
 *        Octo's own saved source identities, only when the match is unique.
 *   2. Reads SRCDAT and SRCDTA of the member through the Code for IBM i
 *      connection (read only: OVRDBF + SELECT + DLTOVR, as Code for IBM i does).
 *   3. Matches member lines to editor lines (line diff): matching lines keep
 *      their date; new or changed lines get today's date.
 *   4. Shows the date before each line ("before" decoration).
 *   5. Search by date, like F14 «Search options» in the 5250 source editor:
 *      lines changed before, on, after or between dates are highlighted, and
 *      commands go to the next / previous one or list them all. It works on
 *      the dates already in memory: it never reads the member.
 * The member is read only when a source is first shown (or after Code for
 * IBM i connects), never after saving: Octo writes the member asynchronously
 * on its server, and a read at that moment can lock it and make the save fail.
 * After saving, the editor content becomes the new base (changed lines with
 * today's date), which is what Octo writes.
 *
 * No dependencies besides 'vscode' and Node's 'fs' and 'path'. Without Code for
 * IBM i or without a connection it does nothing.
 *
 * Usage:
 *   const { activateLineDates } = require('./lineDates');
 *   activateLineDates(context, { section: 'octoFilters', setting: 'fechasLinea',
 *                                command: 'octoFilters.alternarFechasLinea', log });
 */

const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const OCTO_SCHEME = 'octofs';
const OCTO_EXTENSION_ID = 'remainsoftware.octo-tdoms';
const CODE4I_ID = 'halcyontechltd.code-for-ibmi';
/** IBM i object name: 1-10 characters, not starting with a digit. */
const IBMI_NAME = /^[A-Z$#@][A-Z0-9_$#@.]{0,9}$/;
/** Suffix Octo adds to the left side of its compare view (another environment). */
const COMPARE_SUFFIX = 'CMP';
/** Below this share of matching lines on load, the member read is assumed not
 *  to be the one in the editor (e.g. connected to another system). */
const MIN_MATCH = 0.5;
/** Diff limit; beyond it the middle block is shown as "today". */
const MAX_DIFF = 2000;

const isSpanish = (vscode.env.language || '').toLowerCase().startsWith('es');
const TEXT = isSpanish
  ? { changed: 'Línea modificada el', unsaved: 'Línea nueva o modificada (sin guardar)', on: 'Fechas de línea activadas', off: 'Fechas de línea desactivadas' }
  : { changed: 'Line changed on', unsaved: 'New or changed line (unsaved)', on: 'Line dates on', off: 'Line dates off' };

/** Texts of the search by date (like F14 «Search options» in the 5250 source editor). */
const SEARCH = isSpanish
  ? {
      title: 'Buscar por fecha',
      compare: 'Comparar',
      lt: 'Menor que', eq: 'Igual a', gt: 'Mayor que', between: 'Entre',
      ltDetail: 'Líneas modificadas antes de la fecha',
      eqDetail: 'Líneas modificadas ese día',
      gtDetail: 'Líneas modificadas después de la fecha',
      betweenDetail: 'Líneas modificadas entre dos fechas (incluidas)',
      date: 'Fecha', from: 'Desde (incluida)', to: 'Hasta (incluida)',
      datePrompt: 'AA/MM/DD (como en el 5250), AAAA/MM/DD o AAMMDD (como en el margen)',
      badDate: 'Fecha no válida: AA/MM/DD, AAAA/MM/DD o AAMMDD',
      badRange: 'La fecha «hasta» es anterior a «desde»',
      readsAs: 'Se entiende:',
      future: 'Fecha futura: el año va primero (AA/MM/DD).',
      onlyOcto: 'La búsqueda por fecha es para los fuentes abiertos desde Octo.',
      datesOff: 'Las fechas de línea están ocultas.',
      showDates: 'Mostrar fechas',
      loading: 'Aún se están leyendo las fechas de este fuente. Prueba en un momento.',
      noDates: 'Este fuente no tiene fechas de línea. ¿Está Code for IBM i conectado a la misma máquina?',
      none: (c) => `Ninguna línea cumple: ${c}.`,
      wrapTop: 'Búsqueda por fecha: continúa desde el principio',
      wrapBottom: 'Búsqueda por fecha: continúa desde el final',
      line: 'línea',
      lines: (n) => `${n} ${n === 1 ? 'línea' : 'líneas'}`,
      change: 'Cambiar la búsqueda…',
      clear: 'Quitar la búsqueda por fecha',
      previous: 'Anterior línea por fecha (Mayús+Alt+F3)',
      next: 'Siguiente línea por fecha (Alt+F3)',
      listPlaceholder: (n) => `${n} ${n === 1 ? 'línea cumple' : 'líneas cumplen'}. Elige una para ir a ella (se puede filtrar por texto).`,
      statusName: 'Octo-Filters: búsqueda por fecha',
      statusTip: 'Clic: lista de líneas que cumplen',
    }
  : {
      title: 'Search by date',
      compare: 'Compare',
      lt: 'Less than', eq: 'Equal to', gt: 'Greater than', between: 'Between',
      ltDetail: 'Lines changed before the date',
      eqDetail: 'Lines changed on that day',
      gtDetail: 'Lines changed after the date',
      betweenDetail: 'Lines changed between two dates (both included)',
      date: 'Date', from: 'From (included)', to: 'To (included)',
      datePrompt: 'YY/MM/DD (as in the 5250), YYYY/MM/DD or YYMMDD (as in the margin)',
      badDate: 'Invalid date: YY/MM/DD, YYYY/MM/DD or YYMMDD',
      badRange: 'The «to» date is before the «from» date',
      readsAs: 'Read as:',
      future: 'Future date: the year goes first (YY/MM/DD).',
      onlyOcto: 'Search by date works in sources opened from Octo.',
      datesOff: 'Line dates are hidden.',
      showDates: 'Show dates',
      loading: 'The dates of this source are still being read. Try again in a moment.',
      noDates: 'This source has no line dates. Is Code for IBM i connected to the same system?',
      none: (c) => `No line matches: ${c}.`,
      wrapTop: 'Search by date: continued from the top',
      wrapBottom: 'Search by date: continued from the bottom',
      line: 'line',
      lines: (n) => `${n} ${n === 1 ? 'line' : 'lines'}`,
      change: 'Change the search…',
      clear: 'Clear the search by date',
      previous: 'Previous line by date (Shift+Alt+F3)',
      next: 'Next line by date (Alt+F3)',
      listPlaceholder: (n) => `${n} ${n === 1 ? 'line matches' : 'lines match'}. Pick one to go to it (type to filter by text).`,
      statusName: 'Octo-Filters: search by date',
      statusTip: 'Click: list of matching lines',
    };
const OP_SYMBOL = { lt: '<', eq: '=', gt: '>' };

/**
 * Library, file and member from a full Octo URI (octofs:/LIB\FILE\MBR.TYPE).
 * @param {vscode.Uri} uri
 * @returns {{lib: string, file: string, mbr: string, name: string} | undefined}
 */
function memberFromUri(uri) {
  if (!uri || uri.scheme !== OCTO_SCHEME) return undefined;
  const parts = uri.path.replace(/^\/+/, '').split(/[\\/]/);
  if (parts.length !== 3) return undefined; // IFS, history, compare: handled elsewhere
  const [lib, file, last] = parts.map((p) => p.toUpperCase());
  const mbr = stripType(last);
  if (![lib, file, mbr].every((n) => IBMI_NAME.test(n))) return undefined;
  return { lib, file, mbr, name: last };
}

/** Name-only Octo URI (compare view): 'MBR.TYPE', or undefined. */
function nameOnlyFromUri(uri) {
  if (!uri || uri.scheme !== OCTO_SCHEME || uri.authority) return undefined;
  const parts = uri.path.replace(/^\/+/, '').split(/[\\/]/);
  if (parts.length !== 1 || !IBMI_NAME.test(stripType(parts[0].toUpperCase()))) return undefined;
  return parts[0].toUpperCase();
}

/**
 * Members of both sides of a compare tab, from the title set by patcher.compareTitle:
 * 'MBR: LIB/FILE[(MBR)][ (DD/MM/YYYY)] ↔ LIB/FILE'. A side that is not a member is undefined.
 * @param {string} label
 */
function membersFromTitle(label) {
  const m = /^([^:\s]+): (.+) \u2194 (.+)$/.exec(label || '');
  if (!m) return {};
  const side = (text) => {
    const p = /^([^/\s()]+)\/([^/\s()]+?)(?:\(([^()\s]+)\))?(?: \(\d\d\/\d\d\/\d{4}\))?$/.exec(text);
    if (!p) return undefined;
    const [lib, file, mbr] = [p[1], p[2], p[3] || m[1]].map((n) => n.toUpperCase());
    return [lib, file, mbr].every((n) => IBMI_NAME.test(n)) ? { lib, file, mbr } : undefined;
  };
  return { left: side(m[2]), right: side(m[3]) };
}

const labelOf = (m) => `${m.lib}/${m.file}(${m.mbr})`;

function stripType(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Matches lines (Myers diff after trimming the common prefix and suffix).
 * @param {string[]} a member lines
 * @param {string[]} b editor lines
 * @returns {number[]} for each line of b, its index in a, or -1 if new
 */
function matchLines(a, b, maxD = MAX_DIFF) {
  const result = new Array(b.length).fill(-1);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    result[start] = start;
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
    result[endB] = endA;
  }
  const pairs = myers(a.slice(start, endA), b.slice(start, endB), maxD);
  if (pairs) for (const [i, j] of pairs) result[start + j] = start + i;
  return result;
}

/**
 * Myers diff (shortest edit script). Returns the equal pairs [i, j], or null
 * when more than maxD lines differ.
 * For each number of edits d and diagonal k (= x - y), v[k] holds the furthest
 * x reached in a; the arrays of every step are kept to walk back the path.
 */
function myers(a, b, maxD) {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return [];
  const limit = Math.min(n + m, maxD);
  const trace = [];
  let prev = null;
  for (let d = 0; d <= limit; d++) {
    const v = new Int32Array(2 * d + 1); // k in [-d, d], offset d
    const gp = (k) => (prev ? prev[k + d - 1] : 0); // prev has offset d-1
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && gp(k - 1) < gp(k + 1)) ? gp(k + 1) : gp(k - 1) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[k + d] = x;
      if (x >= n && y >= m) {
        trace.push(v);
        return backtrack(trace, n, m);
      }
    }
    trace.push(v);
    prev = v;
  }
  return null;
}

/** Walks the Myers trace back from (n, m), collecting the diagonal (equal) steps. */
function backtrack(trace, n, m) {
  const pairs = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d > 0; d--) {
    const pv = trace[d - 1];
    const gp = (kk) => pv[kk + d - 1];
    const k = x - y;
    const prevK = k === -d || (k !== d && gp(k - 1) < gp(k + 1)) ? k + 1 : k - 1;
    const prevX = gp(prevK);
    const prevY = prevX - prevK;
    const startX = prevK === k + 1 ? prevX : prevX + 1;
    while (x > startX && y > startX - k) {
      x--;
      y--;
      pairs.push([x, y]);
    }
    x = prevX;
    y = prevY;
  }
  while (x > 0 && y > 0) {
    x--;
    y--;
    pairs.push([x, y]);
  }
  return pairs;
}

/** Today as SRCDAT (YYMMDD). */
function today() {
  const d = new Date();
  return [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('');
}

/** YYMMDD → YY/MM/DD for the hover text: same order as the search by date, so it can be typed as seen. */
function readable(srcdat) {
  return `${srcdat.slice(0, 2)}/${srcdat.slice(2, 4)}/${srcdat.slice(4, 6)}`;
}

/**
 * SRCDAT (YYMMDD) → YYYYMMDD number, with the IBM i century window for
 * 2-digit years (40-99 → 19xx, 00-39 → 20xx). 0 when the line has no date.
 */
function fullDate(srcdat) {
  const n = Number(srcdat);
  if (!n) return 0;
  const yy = Math.floor(n / 10000);
  return (yy < 40 ? 20000000 : 19000000) + n;
}

/**
 * Date typed by the user → YYYYMMDD number, or undefined if it is not a valid date.
 * As in the 5250 and the margin, year first: YY/MM/DD or YYYY/MM/DD (also with - or .), or YYMMDD.
 */
function parseDate(text) {
  const t = String(text || '').trim();
  const match = /^(\d{2})(\d{2})(\d{2})$/.exec(t) || /^(\d{2}|\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(t);
  if (!match) return undefined;
  let [y, m, d] = match.slice(1).map(Number);
  if (y < 100) y += y < 40 ? 2000 : 1900;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return undefined;
  return y * 10000 + m * 100 + d;
}

/** YYYYMMDD number → YY/MM/DD, as the 5250 shows it. */
const shortDate = (n) => String(n).slice(2).replace(/(..)(..)(..)/, '$1/$2/$3');

/** YYYYMMDD number → long date in the user's language («jueves, 11 de diciembre de 2026»). */
function longDate(n) {
  const date = new Date(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100);
  return date.toLocaleDateString(isSpanish ? 'es-ES' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Whether a line date (YYYYMMDD number) meets the search. Lines with no date never do. */
function meets(criterion, date) {
  if (!date) return false;
  switch (criterion.op) {
    case 'lt': return date < criterion.from;
    case 'eq': return date === criterion.from;
    case 'gt': return date > criterion.from;
    default: return date >= criterion.from && date <= criterion.to;
  }
}

function describe(criterion) {
  return criterion.op === 'between'
    ? `${SEARCH.between} ${shortDate(criterion.from)} – ${shortDate(criterion.to)}`
    : `${SEARCH.date} ${OP_SYMBOL[criterion.op]} ${shortDate(criterion.from)}`;
}

const linesOf = (text) =>text.split(/\r?\n/).map((l) => l.trimEnd());

/**
 * Date of each editor line: the member date of its matching line, or null when
 * the line is new or changed since the member was read.
 * @param {{lines: string[], dates: string[]}} base member lines and dates
 * @param {string[]} lines editor lines
 * @returns {(string | null)[]}
 */
function datesFor(base, lines) {
  return matchLines(base.lines, lines).map((i) => (i >= 0 ? base.dates[i] : null));
}
const errorText = (e) => (e && e.message ? e.message : String(e));

/**
 * @param {vscode.ExtensionContext} context
 * @param {{section?: string, setting?: string, command?: string, log?: (msg: string) => void}} [options]
 */
function activateLineDates(context, options = {}) {
  const section = options.section || 'octoFilters';
  const setting = options.setting || 'fechasLinea';
  const command = options.command || 'octoFilters.alternarFechasLinea';
  const log = options.log || (() => {});

  /** uri → { state: 'loading'|'ok'|'noData', lines, dates } */
  const cache = new Map();
  const timers = new Map();
  const reported = new Set();
  const decoration = vscode.window.createTextEditorDecorationType({
    before: {
      color: new vscode.ThemeColor('editorLineNumber.foreground'),
      margin: '0 1.2ch 0 0',
    },
  });
  const todayColor = new vscode.ThemeColor('editorWarning.foreground');
  // Lines that meet the search by date: highlighted, and marked on the scroll bar.
  const searchDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
    overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.findMatchForeground'),
    overviewRulerLane: vscode.OverviewRulerLane.Center,
  });
  const status = vscode.window.createStatusBarItem(`${section}.searchByDate`, vscode.StatusBarAlignment.Right, 100);
  status.name = SEARCH.statusName;
  status.tooltip = SEARCH.statusTip;
  status.command = `${section}.listarPorFecha`;
  // Previous / next / clear next to it, like the arrows of the Ctrl+F box.
  const statusButton = (id, priority, icon, command, tooltip) => {
    const item = vscode.window.createStatusBarItem(`${section}.searchByDate.${id}`, vscode.StatusBarAlignment.Right, priority);
    item.name = `${SEARCH.statusName}: ${tooltip}`;
    item.text = `$(${icon})`;
    item.command = `${section}.${command}`;
    item.tooltip = tooltip;
    return item;
  };
  const statusItems = [
    status,
    statusButton('previous', 99.3, 'arrow-up', 'fechaAnterior', SEARCH.previous),
    statusButton('next', 99.2, 'arrow-down', 'fechaSiguiente', SEARCH.next),
    statusButton('clear', 99.1, 'close', 'quitarBusquedaFecha', SEARCH.clear),
  ];
  context.subscriptions.push(decoration, searchDecoration, ...statusItems);

  /** Current search by date, the same for every source (as F14 in the 5250): { op, from, to } or null. */
  let criterion = null;
  /** uri → { version, data, dates }: line dates of the editor text, so the diff runs once per change. */
  const memo = new Map();

  const enabled = () => vscode.workspace.getConfiguration(section).get(setting, true);

  function logOnce(key, msg) {
    if (reported.has(key)) return;
    reported.add(key);
    log(msg);
  }

  function connection() {
    const ext = vscode.extensions.getExtension(CODE4I_ID);
    if (!ext || !ext.isActive) return undefined;
    try {
      return ext.exports.instance.getConnection();
    } catch {
      return undefined;
    }
  }

  /** Source identities Octo keeps in its global storage (library/file per member). */
  function octoSavedIdentities() {
    const dir = path.join(path.dirname(context.globalStorageUri.fsPath), OCTO_EXTENSION_ID, 'octo-core-content', 'sources');
    const identities = [];
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    } catch {
      return identities;
    }
    for (const f of files) {
      try {
        const id = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).saveRequest.identity;
        if (id && id.sourceLibrary && id.sourceFile && id.sourceMember) {
          identities.push({ lib: id.sourceLibrary.toUpperCase(), file: id.sourceFile.toUpperCase(), mbr: id.sourceMember.toUpperCase() });
        }
      } catch {
        /* not an identity file */
      }
    }
    return identities;
  }

  /** Member of a name-only document from the title of its compare tab (the active one first), if unique. */
  function memberFromTab(doc) {
    const uri = doc.uri.toString();
    const found = [];
    for (const group of vscode.window.tabGroups.all) {
      for (const tab of group.tabs) {
        if (!(tab.input instanceof vscode.TabInputTextDiff)) continue;
        const isLeft = tab.input.original.toString() === uri;
        if (!isLeft && tab.input.modified.toString() !== uri) continue;
        const m = membersFromTitle(tab.label)[isLeft ? 'left' : 'right'];
        if (!m) continue;
        const member = { ...m, name: nameOnlyFromUri(doc.uri), readOnly: isLeft };
        if (tab.isActive && group.isActive) return member;
        found.push(member);
      }
    }
    return new Set(found.map((m) => `${m.lib}/${m.file}/${m.mbr}`)).size === 1 ? found[0] : undefined;
  }

  /** Resolves a name-only (compare view) Octo document to a member, if unique. */
  function memberFromName(doc) {
    const name = nameOnlyFromUri(doc.uri);
    if (!name) return undefined;
    const fromTab = memberFromTab(doc);
    if (fromTab) return fromTab;
    const mbr = stripType(name);
    // Left side of Octo's compare (MBRCMP.TYPE next to MBR.TYPE) without title: another environment, member unknown.
    if (mbr.endsWith(COMPARE_SUFFIX)) {
      const base = mbr.slice(0, -COMPARE_SUFFIX.length) + name.slice(mbr.length);
      if (vscode.workspace.textDocuments.some((d) => nameOnlyFromUri(d.uri) === base)) return undefined;
    }
    const unique = (list) => {
      const keys = [...new Set(list.map((m) => `${m.lib}/${m.file}`))];
      return keys.length === 1 ? list[0] : undefined;
    };
    // 1. Another open Octo tab of the same member, with its full path.
    const open = vscode.workspace.textDocuments.map((d) => memberFromUri(d.uri)).filter((m) => m && m.name === name);
    const fromOpen = unique(open);
    if (fromOpen) return fromOpen;
    // 2. Octo's saved source identities.
    const fromSaved = unique(octoSavedIdentities().filter((m) => m.mbr === mbr));
    if (fromSaved) return { ...fromSaved, name };
    logOnce('name:' + doc.uri.toString(), `${name}: cannot tell which library/file it belongs to (${open.length ? 'several open' : 'not found'}).`);
    return undefined;
  }

  async function readMember(conn, m) {
    const tmp = 'O_LD' + Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
    try {
      const rows = await conn.runSQL([
        `@QSYS/OVRDBF FILE(${tmp}) TOFILE(${m.lib}/${m.file}) MBR(${m.mbr}) OVRSCOPE(*JOB)`,
        `select case when locate('40',hex(srcdat)) > 0 then 0 else srcdat end as srcdat, ` +
          `translate(srcdta, ' ', x'00') as srcdta from ${tmp}`,
      ]);
      return {
        dates: rows.map((r) => String(r.SRCDAT ?? 0).padStart(6, '0')),
        lines: rows.map((r) => String(r.SRCDTA ?? '').trimEnd()),
      };
    } finally {
      conn.runSQL([`@QSYS/DLTOVR FILE(${tmp}) LVL(*JOB)`]).catch(() => {});
    }
  }

  /** Reads (or reads again) the member dates of an Octo document. */
  async function load(doc, force = false) {
    if (doc.uri.scheme !== OCTO_SCHEME) return;
    const key = doc.uri.toString();
    const previous = cache.get(key);
    // Octo reuses the same name-only URI for every comparison of a member: read again if the tab is now another one.
    const fromTab = previous && nameOnlyFromUri(doc.uri) ? memberFromTab(doc) : undefined;
    const moved = !!fromTab && previous.label !== labelOf(fromTab);
    if (!force && previous && !moved) return; // 'noData' is not retried until Code for IBM i connects again
    const conn = connection();
    if (!conn) { // retried on connect or when the editor becomes visible again
      logOnce('noconn', 'Code for IBM i is not connected: no dates until it connects.');
      return;
    }
    const m = memberFromUri(doc.uri) || memberFromName(doc);
    if (!m) {
      // A compare tab may get its title later: not kept, so it is tried again.
      if (nameOnlyFromUri(doc.uri)) return;
      logOnce('uri:' + key, `Not a source member, skipped: ${key}`);
      cache.set(key, { state: 'noData' });
      return;
    }
    const label = labelOf(m);
    cache.set(key, { ...(moved ? {} : previous), state: 'loading', label });
    try {
      const base = await readMember(conn, m);
      if (doc.isClosed) return; // closed while reading: nothing to keep
      const current = linesOf(doc.getText());
      const matched = datesFor(base, current).filter((d) => d !== null).length;
      if (!doc.isDirty && base.lines.length && matched / Math.max(base.lines.length, current.length) < MIN_MATCH) {
        log(`${label}: the member does not match the editor (${matched} of ${current.length} lines). Connected to another system?`);
        cache.set(key, { state: 'noData', label });
      } else {
        cache.set(key, { state: 'ok', ...base, label, readOnly: !!m.readOnly });
        log(`${label}: ${base.dates.length} dates read.`);
      }
    } catch (e) {
      if (doc.isClosed) return;
      log(`${label}: could not read the dates: ${errorText(e)}`);
      cache.set(key, { state: 'noData', label });
    }
    paintDocument(doc);
  }

  /**
   * Date of each editor line (null: new or changed, not saved), or undefined when
   * the source has no dates. Kept per document version.
   */
  function currentDates(doc) {
    const key = doc.uri.toString();
    const data = cache.get(key);
    if (!data || data.state === 'noData' || !data.lines) return undefined;
    const kept = memo.get(key);
    if (kept && kept.version === doc.version && kept.data === data) return kept.dates;
    let dates = datesFor(data, linesOf(doc.getText()));
    // Left side of a comparison: nobody edits it, so an unmatched line has no known date (not "today").
    if (data.readOnly) dates = dates.map((d) => d ?? '000000');
    memo.set(key, { version: doc.version, data, dates });
    return dates;
  }

  /** Editor lines (0-based, in order) that meet the search, or undefined without search or dates. */
  function matchingLines(doc) {
    if (!criterion || !enabled()) return undefined;
    const dates = currentDates(doc);
    if (!dates) return undefined;
    const todayFull = fullDate(today());
    const lines = [];
    dates.forEach((d, n) => {
      if (meets(criterion, d === null ? todayFull : fullDate(d))) lines.push(n);
    });
    return lines;
  }

  function paint(editor) {
    const doc = editor.document;
    if (doc.uri.scheme !== OCTO_SCHEME) return;
    const dates = enabled() ? currentDates(doc) : undefined;
    if (!dates) {
      editor.setDecorations(decoration, []);
      editor.setDecorations(searchDecoration, []);
    } else {
      const todayDate = today();
      const decorations = dates.map((saved, n) => {
        const date = saved ?? todayDate;
        return {
          range: new vscode.Range(n, 0, n, 0),
          hoverMessage: saved ? `${TEXT.changed} ${readable(saved)}` : TEXT.unsaved,
          renderOptions: { before: { contentText: date, color: date === todayDate ? todayColor : undefined } },
        };
      });
      editor.setDecorations(decoration, decorations);
      const hits = matchingLines(doc) || [];
      editor.setDecorations(searchDecoration, hits.map((n) => new vscode.Range(n, 0, n, 0)));
    }
    if (editor === vscode.window.activeTextEditor) updateStatus();
  }

  /** Status bar: the search and, on a matching line, its position («3/17»). */
  function updateStatus() {
    const editor = vscode.window.activeTextEditor;
    const hits = editor && editor.document.uri.scheme === OCTO_SCHEME ? matchingLines(editor.document) : undefined;
    if (!hits) {
      for (const item of statusItems) item.hide();
      return;
    }
    const at = hits.indexOf(editor.selection.active.line);
    status.text = `$(calendar) ${describe(criterion)}: ${at >= 0 ? `${at + 1}/${hits.length}` : SEARCH.lines(hits.length)}`;
    for (const item of statusItems) item.show();
  }

  function paintAll() {
    for (const ed of vscode.window.visibleTextEditors) paint(ed);
    updateStatus();
  }

  /** Active editor if it is an Octo source; otherwise says so and returns undefined. */
  function octoEditor() {
    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === OCTO_SCHEME) return editor;
    vscode.window.showInformationMessage(SEARCH.onlyOcto);
    return undefined;
  }

  /** Whether the source has dates to search; otherwise tells why (and offers to show them). */
  async function datesReady(doc) {
    if (!enabled()) {
      const answer = await vscode.window.showWarningMessage(SEARCH.datesOff, SEARCH.showDates);
      if (answer === SEARCH.showDates) {
        await vscode.workspace.getConfiguration(section).update(setting, true, vscode.ConfigurationTarget.Global);
      }
      return false;
    }
    if (currentDates(doc)) return true;
    const data = cache.get(doc.uri.toString());
    vscode.window.showInformationMessage(data && data.state === 'loading' ? SEARCH.loading : SEARCH.noDates);
    return false;
  }

  /** Puts the cursor at the start of a line and scrolls to it. */
  function goToLine(editor, n) {
    const pos = new vscode.Position(n, 0);
    editor.selection = new vscode.Selection(pos, pos);
    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  /** Quick pick with one item active (createQuickPick, as showQuickPick cannot preselect). */
  function pickOne(items, active, options) {
    return new Promise((resolve) => {
      const qp = vscode.window.createQuickPick();
      Object.assign(qp, options, { items });
      if (active) qp.activeItems = [active];
      let chosen;
      qp.onDidAccept(() => {
        chosen = qp.selectedItems[0];
        qp.hide();
      });
      qp.onDidHide(() => {
        qp.dispose();
        resolve(chosen);
      });
      qp.show();
    });
  }

  function askDate(title, value, after) {
    return vscode.window.showInputBox({
      title,
      prompt: SEARCH.datePrompt,
      value,
      validateInput: (text) => {
        const n = parseDate(text);
        if (!n) return SEARCH.badDate;
        if (after && n < after) return SEARCH.badRange;
        if (n > fullDate(today())) {
          return { message: `${SEARCH.readsAs} ${longDate(n)}. ${SEARCH.future}`, severity: vscode.InputBoxValidationSeverity.Warning };
        }
        return { message: `${SEARCH.readsAs} ${longDate(n)}`, severity: vscode.InputBoxValidationSeverity.Info };
      },
    });
  }

  /** «Search by date»: asks how to compare and the date(s), then goes to the next matching line. */
  async function searchByDate() {
    const editor = octoEditor();
    if (!editor || !(await datesReady(editor.document))) return;
    const ops = ['lt', 'eq', 'gt', 'between'].map((op, i) => ({
      op,
      label: `${i + 1}=${SEARCH[op]}`,
      detail: SEARCH[op + 'Detail'],
    }));
    const last = criterion || { op: 'gt' };
    const picked = await pickOne(ops, ops.find((o) => o.op === last.op), { title: SEARCH.title, placeholder: SEARCH.compare });
    if (!picked) return;
    const todayText = shortDate(fullDate(today()));
    const fromText = await askDate(
      `${SEARCH.title}: ${picked.op === 'between' ? SEARCH.from : `${SEARCH.date} ${OP_SYMBOL[picked.op]}`}`,
      criterion ? shortDate(criterion.from) : todayText,
    );
    if (fromText === undefined) return;
    const from = parseDate(fromText);
    let to;
    if (picked.op === 'between') {
      const toText = await askDate(`${SEARCH.title}: ${SEARCH.to}`, criterion && criterion.to ? shortDate(criterion.to) : todayText, from);
      if (toText === undefined) return;
      to = parseDate(toText);
    }
    criterion = { op: picked.op, from, to };
    await vscode.commands.executeCommand('setContext', `${section}.busquedaFecha`, true);
    paintAll();
    if (vscode.window.activeTextEditor === editor) goTo(1);
  }

  /** Next (1) or previous (-1) matching line from the cursor, wrapping around as the 5250 does. */
  async function goTo(direction) {
    const editor = octoEditor();
    if (!editor) return;
    if (!criterion) return searchByDate();
    const hits = matchingLines(editor.document);
    if (!hits) return void datesReady(editor.document);
    if (!hits.length) return void vscode.window.showInformationMessage(SEARCH.none(describe(criterion)));
    const cursor = editor.selection.active.line;
    let target;
    if (direction > 0) {
      target = hits.find((n) => n > cursor);
    } else {
      for (let i = hits.length - 1; i >= 0 && target === undefined; i--) if (hits[i] < cursor) target = hits[i];
    }
    if (target === undefined) {
      target = direction > 0 ? hits[0] : hits[hits.length - 1];
      vscode.window.setStatusBarMessage(direction > 0 ? SEARCH.wrapTop : SEARCH.wrapBottom, 3000);
    }
    goToLine(editor, target);
  }

  /** List of the matching lines (like «2=All» in the 5250); also changes or clears the search. */
  async function listMatches() {
    const editor = octoEditor();
    if (!editor) return;
    if (!criterion) return searchByDate();
    const doc = editor.document;
    const hits = matchingLines(doc);
    if (!hits) return void datesReady(doc);
    const dates = currentDates(doc);
    const todayDate = today();
    const cursor = editor.selection.active.line;
    const lineItems = hits.map((n) => ({
      label: shortDate(fullDate(dates[n] ?? todayDate)),
      description: `${SEARCH.line} ${n + 1}`,
      detail: doc.lineAt(n).text.trim(),
      line: n,
    }));
    const items = [
      { label: `$(search) ${SEARCH.change}`, action: 'change', alwaysShow: true },
      { label: `$(close) ${SEARCH.clear}`, action: 'clear', alwaysShow: true },
      { label: describe(criterion), kind: vscode.QuickPickItemKind.Separator },
      ...lineItems,
    ];
    const visible = editor.visibleRanges[0];
    const qp = vscode.window.createQuickPick();
    qp.title = `${SEARCH.title}: ${describe(criterion)}`;
    qp.placeholder = hits.length ? SEARCH.listPlaceholder(hits.length) : SEARCH.none(describe(criterion));
    qp.matchOnDescription = true;
    qp.matchOnDetail = true;
    qp.items = items;
    const first = lineItems.find((it) => it.line >= cursor) || lineItems[0];
    if (first) qp.activeItems = [first];
    // Moving through the list shows each line; closing without choosing goes back.
    qp.onDidChangeActive(([it]) => {
      if (it && it.line !== undefined) {
        editor.revealRange(new vscode.Range(it.line, 0, it.line, 0), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
      }
    });
    let chosen;
    qp.onDidAccept(() => {
      chosen = qp.selectedItems[0];
      qp.hide();
    });
    qp.onDidHide(() => {
      qp.dispose();
      if (!chosen) {
        if (visible) editor.revealRange(visible, vscode.TextEditorRevealType.AtTop);
      } else if (chosen.action === 'change') {
        searchByDate();
      } else if (chosen.action === 'clear') {
        clearSearch();
      } else {
        goToLine(editor, chosen.line);
      }
    });
    qp.show();
  }

  async function clearSearch() {
    criterion = null;
    await vscode.commands.executeCommand('setContext', `${section}.busquedaFecha`, false);
    paintAll();
  }

  function paintDocument(doc) {
    for (const ed of vscode.window.visibleTextEditors) if (ed.document === doc) paint(ed);
  }

  function refreshVisible(force = false) {
    for (const ed of vscode.window.visibleTextEditors) {
      if (ed.document.uri.scheme !== OCTO_SCHEME) continue;
      if (enabled()) load(ed.document, force);
      paint(ed);
    }
  }

  function schedule(key, ms, fn) {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      fn();
    }, ms));
  }

  /**
   * After saving, takes the editor content as the new base, without touching the
   * IBM i: Octo writes the member asynchronously on its server, and reading it
   * meanwhile (OVRDBF + SELECT) can lock it and make Octo's save fail. Octo gives
   * changed lines today's date and keeps the rest, which is exactly what is
   * computed here.
   */
  function commitSaved(doc) {
    const key = doc.uri.toString();
    const data = cache.get(key);
    if (!data || data.state !== 'ok' || !data.lines) return;
    const current = linesOf(doc.getText());
    const todayDate = today();
    cache.set(key, { ...data, lines: current, dates: datesFor(data, current).map((d) => d ?? todayDate) });
    paintDocument(doc);
  }

  context.subscriptions.push(
    vscode.window.onDidChangeVisibleTextEditors(() => refreshVisible()),
    // The compare tab (and its title) may arrive after its editors.
    vscode.window.tabGroups.onDidChangeTabs((e) => {
      if ([...e.opened, ...e.changed].some((t) => t.input instanceof vscode.TabInputTextDiff && t.input.modified.scheme === OCTO_SCHEME)) refreshVisible();
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.scheme !== OCTO_SCHEME || !e.contentChanges.length) return;
      schedule('paint:' + e.document.uri.toString(), 250, () => paintDocument(e.document));
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.uri.scheme === OCTO_SCHEME) commitSaved(doc);
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      cache.delete(doc.uri.toString());
      memo.delete(doc.uri.toString());
    }),
    vscode.window.onDidChangeActiveTextEditor(() => updateStatus()),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (criterion && e.textEditor === vscode.window.activeTextEditor) updateStatus();
    }),
    vscode.commands.registerCommand(`${section}.buscarPorFecha`, searchByDate),
    // Same, with a short title for the editor's right-click menu.
    vscode.commands.registerCommand(`${section}.buscarPorFechaMenu`, searchByDate),
    vscode.commands.registerCommand(`${section}.fechaSiguiente`, () => goTo(1)),
    vscode.commands.registerCommand(`${section}.fechaAnterior`, () => goTo(-1)),
    vscode.commands.registerCommand(`${section}.listarPorFecha`, listMatches),
    vscode.commands.registerCommand(`${section}.quitarBusquedaFecha`, clearSearch),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(`${section}.${setting}`)) refreshVisible();
    }),
    vscode.commands.registerCommand(command, async () => {
      const cfg = vscode.workspace.getConfiguration(section);
      const value = !cfg.get(setting, true);
      await cfg.update(setting, value, vscode.ConfigurationTarget.Global);
      vscode.window.setStatusBarMessage(value ? TEXT.on : TEXT.off, 3000);
    }),
    { dispose: () => timers.forEach((t) => clearTimeout(t)) },
  );

  // When Code for IBM i connects (maybe to another system), read the visible sources
  // again. On disconnect the dates already read stay: they are still valid.
  const ext = vscode.extensions.getExtension(CODE4I_ID);
  if (ext) {
    Promise.resolve(ext.isActive ? ext.exports : ext.activate()).then((api) => {
      const instance = api && api.instance;
      if (!instance || typeof instance.subscribe !== 'function') return;
      instance.subscribe(context, 'connected', 'lineDates.connected', () => {
        cache.clear();
        reported.delete('noconn');
        log('Code for IBM i connected: reading the dates again.');
        refreshVisible(true);
      });
    }).catch((e) => log(`Could not hook into Code for IBM i: ${errorText(e)}`));
  }

  refreshVisible();
}

module.exports = { activateLineDates, memberFromUri, nameOnlyFromUri, membersFromTitle, matchLines, parseDate, fullDate, meets };
