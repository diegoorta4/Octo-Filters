'use strict';
/**
 * Line dates (SRCDAT) in the sources Octo opens.
 *
 * Octo opens task sources through its own file system (octofs:), and the
 * source-date gutter of Code for IBM i only works on its own documents
 * (member:). This module fills that gap:
 *   1. Finds library/file/member for an Octo document:
 *      - normal tab:  octofs:/LIBRARY\FILE\MEMBER.TYPE
 *      - compare tab: octofs:/MEMBER.TYPE (name only), resolved from another
 *        open Octo tab of the same member or from Octo's own saved source
 *        identities, only when the match is unique.
 *   2. Reads SRCDAT and SRCDTA of the member through the Code for IBM i
 *      connection (read only: OVRDBF + SELECT + DLTOVR, as Code for IBM i does).
 *   3. Matches member lines to editor lines (line diff): matching lines keep
 *      their date; new or changed lines get today's date.
 *   4. Shows the date before each line ("before" decoration).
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

/** YYMMDD → DD/MM/YY for the hover text. */
function readable(srcdat) {
  return `${srcdat.slice(4, 6)}/${srcdat.slice(2, 4)}/${srcdat.slice(0, 2)}`;
}

const linesOf = (text) => text.split(/\r?\n/).map((l) => l.trimEnd());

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
  context.subscriptions.push(decoration);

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

  /** Resolves a name-only (compare view) Octo document to a member, if unique. */
  function memberFromName(doc) {
    const name = nameOnlyFromUri(doc.uri);
    if (!name) return undefined;
    const mbr = stripType(name);
    // Left side of Octo's compare (MBRCMP.TYPE next to MBR.TYPE): another environment, no member to read.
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
    if (!force && previous) return; // 'noData' is not retried until Code for IBM i connects again
    const conn = connection();
    if (!conn) { // retried on connect or when the editor becomes visible again
      logOnce('noconn', 'Code for IBM i is not connected: no dates until it connects.');
      return;
    }
    const m = memberFromUri(doc.uri) || memberFromName(doc);
    if (!m) {
      if (!nameOnlyFromUri(doc.uri)) logOnce('uri:' + key, `Not a source member, skipped: ${key}`);
      cache.set(key, { state: 'noData' });
      return;
    }
    const label = `${m.lib}/${m.file}(${m.mbr})`;
    cache.set(key, { ...(previous || {}), state: 'loading' });
    try {
      const base = await readMember(conn, m);
      if (doc.isClosed) return; // closed while reading: nothing to keep
      const current = linesOf(doc.getText());
      const matched = datesFor(base, current).filter((d) => d !== null).length;
      if (!doc.isDirty && base.lines.length && matched / Math.max(base.lines.length, current.length) < MIN_MATCH) {
        log(`${label}: the member does not match the editor (${matched} of ${current.length} lines). Connected to another system?`);
        cache.set(key, { state: 'noData' });
      } else {
        cache.set(key, { state: 'ok', ...base });
        log(`${label}: ${base.dates.length} dates read.`);
      }
    } catch (e) {
      if (doc.isClosed) return;
      log(`${label}: could not read the dates: ${errorText(e)}`);
      cache.set(key, { state: 'noData' });
    }
    paintDocument(doc);
  }

  function paint(editor) {
    const doc = editor.document;
    if (doc.uri.scheme !== OCTO_SCHEME) return;
    const data = cache.get(doc.uri.toString());
    if (!enabled() || !data || data.state === 'noData' || !data.lines) {
      editor.setDecorations(decoration, []);
      return;
    }
    const todayDate = today();
    const decorations = datesFor(data, linesOf(doc.getText())).map((saved, n) => {
      const date = saved ?? todayDate;
      return {
        range: new vscode.Range(n, 0, n, 0),
        hoverMessage: saved ? `${TEXT.changed} ${readable(saved)}` : TEXT.unsaved,
        renderOptions: { before: { contentText: date, color: date === todayDate ? todayColor : undefined } },
      };
    });
    editor.setDecorations(decoration, decorations);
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
    cache.set(key, { state: 'ok', lines: current, dates: datesFor(data, current).map((d) => d ?? todayDate) });
    paintDocument(doc);
  }

  context.subscriptions.push(
    vscode.window.onDidChangeVisibleTextEditors(() => refreshVisible()),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.scheme !== OCTO_SCHEME || !e.contentChanges.length) return;
      schedule('paint:' + e.document.uri.toString(), 250, () => paintDocument(e.document));
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.uri.scheme === OCTO_SCHEME) commitSaved(doc);
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => cache.delete(doc.uri.toString())),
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

module.exports = { activateLineDates, memberFromUri, nameOnlyFromUri, matchLines };
