/*
 * Octo – Environment / type highlighting, filtering & grouping
 * ------------------------------------------------------------
 * Works in the Octo work-management webviews on:
 *   A) the "Solutions" list of a task (cards with "Environment: XXX  Type: *PGM.RPGLE")
 *   B) any table with an "Environment" column header
 * For each list:
 *   - every item is coloured by its environment (left bar + tint + coloured value)
 *   - grouped as a tree: environment, then exact Octo type (*PGM.RPGLE...), one line per
 *     solution, with Checkout / Promote / Add to Build Queue buttons on every group header
 *   - toolbar: master switch "Filtros y agrupación" and multi-select filter chips per
 *     environment and per type category
 *   - with the master switch off the list is shown exactly as Octo renders it
 *     (original order, nothing hidden, no group headers)
 *
 * Pure DOM: it only relies on the visible labels ("Environment:", "Type:" ...)
 * and re-applies itself whenever Angular re-renders (MutationObserver).
 */
(function () {
  'use strict';
  if (window.__octoEnvGroups) { return; }
  window.__octoEnvGroups = true;

  // ---- Configuration -------------------------------------------------------
  // window.__octoEnvConfig is written by the "Octo-Filters" VS Code extension
  // from the user's settings; without it the defaults below are used.
  var CFG = window.__octoEnvConfig || {};
  var UNKNOWN_COLOR = '#9ca3af';

  // Environments, in group order. Unknown environments go last, in grey.
  var ENVIRONMENTS = (Array.isArray(CFG.environments) && CFG.environments.length ? CFG.environments : [
    { name: 'PRG',   label: 'Desarrollo', color: '#3b82f6' },
    { name: 'TEST',  label: 'Pruebas',    color: '#a855f7' },
    { name: 'TESTC', label: 'Clon',       color: '#facc15' },
    { name: 'TMP',   label: 'Producción', color: '#f97316', aclarado: 0.15 }
  ]).filter(function (e) { return e && e.name; }).map(function (e) {
    return { name: String(e.name).trim().toUpperCase(), label: e.label || '', color: e.color || UNKNOWN_COLOR, aclarado: e.aclarado };
  });

  // Type categories, in group order. "match" = attributes (RPGLE, DSPF...) or
  // object types (*PGM, *FILE...). Attributes are checked first.
  var OTHER_TYPE = 'Otros';
  var TYPES = (Array.isArray(CFG.types) && CFG.types.length ? CFG.types : [
    { name: 'Pantallas', color: '#22d3ee', match: ['DSPF'] },
    { name: 'Programas', color: '#34d399', match: ['RPGLE', 'SQLRPGLE', 'RPG', 'SQLRPG', 'RPG38', 'CLLE', 'CLP', 'CL', 'CBLLE', 'SQLCBLLE', 'CBL', '*PGM', '*SRVPGM', '*MODULE'] },
    { name: 'Ficheros',  color: '#f472b6', match: ['PF', 'LF', 'PF38', 'LF38', 'TABLE', 'VIEW', 'INDEX', '*FILE'] },
    { name: 'Impresos',  color: '#a3e635', match: ['PRTF'] }
  ]).filter(function (t) { return t && t.name; }).map(function (t) {
    return {
      name: String(t.name).trim(), color: t.color || UNKNOWN_COLOR,
      match: (t.match || []).map(function (m) { return String(m).trim().toUpperCase(); })
    };
  });

  // Applications (App: in the task list), in sort order. Unknown apps go last, alphabetically.
  var APPS = (Array.isArray(CFG.apps) && CFG.apps.length ? CFG.apps : [
    { name: 'ENTCF', label: '', color: '#2dd4bf' },
    { name: 'ENTSF', label: '', color: '#f472b6' }
  ]).filter(function (a) { return a && a.name; }).map(function (a) {
    return { name: String(a.name).trim().toUpperCase(), label: a.label || '', color: a.color || UNKNOWN_COLOR };
  });

  var COLORIZE = CFG.colorize !== false;
  var GROUP_TRANSFER = CFG.groupTransfer !== false;   // Checkout / Promote buttons on Solutions groups
  var COMPACT_CARDS = CFG.compactCards !== false;     // Solutions: one line per source
  var COMPACT_TASKS = CFG.compactTasks !== false;     // Task list: one line per task
  // Shades by level: sub-groups and sources take the colour of their top group, lighter each level.
  var CASCADE = CFG.cascadeColors !== false;
  var SHADE_STEP = 0.3;
  /** Lightening per level for a group / environment: its own «aclarado» (0-1) or the default. */
  function shadeStep(i) {
    var v = i && typeof i.shade === 'number' ? i.shade : NaN;
    return v >= 0 && v <= 1 ? v : SHADE_STEP;
  }
  // Solutions are always grouped by environment and, inside, by exact Octo type (*PGM.RPGLE...).
  var SOL_GROUP = 'env,otype';

  var CARD_ENV_LABELS = ['environment:', 'env:'];   // label before the value, lower case
  var CARD_TYPE_LABELS = ['type:'];
  var CARD_SELECTOR = '[id^="compMedia"]';          // one Solution card in a task
  var TASK_SELECTOR = 'tdoms-task';                 // one task in the Work Management list
  var TASK_APP_LABELS = ['app:'];
  var TASK_PROG_LABELS = ['programmer:'];
  var PROG_COLOR = '#94a3b8';                       // programmer group headers

  function readState(key) {
    try { var s = JSON.parse(localStorage.getItem(key)); return s && typeof s === 'object' ? s : null; } catch (e) { return null; }
  }

  // ---- Views (one per kind of list), each with its own persisted state ------
  // state.enabled: master switch; state.filters[dim]: selected values (empty = all);
  // state.collapsed[path]: folded group.

  // A) Solutions of a task (and tables with an Environment column)
  var SOL = {
    key: 'octoEnvGroups.v1',
    dims: ['env', 'type'],
    dimLabel: { env: 'Entorno', type: 'Tipo' },
    allLabel: 'Todos',
    state: { enabled: CFG.filtersEnabled !== false, groupBy: SOL_GROUP,
             filters: { env: [], type: [] }, collapsed: {}, dedupe: false },
    groupDims: function () { return SOL_GROUP.split(','); },
    sortDims: function () { return []; },              // switch off = original Octo order
    line1: function (l1, bar) {
      l1.appendChild(masterSwitch(this, 'Filtros y agrupación'));
      // Tables (e.g. Components): Octo's «Merge Related Applications» can list a row twice.
      if (bar && bar.dataset.oegTable === '1') { l1.appendChild(dedupeSwitch(this, bar)); }
    },
    extraSig: function (counts, bar) {
      return [bar && bar.dataset.oegTable === '1' ? [this.state.dedupe, bar.dataset.oegDups] : null, bar ? bar.dataset.oegPartial : ''];
    },
    // Octo shows the solutions by pages: say what the numbers count and what filtering reaches.
    extraLines: function (bar) {
      var p = bar.dataset.oegPartial ? JSON.parse(bar.dataset.oegPartial) : null;
      if (!p) { return; }
      var shown = p[0], total = p[1], page = p[2], whole = p[3], loading = p[4];
      var line = document.createElement('div'); line.className = 'oeg-line';
      var note = document.createElement('div'); note.className = 'oeg-note';
      var of = total ? ' (' + shown + ' de ' + total + ')' : '';
      note.textContent = whole
        ? 'Los números son de toda la tarea (' + total + '). Octo la muestra por páginas: al filtrar solo se ve la página '
          + (page || 1) + ' (' + shown + ' elementos).'
        : 'Octo muestra las soluciones por páginas: los números son solo de esta página' + of + '.'
          + (loading ? ' Leyendo el resto…' : '');
      line.appendChild(note);
      bar.appendChild(line);
    }
  };
  (function load(state) {
    var saved = readState(SOL.key);
    if (!saved) { return; }
    if (typeof saved.enabled === 'boolean') { state.enabled = saved.enabled; }
    if (saved.filters && !Array.isArray(saved.filters) && typeof saved.filters === 'object') {
      SOL.dims.forEach(function (d) { if (Array.isArray(saved.filters[d])) { state.filters[d] = saved.filters[d]; } });
    } else if (Array.isArray(saved.filters)) {                                                    // v0.2
      state.filters.env = saved.filters;
    } else if (typeof saved.filter === 'string' && saved.filter !== '*') {                        // v0.1
      state.filters.env = [saved.filter];
    }
    if (saved.collapsed && typeof saved.collapsed === 'object') { state.collapsed = saved.collapsed; }
    if (typeof saved.dedupe === 'boolean') { state.dedupe = saved.dedupe; }
  })(SOL.state);

  // B) Task list (Work Management, left side): sort, filter and group by application
  //    and programmer. Programmers are chosen in a dropdown with ticks (max MAX_PROGRAMMERS).
  var MAX_PROGRAMMERS = Math.max(1, +CFG.maxProgrammers || 5);
  var TASK_GROUP_OPTIONS = [
    ['none', 'Sin agrupar'], ['app', 'App'], ['prog', 'Programador'],
    ['app,prog', 'App y programador'], ['prog,app', 'Programador y app']
  ];
  function validTaskGroup(g) { return TASK_GROUP_OPTIONS.some(function (o) { return o[0] === g; }); }
  // «Ordenar por» of the task list (inside each group when grouped).
  var TASK_SORT_OPTIONS = [
    ['app', 'App y nº de tarea'], ['num-desc', 'Nº de tarea (mayor primero)'], ['num-asc', 'Nº de tarea (menor primero)'],
    ['status', 'Estado'], ['title', 'Título (A-Z)'], ['rdi', 'RDI']
  ];
  function validTaskSort(v) { return TASK_SORT_OPTIONS.some(function (o) { return o[0] === v; }); }
  /** «F6288 - ...» → [6288, 'F6288']; no number → [-1, text]. */
  function taskNumber(title) {
    var m = /^\s*([A-Za-z]*)(\d+)/.exec(title || '');
    return m ? [+m[2], (m[1] + m[2]).toUpperCase()] : [-1, String(title || '').toUpperCase()];
  }
  function cmpTaskNumber(a, b) {
    var x = taskNumber(a.vals.title), y = taskNumber(b.vals.title);
    return (x[0] - y[0]) || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
  }
  /** Order of a character on the IBM i (EBCDIC): blank and symbols, lowercase, uppercase, digits. */
  function ebcdicRank(ch) {
    if (ch >= '0' && ch <= '9') { return 3; }
    if (ch >= 'A' && ch <= 'Z') { return 2; }
    if (ch >= 'a' && ch <= 'z') { return 1; }
    return 0;
  }
  function cmpEbcdic(x, y) {
    for (var i = 0; i < x.length && i < y.length; i++) {
      var a = x.charAt(i), b = y.charAt(i);
      if (a === b) { continue; }
      return (ebcdicRank(a) - ebcdicRank(b)) || (a < b ? -1 : 1);
    }
    return x.length - y.length;
  }
  /** «A8167.5 - ...» → 'A8167.5' (the task code, as RDi lists it). */
  function taskCode(title) { var m = /^\s*(\S+)/.exec(title || ''); return m ? m[1] : ''; }
  var TASKS = {
    key: 'octoFilters.tasks.v1',
    dims: ['app', 'prog'],
    chipDims: ['app'],                                  // 'prog' uses the dropdown instead of chips
    strictDims: ['prog'],                               // selected programmers apply even if absent
    dimLabel: { app: 'App', prog: 'Programador' },
    allLabel: 'Todas',
    state: { enabled: CFG.tasksEnabled !== false,
             groupBy: validTaskGroup(CFG.tasksGroupBy) ? CFG.tasksGroupBy : (CFG.tasksGrouped === true ? 'app' : 'none'),
             sortBy: 'app',
             filters: { app: [], prog: [] }, collapsed: {} },
    groupDims: function () { return this.state.groupBy === 'none' ? [] : this.state.groupBy.split(','); },
    // Not grouped: sorted by app (ENTCF, ENTSF, ...). With programmers selected: all tasks of the
    // first one marked, then the next one..., each by app.
    sortDims: function () {
      var app = this.state.sortBy === 'app' ? ['app'] : [];
      return this.state.filters.prog.length ? ['prog'].concat(app) : app;
    },
    // Order of the tasks themselves (after the group / sort dims). 0: Octo's own order.
    itemCmp: function (a, b) {
      switch (this.state.sortBy) {
        case 'num-desc': return -cmpTaskNumber(a, b);
        case 'num-asc': return cmpTaskNumber(a, b);
        case 'status': return (envInfo(a.vals.st).idx - envInfo(b.vals.st).idx) || (a.vals.st < b.vals.st ? -1 : a.vals.st > b.vals.st ? 1 : 0) || -cmpTaskNumber(a, b);
        case 'rdi': return cmpEbcdic(taskCode(a.vals.title), taskCode(b.vals.title));
        case 'title': return String(a.vals.title).localeCompare(String(b.vals.title), 'es', { sensitivity: 'base' });
        default: return 0;
      }
    },
    line1: function (l1) {
      var self = this;
      l1.appendChild(masterSwitch(this, 'Ordenar y filtrar'));
      if (!this.state.enabled) { return; }
      // «Agrupar por» and «Ordenar por» on their own line, together; each label stays with its list.
      var opts = document.createElement('div'); opts.className = 'oeg-opts';
      var pair = function (text, select) {
        var p = document.createElement('span'); p.className = 'oeg-pair';
        var t = document.createElement('span'); t.textContent = text;
        p.appendChild(t); p.appendChild(select); opts.appendChild(p);
      };
      var sel = document.createElement('select'); sel.className = 'oeg-select';
      TASK_GROUP_OPTIONS.forEach(function (o) {
        var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1];
        if (o[0] === self.state.groupBy) { op.selected = true; }
        sel.appendChild(op);
      });
      sel.addEventListener('click', function (ev) { ev.stopPropagation(); });
      sel.addEventListener('change', function () { self.state.groupBy = sel.value; save(self); schedule(true); });
      pair('Agrupar por:', sel);
      var os = document.createElement('select'); os.className = 'oeg-select';
      TASK_SORT_OPTIONS.forEach(function (o) {
        var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1];
        if (o[0] === self.state.sortBy) { op.selected = true; }
        os.appendChild(op);
      });
      os.addEventListener('click', function (ev) { ev.stopPropagation(); });
      os.addEventListener('change', function () {
        self.state.sortBy = os.value;
        try { localStorage.setItem('octoFilters.tasks.sort', os.value); } catch (e) { /* ignore */ }
        save(self); schedule(true);
      });
      pair('Ordenar por:', os);
      // «Títulos finos»: only with an RDi Colors theme, where it applies.
      if (RDI_THEME) {
        var tl = document.createElement('label'); tl.className = 'oeg-pair oeg-thin-opt';
        tl.title = 'Con los temas de IBM i: RDi Colors: títulos de Octo sin negrita ni sombra (en todas las ventanas de Octo)';
        var tc = document.createElement('input'); tc.type = 'checkbox'; tc.checked = THIN_TITLES;
        tc.addEventListener('click', function (ev) { ev.stopPropagation(); });
        tc.addEventListener('change', function () { setThinTitles(tc.checked); });
        tl.appendChild(tc); tl.appendChild(document.createTextNode('Títulos finos'));
        opts.appendChild(tl);
      }
      l1.appendChild(opts);
    },
    extraSig: function (counts) {
      return [this.state.filters.prog, programmerOptions(counts), dd.open, dd.pending, RDI_THEME, THIN_TITLES,
        SRC.q, SRC.status, SRC.msg, SRC.more, Object.keys(SRC.keys).length];
    },
    extraLines: function (bar, counts) {
      bar.appendChild(programmerLine(this, counts));
      if (TASK_TREE) { bar.appendChild(sourceLine()); }
    }
  };
  // «Fuente:» search: the tasks that have a source whose name contains a text (asked to the server,
  // table OMEROV1). keys: "APP|TASK" of those tasks; missing: the ones not in Octo's list.
  var SRC = { q: '', input: '', status: '', msg: '', more: false, keys: {}, missing: [], focus: false, seq: 0 };
  // Task list state is NOT restored: every start / reload begins as when first opened
  // (default settings, no filters, Octo's programmer dropdown on Current). Only «Ordenar por» is kept.
  try { var savedSort = localStorage.getItem('octoFilters.tasks.sort'); if (validTaskSort(savedSort)) { TASKS.state.sortBy = savedSort; } } catch (e) { /* ignore */ }

  function save(view) { try { localStorage.setItem(view.key, JSON.stringify(view.state)); } catch (e) { /* ignore */ } }

  function masterSwitch(view, text) {
    var master = document.createElement('label'); master.className = 'oeg-master';
    master.title = 'Desmarcado: la lista se ve tal cual la muestra Octo';
    var mcb = document.createElement('input'); mcb.type = 'checkbox'; mcb.checked = !!view.state.enabled;
    mcb.addEventListener('click', function (ev) { ev.stopPropagation(); });
    mcb.addEventListener('change', function () {
      view.state.enabled = mcb.checked; save(view); schedule(true);
      if (view === TASKS && TASKS.state.filters.prog.length) { reloadOctoTasks(); }   // filter on/off in Octo's load
    });
    master.appendChild(mcb); master.appendChild(document.createTextNode(text));
    return master;
  }
  /** «Ocultar duplicados» of a table: rows equal in every column are shown once. */
  function dedupeSwitch(view, bar) {
    var lab = document.createElement('label'); lab.className = 'oeg-master oeg-dedupe';
    lab.title = 'Oculta las filas repetidas (iguales en todas las columnas), p. ej. con «Merge Related Applications» de Octo';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!view.state.dedupe;
    cb.addEventListener('click', function (ev) { ev.stopPropagation(); });
    cb.addEventListener('change', function () { view.state.dedupe = cb.checked; save(view); schedule(true); });
    var n = +bar.dataset.oegDups || 0;
    lab.appendChild(cb);
    lab.appendChild(document.createTextNode('Ocultar duplicados' + (n ? ' (' + n + ')' : '')));
    return lab;
  }

  function envInfo(name) {
    for (var i = 0; i < ENVIRONMENTS.length; i++) {
      if (ENVIRONMENTS[i].name === name) { return { idx: i, color: ENVIRONMENTS[i].color, label: ENVIRONMENTS[i].label, shade: ENVIRONMENTS[i].aclarado }; }
    }
    return { idx: ENVIRONMENTS.length, color: UNKNOWN_COLOR, label: '' };
  }
  function typeInfo(name) {
    for (var i = 0; i < TYPES.length; i++) {
      if (TYPES[i].name === name) { return { idx: i, color: TYPES[i].color, label: '' }; }
    }
    return { idx: TYPES.length, color: UNKNOWN_COLOR, label: '' };
  }
  function appInfo(name) {
    for (var i = 0; i < APPS.length; i++) {
      if (APPS[i].name === name) { return { idx: i, color: APPS[i].color, label: APPS[i].label }; }
    }
    return { idx: APPS.length, color: UNKNOWN_COLOR, label: '' };
  }
  function info(dim, value) {
    if (dim === 'prog') {
      // Programmers: the ones selected first, in the order they were marked; the rest alphabetical.
      var p = TASKS.state.filters.prog.indexOf(value);
      return { idx: p < 0 ? MAX_PROGRAMMERS + 1 : p, color: PROG_COLOR, label: '' };
    }
    if (dim === 'otype') {
      // Exact Octo type (*PGM.RPGLE...): ordered and coloured by its category, then alphabetical.
      var ti = typeInfo(classifyType(value));
      return { idx: ti.idx, color: ti.color, label: '' };
    }
    return dim === 'env' ? envInfo(value) : dim === 'app' ? appInfo(value) : typeInfo(value);
  }
  /** "*pgm . rpgle" -> "*PGM.RPGLE"; empty -> "(sin type)". */
  function exactType(raw) {
    return norm(raw).toUpperCase().replace(/\s+/g, '') || '(sin type)';
  }
  function caption(dim, value, sep) {
    var i = info(dim, value);
    return value + (i.label ? sep + i.label : '');
  }

  /** "*PGM.RPGLE" -> "Programas"; "*FILE" -> "Ficheros"; unknown -> "Otros". */
  function classifyType(raw) {
    var t = norm(raw).toUpperCase().replace(/\s+/g, '');
    if (!t) { return OTHER_TYPE; }
    var parts = t.split('.');
    var obj = parts[0];
    var attr = parts.length > 1 ? parts[parts.length - 1] : '';
    var i;
    if (attr) {
      for (i = 0; i < TYPES.length; i++) { if (TYPES[i].match.indexOf(attr) >= 0) { return TYPES[i].name; } }
    }
    for (i = 0; i < TYPES.length; i++) { if (TYPES[i].match.indexOf(obj) >= 0) { return TYPES[i].name; } }
    return OTHER_TYPE;
  }

  function norm(t) { return (t || '').replace(/ /g, ' ').trim(); }

  // ---- Styles --------------------------------------------------------------
  // Text of toolbar and group headers: fixed colour from the settings, or
  // automatic (black on light backgrounds, white on dark ones), see applyTheme().
  var FIXED_FG = CFG.textColor && String(CFG.textColor).toLowerCase() !== 'auto' ? CFG.textColor : null;
  var FG = 'var(--oeg-fg,#ffffff)';
  var TINT = 'linear-gradient(color-mix(in srgb,var(--oeg-c) 10%,transparent),color-mix(in srgb,var(--oeg-c) 10%,transparent))';
  var css = [
    // table rows
    'tr.oeg-item > td:first-child{box-shadow:inset 4px 0 0 var(--oeg-c);}',
    'tr.oeg-item{background-image:' + TINT + ';}',
    // solution cards
    '.oeg-card{box-shadow:inset 5px 0 0 var(--oeg-c) !important;background-image:' + TINT + ' !important;padding-left:6px;}',
    // Compact Solutions card: one line «name  LIBRARY  (warning icons)». The Environment / Status /
    // Type line is hidden (environment and type are already the group headers).
    '.oeg-details-off{display:none !important;}',
    // Compact task line: «F1234 - title  PRG  ZPROG»
    '.oeg-tinfo{margin-left:8px;white-space:nowrap;}',
    '.oeg-tinfo .oeg-envval,.oeg-tinfo span{font-weight:inherit !important;font-size:inherit !important;font-family:inherit !important;}',
    '.oeg-tinfo .oeg-tprog,.oeg-tinfo .oeg-tbr{color:inherit !important;}',
    '.oeg-ticon{margin-left:6px;cursor:pointer;color:inherit;}',
    // Sources tree of a task (as in RDi): plain, in the text colour of the list.
    '.oeg-tt{display:inline-block;width:14px;margin-right:2px;cursor:pointer;user-select:none;}',
    '.oeg-tree{margin:2px 0 6px 16px;font-size:12px;line-height:1.55;cursor:default;}',
    '.oeg-tree-grp{cursor:pointer;user-select:none;white-space:nowrap;}',
    '.oeg-tree-src{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;border-radius:3px;}',
    '.oeg-tree-src:hover{background:rgba(128,128,128,.18);}',
    '.oeg-tree-src.oeg-tree-opening{background:rgba(128,128,128,.32);}',
    '.oeg-tree-src.oeg-tree-hit{font-weight:700;text-decoration:underline;text-underline-offset:2px;}',
    '.oeg-src-line{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}',
    '.oeg-src-input{width:170px;font-size:12px;padding:1px 6px;border-radius:3px;' +
      'background:var(--vscode-input-background,transparent);color:var(--vscode-input-foreground,inherit);' +
      'border:1px solid var(--vscode-input-border,rgba(128,128,128,.5));}',
    '.oeg-src-input:focus{outline:1px solid var(--vscode-focusBorder,#007fd4);}',
    '.oeg-src-btn{background:none;border:none;color:inherit;cursor:pointer;padding:0 4px;font-size:12px;}',
    '.oeg-tree-menu{position:fixed;z-index:100000;min-width:210px;padding:4px 0;font-size:12px;border-radius:5px;' +
      'background:var(--vscode-menu-background,#fff);color:var(--vscode-menu-foreground,#222);' +
      'border:1px solid var(--vscode-menu-border,rgba(128,128,128,.35));box-shadow:0 2px 8px rgba(0,0,0,.3);user-select:none;}',
    '.oeg-tree-menu-head{padding:3px 12px 5px;opacity:.7;font-weight:600;white-space:nowrap;}',
    '.oeg-tree-menu-item{display:flex;align-items:center;gap:8px;padding:4px 12px;cursor:pointer;white-space:nowrap;}',
    '.oeg-tree-menu-item i{width:14px;text-align:center;}',
    '.oeg-tree-menu-item:hover{background:var(--vscode-menu-selectionBackground,rgba(128,128,128,.25));color:var(--vscode-menu-selectionForeground,inherit);}',
    '.oeg-tree-menu-item.oeg-off{opacity:.45;cursor:default;}',
    '.oeg-tree-menu-item.oeg-off:hover{background:none;color:inherit;}',
    '.oeg-tree-menu-item.oeg-has-sub{position:relative;}',
    '.oeg-tree-menu-arrow{margin-left:auto;padding-left:14px;}',
    '.oeg-tree-menu.oeg-tree-sub{display:none;position:absolute;left:100%;top:-5px;min-width:170px;}',
    '.oeg-tree-menu.oeg-tree-sub.oeg-sub-left{left:auto;right:100%;}',
    '.oeg-has-sub:hover > .oeg-tree-sub{display:block;}',
    '.oeg-tree-menu-sep{height:1px;margin:4px 0;background:var(--vscode-menu-separatorBackground,rgba(128,128,128,.3));}',
    '.oeg-tree-toast{position:fixed;z-index:100001;max-width:310px;padding:6px 10px;font-size:12px;border-radius:4px;' +
      'background:var(--vscode-notifications-background,#333);color:var(--vscode-notifications-foreground,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);}',
    '.oeg-tree-msg{font-style:italic;}',
    '.oeg-loc{margin-left:8px;margin-right:6px;white-space:nowrap;}',
    '.oeg-loc-up .oeg-loc{display:none !important;}',
    // locked source: status and padlock on the name line
    '.oeg-lock{margin-left:6px;margin-right:6px;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;}',
    '.oeg-lock-btn{cursor:pointer;}',
    '.oeg-lock-btn:hover,.oeg-lock-btn:hover *{color:#e806f0 !important;}',
    '.oeg-gloc{margin-left:10px;font-weight:normal;opacity:.85;white-space:nowrap;}',
    // environment value
    '.oeg-envval{color:var(--oeg-c) !important;font-weight:700 !important;}',
    // Light theme: coloured text (environment / App value) a bit darker, to read well on white.
    'body.oeg-light .oeg-envval{color:color-mix(in srgb,var(--oeg-c) 70%,#000) !important;}',
    // Light theme with a dark editor (see applyDarkEditor): dark text everywhere, white page in tabs.
    'html.oeg-dk-text body{color:var(--vscode-foreground) !important;}',
    'html.oeg-dk-bg,html.oeg-dk-bg body{background-color:#ffffff !important;}',
    // «Títulos finos» with an RDi Colors theme (see applyThinTitles): without Octo's "engraved" shadow,
    // and task titles in the Work Management list with the weight of the sources of a task (the line
    // under the title copies it: processTasks).
    'html.oeg-thin .engraved{text-shadow:none !important;}',
    'html.oeg-thin ' + TASK_SELECTOR + ' a,html.oeg-thin ' + TASK_SELECTOR + ' a *{font-weight:normal !important;}',
    '.oeg-hidden{display:none !important;}',
    '.oeg-dup{display:none !important;}',                 // repeated table row («Ocultar duplicados»)
    '.oeg-bq-th{cursor:pointer;user-select:none;white-space:nowrap;}',   // Build Queue: sortable headers
    '.oeg-bq-th:hover{text-decoration:underline;}',
    '.oeg-bq-ind{margin-left:4px;font-size:9px;opacity:.85;}',
    '.oeg-dedupe{margin-left:14px;}',
    // group headers
    '.oeg-group{cursor:pointer;user-select:none;font-weight:600;font-size:12px;color:' + FG + ' !important;}',
    'tr.oeg-group > td,div.oeg-group{padding:4px 8px !important;border-top:2px solid var(--oeg-c) !important;',
    '  background:color-mix(in srgb,var(--oeg-c) 24%,transparent) !important;}',
    'div.oeg-group{margin-top:6px;}',
    'div.oeg-group.oeg-l1{margin-top:2px;margin-left:18px;border-top-width:1px !important;background:color-mix(in srgb,var(--oeg-c) 14%,transparent) !important;}',
    // Solutions inside the tree: one step further right than the type header (18px).
    '.oeg-nested{margin-left:36px !important;}',
    'tr.oeg-group.oeg-l1 > td{padding-left:26px !important;border-top-width:1px !important;background:color-mix(in srgb,var(--oeg-c) 14%,transparent) !important;}',
    '.oeg-caret{display:inline-block;width:14px;transition:transform .15s;}',
    '.oeg-group.oeg-collapsed .oeg-caret{transform:rotate(-90deg);}',
    // group Checkout / Promote buttons (Solutions)
    '.oeg-gact{float:right;display:inline-flex;gap:4px;}',
    '.oeg-gbtn{border:1px solid var(--oeg-c,#888);background:transparent;color:' + FG + ' !important;border-radius:10px;padding:0 8px;font-size:11px;font-weight:600;cursor:pointer;line-height:16px;}',
    '.oeg-gbtn:hover{background:var(--oeg-c,#888);color:var(--oeg-on-fg,#fff) !important;}',
    '.oeg-gbtn:disabled{opacity:.5;cursor:wait;}',
    '.oeg-gbtn i{margin-right:4px;font-size:10px;}',
    // While a group button drives Octo's «Actions» menu, the menu is invisible (it still gets the clicks).
    'body.oeg-menu-silent .octo-context-menu-panel,body.oeg-menu-silent .mat-mdc-menu-panel,' +
    'body.oeg-menu-silent .cdk-overlay-backdrop{opacity:0 !important;transition:none !important;animation:none !important;}',
    // group button waiting for its confirmation click
    '.oeg-gbtn.oeg-armed{background:var(--oeg-c,#888);color:var(--oeg-on-fg,#fff) !important;outline:2px solid ' + FG + ';}',
    // «Add to Build Queue» icon of one solution, after Octo's icons on the name line
    // It is a copy of the holder of Octo's last icon (same look); only a pointer and the click flash are ours.
    '.oeg-bq1{cursor:pointer !important;}',
    'span.oeg-bq1:not([class*=" "]){margin-left:4px;}',
    // Same hover as Octo's icon buttons (.btn-link:hover in Octo: #e806f0), also over our inline icon colour.
    '.oeg-bq1:hover,.oeg-bq1:hover i,.oeg-bq1:hover svg{color:#e806f0 !important;}',
    '.oeg-bq1.oeg-armed,.oeg-bq1.oeg-armed i,.oeg-bq1.oeg-armed svg{color:var(--oeg-c,#888) !important;}',
    // Octo's «Select All / Actions» row is sticky without a background: it painted over our bar.
    '[id^="solutionsContainer"] [id^="header-row"]{background-color:var(--vscode-editor-background,#1e1e1e) !important;}',
    '.oeg-toast{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100000;background:#333;color:#fff;border:1px solid #888;border-radius:6px;padding:6px 12px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.4);}',
    // toolbar
    '.oeg-bar{display:flex;flex-direction:column;gap:4px;margin:4px 0 6px;font-size:12px;color:' + FG + ' !important;}',
    '.oeg-line{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}',
    '.oeg-bar label,.oeg-bar span{color:' + FG + ' !important;}',
    '.oeg-dim{min-width:52px;opacity:.85;}',
    '.oeg-master{display:flex;align-items:center;gap:4px;cursor:pointer;font-weight:600;}',
    '.oeg-opts{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;flex-basis:100%;width:100%;}',
    '.oeg-pair{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}',
    '.oeg-pair .oeg-select{width:auto;max-width:100%;}',
    '.oeg-thin-opt{cursor:pointer;}',
    '.oeg-select{background:var(--oeg-sel-bg,#2b2b2b);color:' + FG + ';border:1px solid var(--oeg-sel-bd,#555);border-radius:4px;font-size:12px;padding:0 4px;}',
    '.oeg-chip{border:1px solid var(--oeg-c,#888);background:transparent;color:' + FG + ' !important;border-radius:12px;padding:1px 9px;cursor:pointer;font-size:12px;}',
    // active chip: text black or white depending on the chip colour
    '.oeg-chip.oeg-on{background:var(--oeg-c,#888);color:var(--oeg-on-fg,#fff) !important;}',
    '.oeg-chip.oeg-on span{color:var(--oeg-on-fg,#fff) !important;}',
    '.oeg-chip .oeg-n{opacity:.8;margin-left:4px;}',
    // programmer dropdown
    '.oeg-dd-btn{cursor:pointer;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 6px;}',
    '.oeg-dd-panel{flex-basis:100%;margin-top:2px;background:var(--oeg-sel-bg,#2b2b2b);border:1px solid var(--oeg-sel-bd,#555);border-radius:4px;padding:4px;}',
    '.oeg-dd-search{width:100%;box-sizing:border-box;margin-bottom:4px;background:transparent;color:' + FG + ';border:1px solid var(--oeg-sel-bd,#555);border-radius:3px;font-size:12px;padding:1px 4px;}',
    '.oeg-dd-list{max-height:200px;overflow-y:auto;}',
    '.oeg-dd-item{display:flex;align-items:center;gap:6px;padding:1px 2px;cursor:pointer;white-space:nowrap;}',
    '.oeg-dd-item.oeg-dis{opacity:.45;cursor:default;}',
    '.oeg-dd-item .oeg-n{opacity:.7;}',
    '.oeg-dd-top{display:flex;align-items:center;gap:6px;margin-bottom:4px;}',
    '.oeg-dd-top .oeg-dd-search{flex:1 1 auto;width:auto;min-width:0;margin-bottom:0;}',
    '.oeg-dd-top .oeg-dd-go{flex:0 0 auto;}',
    '.oeg-dd-foot{display:flex;justify-content:space-between;margin-top:4px;font-size:11px;opacity:.85;}',
    '.oeg-dd-foot a{color:' + FG + ' !important;}',
    '.oeg-note{flex-basis:100%;font-size:11px;font-style:italic;opacity:.8;}',    // All pages of the task list loaded into one (see patcher.js): Octo's pager is useless.
    'body.oeg-all-loaded pagination{display:none !important;}',
    // Tree palette «tema» (octoFilters.arbolPaleta): soft tones with a dark theme and the same tones,
    // darker, with a light one. VS Code switches the body class, so it follows a theme change at once.
    'body{--oeg-tree-tarea:#7DD3FC;--oeg-tree-entorno:#FDBA74;--oeg-tree-tipo:#C4B5FD;--oeg-tree-miembro:#CBD5E1;}',
    'body.vscode-light,body.vscode-high-contrast-light{--oeg-tree-tarea:#0369A1;--oeg-tree-entorno:#C2410C;--oeg-tree-tipo:#6D28D9;--oeg-tree-miembro:#475569;}'
  ].join('\n');

  function addStyles() {
    if (document.getElementById('oeg-style')) { return; }
    var st = document.createElement('style');
    st.id = 'oeg-style';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // ---- Filters -------------------------------------------------------------
  // Selected values of a dimension that exist in this list; empty = show all.
  function activeFilters(view, dim, counts) {
    return view.state.filters[dim].filter(function (f) { return counts[dim][f]; });
  }
  // skipDim: ignore that dimension's own filter (for the counts shown on its chips).
  function passes(view, it, counts, skipDim) {
    // «Fuente:» search: only the tasks that have that source.
    if (view === TASKS && SRC.status === 'ok' && !SRC.keys[it.vals.app + '|' + it.vals.fix]) { return false; }
    return view.dims.every(function (d) {
      if (d === skipDim) { return true; }
      // Strict dims (programmers): the selection applies even if a selected value has no items here.
      var a = (view.strictDims || []).indexOf(d) >= 0 ? view.state.filters[d] : activeFilters(view, d, counts);
      return a.length === 0 || a.indexOf(it.vals[d]) >= 0;
    });
  }
  function sortedValues(dim, counts) {
    return Object.keys(counts[dim]).sort(function (a, b) {
      return info(dim, a).idx - info(dim, b).idx || a.localeCompare(b);
    });
  }

  // ---- Toolbar -------------------------------------------------------------
  function buildBar(view, bar, counts, total, facet) {
    var state = view.state;
    var act = {};
    view.dims.forEach(function (d) { act[d] = activeFilters(view, d, counts); });
    var sig = JSON.stringify([counts, total, facet, act, state.groupBy, state.sortBy, state.enabled, view.extraSig ? view.extraSig(counts, bar) : null]);
    if (bar.dataset.sig === sig) { return; }
    bar.dataset.sig = sig;
    bar.textContent = '';

    // Line 1: master switch + grouping options (per view)
    var l1 = document.createElement('div'); l1.className = 'oeg-line';
    view.line1(l1, bar);
    bar.appendChild(l1);
    if (!state.enabled) { return; }

    // Next lines: filter chips per dimension
    (view.chipDims || view.dims).forEach(function (dim) {
      var line = document.createElement('div'); line.className = 'oeg-line';
      var lbl = document.createElement('span'); lbl.className = 'oeg-dim'; lbl.textContent = view.dimLabel[dim] + ':';
      line.appendChild(lbl);

      function chip(key, text, n, color) {
        var on = key === '*' ? act[dim].length === 0 : act[dim].indexOf(key) >= 0;
        var c = document.createElement('button');
        c.type = 'button';
        c.className = 'oeg-chip' + (on ? ' oeg-on' : '');
        c.style.setProperty('--oeg-c', color);
        c.style.setProperty('--oeg-on-fg', textOn(color));
        c.title = key === '*' ? 'Sin filtro de ' + view.dimLabel[dim].toLowerCase()
          : (on ? 'Quitar ' + key + ' de la selección' : 'Añadir ' + key + ' a la selección');
        c.appendChild(document.createTextNode(text));
        var s = document.createElement('span'); s.className = 'oeg-n'; s.textContent = '(' + n + ')';
        c.appendChild(s);
        c.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (key === '*') {
            state.filters[dim] = [];
          } else {
            var next = activeFilters(view, dim, counts);
            var i = next.indexOf(key);
            if (i >= 0) { next.splice(i, 1); } else { next.push(key); }
            // Every value selected = same as "Todos".
            state.filters[dim] = next.length === Object.keys(counts[dim]).length ? [] : next;
          }
          save(view); schedule(true);
        });
        line.appendChild(c);
      }

      // Numbers: items that pass the other filters (e.g. App counts only the selected programmers' tasks).
      chip('*', view.allLabel, facet.total[dim], '#6b7280');
      sortedValues(dim, counts).forEach(function (v) {
        chip(v, caption(dim, v, ' · '), facet.n[dim][v] || 0, info(dim, v).color);
      });
      bar.appendChild(line);
    });
    if (view.extraLines) { view.extraLines(bar, counts); }
    restoreScroll(bar);
  }

  // ---- Programmer dropdown (task list) -------------------------------------
  // Open state and search text live in memory only (not persisted).
  // scroll: position of the list, kept when the panel is rebuilt after ticking a name.
  // pending: programmers ticked in the open panel, not applied yet. They are applied when the
  // panel closes (Filtrar, click outside, the dropdown button) and discarded with Escape, so
  // Octo loads once for several programmers instead of once per tick.
  var dd = { open: false, search: '', scroll: 0, pending: null };

  function setOpen(open, discard) {
    if (dd.open === open) { return; }
    dd.open = open;
    if (open) {
      dd.pending = TASKS.state.filters.prog.slice();
    } else {
      var pending = dd.pending;
      dd.pending = null;
      dd.scroll = 0;
      if (!discard && pending) { applyProgrammers(pending); }
    }
    schedule(true);
  }

  /** Applies a new programmer selection (from the panel or «Quitar filtro»). */
  function applyProgrammers(next) {
    var state = TASKS.state;
    if (next.join('\n') === state.filters.prog.join('\n')) { return; }
    // First programmer marked: group by programmer (unless the grouping already uses it).
    // It can be changed afterwards in «Agrupar por».
    if (!state.filters.prog.length && next.length && state.groupBy.split(',').indexOf('prog') < 0) {
      state.groupBy = 'prog';
    }
    state.filters.prog = next.slice();
    userTouched = true;
    save(TASKS); schedule(true); afterProgChange();
  }

  // Octo's own programmer dropdown (3rd of Application / Open / Programmer): only read, to
  // offer the same names. Ours is independent (several programmers at once).
  var OCTO_PROG_TITLES = ['Programmer', 'Current', 'Unassigned'];

  function octoProgrammerDropdown(taskProgs) {
    var lists = Array.prototype.filter.call(document.querySelectorAll('ul'), function (ul) {
      if (ul.closest('.oeg-bar')) { return false; }
      var hasAll = Array.prototype.some.call(ul.querySelectorAll('button'), function (b) { return norm(b.textContent) === 'All'; });
      return hasAll && ul.querySelector('li a');
    });
    var best = null, bestScore = -1;
    lists.forEach(function (ul, i) {
      var links = Array.prototype.filter.call(ul.querySelectorAll('li a'), function (a) { var n = norm(a.textContent); return n && n !== 'All'; });
      var names = links.map(function (a) { return norm(a.textContent); });
      var toggle = ul.parentElement ? Array.prototype.filter.call(ul.parentElement.children, function (c) {
        return c !== ul && (c.tagName === 'BUTTON' || c.tagName === 'A');
      })[0] : null;
      var title = toggle ? norm(toggle.textContent) : '';
      var score = names.filter(function (n) { return taskProgs[n]; }).length +
        (names.indexOf('Current') >= 0 || title === 'Programmer' ? 100 : 0);
      // Prefer the list that looks like the programmer one; on a tie, the third dropdown.
      if (score > bestScore || (score === bestScore && i === 2)) {
        bestScore = score;
        best = { ul: ul, links: links, names: names, toggle: toggle, title: title,
                 allBtn: Array.prototype.filter.call(ul.querySelectorAll('button'), function (b) { return norm(b.textContent) === 'All'; })[0] };
      }
    });
    return best;
  }
  function octoProgrammerNames(taskProgs) {
    var d = octoProgrammerDropdown(taskProgs);
    return d ? d.names.filter(function (n) { return OCTO_PROG_TITLES.indexOf(n) < 0; }) : [];
  }


  // ---- All pages for the selected programmers (with the patch in Octo's main.js) ----
  // Octo shows 50 tasks per page and each task it draws makes its own requests to the
  // server, so drawing every task at once would freeze it. Octo's patched fetchTasks calls
  // window.__octoTaskFilter(): with programmers selected it gets a filter, loads every page
  // and keeps (and draws) only their tasks. With none, Octo works as usual.
  var LOAD_ALL = CFG.tasksLoadAll !== false;
  window.__octoTaskFilter = function () {
    var sel = TASKS.state.enabled ? TASKS.state.filters.prog.slice() : [];
    // «Fuente:» search: only the tasks found, of every programmer.
    var keys = SRC.status === 'ok' ? SRC.keys : null;
    if (!LOAD_ALL || (!sel.length && !keys)) { return null; }
    return function (rec) {
      if (keys) {
        var k = '';
        try { k = norm(String(rec.getApplicationCode() || '')).toUpperCase() + '|' + norm(String(rec.getFixNumber() || '')); } catch (e) { return true; }
        if (!keys[k]) { return false; }
        if (!sel.length) { return true; }
      }
      var p = '';
      try { p = norm(String(rec && rec.getProgrammer ? rec.getProgrammer() || '' : '')); } catch (e) { return true; }
      return sel.indexOf(p) >= 0 || (!p && sel.indexOf('(sin programador)') >= 0);
    };
  };

  /** Asks Octo to load the task list again (its own search button), a moment after the last change. */
  var reloadTimer = null, reloadTries = 0;
  function reloadOctoTasks(force, delay) {
    if (!LOAD_ALL && !force) { return; }
    if (reloadTimer) { clearTimeout(reloadTimer); }
    reloadTries = 0;
    reloadTimer = setTimeout(function tryReload() {
      reloadTimer = null;
      var btns = Array.prototype.filter.call(document.querySelectorAll('search-box button'), function (b) {
        return b.classList.contains('search-btn');
      });
      var btn = btns.filter(function (b) { return b.querySelector('.fa-magnifying-glass'); })[0] || btns[0];
      if (!btn) { return; }
      if (btn.disabled) {                      // Octo still loading: try again shortly
        if (++reloadTries < 20) { reloadTimer = setTimeout(tryReload, 500); }
        return;
      }
      btn.click();
    }, delay || 700);
  }
  function cancelReload() { if (reloadTimer) { clearTimeout(reloadTimer); reloadTimer = null; } }

  /** Octo's programmer dropdown, only if it really is that one (it has "Current" / "Unassigned"). */
  function octoProgDD() {
    var d = octoProgrammerDropdown({});
    return d && (d.names.indexOf('Current') >= 0 || d.names.indexOf('Unassigned') >= 0) ? d : null;
  }
  /**
   * Puts Octo's programmer dropdown on 'All' or on 'Current' (as if the user picked it there;
   * Octo then reloads the list by itself). Returns true if it clicked something.
   */
  function setOctoProgrammer(target) {
    var d = octoProgDD();
    if (!d) { return false; }
    if (target === 'All') {
      if (d.title === 'Programmer' || !d.allBtn) { return false; }   // "Programmer" = All
      d.allBtn.click();
      return true;
    }
    if (d.title === target) { return false; }
    var a = d.links.filter(function (x) { return norm(x.textContent) === target; })[0];
    if (!a) { return false; }
    a.click();
    return true;
  }
  /**
   * After ticking / clearing programmers in our dropdown: with programmers, Octo's own goes to
   * All (otherwise it would only send one programmer's tasks); with none, back to Current.
   * If Octo's dropdown changes it reloads by itself; if not, we ask it to reload.
   */
  function afterProgChange() {
    if (setOctoProgrammer(TASKS.state.filters.prog.length ? 'All' : 'Current')) { cancelReload(); }
    else { reloadOctoTasks(); }
  }
  // On start Octo's programmer dropdown goes to Current. Octo is still loading then (its own
  // saved filters, programmers list, first fetch) and may put its value back, so keep at it
  // for a while (one click every 2 s at most), until it shows Current or the user touches a
  // filter (ours or Octo's).
  // The start-up phase lasts START_MS from the moment Octo's dropdown appears.
  var START_MS = 30000, startUntil = 0, lastStartClick = 0, userTouched = false, startReloads = 0, lastStartReload = 0;
  function inStartPhase() {
    if (userTouched) { return false; }
    if (!startUntil) { if (!octoProgDD()) { return true; } startUntil = Date.now() + START_MS; }
    return Date.now() <= startUntil;
  }
  function startOctoProgrammer() {
    if (!inStartPhase()) { return; }
    var d = octoProgDD();
    if (!d || d.title === 'Current') { return; }
    if (Date.now() - lastStartClick < 2000) { return; }
    lastStartClick = Date.now();
    if (setOctoProgrammer('Current')) { startClickedAt = Date.now(); }
    setTimeout(function () { schedule(true); }, 2100);   // check again even if nothing repaints
    setTimeout(function () { schedule(true); }, 3600);   // ... and for the reload after our click
  }
  // We changed Octo's dropdown at start (it had All or a programmer, e.g. ZBORJA): the request Octo
  // made with that old value may arrive after ours and paint its tasks under "Current". Ask Octo
  // for the list once more when things have settled.
  var startClickedAt = 0, afterClickReloaded = false;
  /**
   * At start Octo may show "Current" but paint the tasks of its first request, made with All
   * (its saved filter is restored while that request is running). With Current every task is
   * of one programmer: tasks of several programmers mean stale data, so reload (at most 3 times).
   */
  function checkStartTasks(progs) {
    // reloadTimer: one already waiting; 6 s: give Octo time to load before judging again.
    if (!inStartPhase() || startReloads >= 3 || reloadTimer || Date.now() - lastStartReload < 6000) { return; }
    var d = octoProgDD();
    if (!d || d.title !== 'Current') { return; }
    if (startClickedAt && !afterClickReloaded) {
      if (Date.now() - startClickedAt < 3000) { return; }
      afterClickReloaded = true;
      startReloads++;
      lastStartReload = Date.now();
      reloadOctoTasks(true, 300);
      return;
    }
    var distinct = Object.keys(progs).filter(function (p) { return p !== '(sin programador)' && p !== 'Unassigned'; });
    if (distinct.length < 2) { return; }
    startReloads++;
    lastStartReload = Date.now();
    reloadOctoTasks(true, 1500);
  }
  // Any click of the user on Octo's filter row or on our bar ends that start-up phase.
  document.addEventListener('pointerdown', function (ev) {
    if (userTouched || !ev.isTrusted || !ev.target || !ev.target.closest) { return; }
    var row = octoFilterRow();
    if (ev.target.closest('.oeg-bar') || (row && isInside(ev.target, row))) { userTouched = true; }
  }, true);

  function programmerOptions(counts) {
    var set = {};
    octoProgrammerNames(counts.prog || {}).forEach(function (n) { set[n] = true; });
    Object.keys(counts.prog || {}).forEach(function (n) { set[n] = true; });
    TASKS.state.filters.prog.forEach(function (n) { set[n] = true; });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b); });
  }

  function programmerLine(view, counts) {
    var state = view.state;
    var selected = state.filters.prog;
    var line = document.createElement('div'); line.className = 'oeg-line oeg-dd';
    var lbl = document.createElement('span'); lbl.className = 'oeg-dim'; lbl.textContent = 'Programador:';
    line.appendChild(lbl);

    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'oeg-select oeg-dd-btn';
    btn.textContent = (selected.length === 0 ? 'Todos'
      : selected.slice(0, 2).join(', ') + (selected.length > 2 ? ' +' + (selected.length - 2) : '')) + ' ▾';
    btn.title = selected.length ? selected.join(', ') : 'Elegir programadores (máximo ' + MAX_PROGRAMMERS + ')';
    btn.addEventListener('click', function (ev) { ev.stopPropagation(); setOpen(!dd.open); });
    line.appendChild(btn);

    if (selected.length) {
      var clr = document.createElement('button'); clr.type = 'button'; clr.className = 'oeg-chip'; clr.textContent = 'Quitar filtro';
      clr.style.setProperty('--oeg-c', '#6b7280');
      clr.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (dd.open) { dd.pending = []; }
        applyProgrammers([]);
      });
      line.appendChild(clr);
    }
    if (selected.length && !Object.keys(counts.prog || {}).length) {
      var none = document.createElement('div'); none.className = 'oeg-note';
      none.textContent = 'No hay tareas de los programadores marcados (con los filtros de Octo de arriba).';
      line.appendChild(none);
    }
    // Pages still shown (all pages not loaded): the filter only sees the page on screen.
    if (selected.length && !window.__octoLoadedAll && document.querySelector('pagination')) {
      var note = document.createElement('div'); note.className = 'oeg-note';
      note.textContent = 'Octo muestra las tareas por páginas: solo se filtra la página que se ve.';
      line.appendChild(note);
    }
    if (!dd.open) { return line; }

    // Panel (inline, so the sidebar never clips it)
    var panel = document.createElement('div'); panel.className = 'oeg-dd-panel';
    panel.addEventListener('click', function (ev) { ev.stopPropagation(); });
    var search = document.createElement('input'); search.type = 'text'; search.className = 'oeg-dd-search';
    search.placeholder = 'Buscar programador...'; search.value = dd.search;
    // Search box and «Filtrar» on one line at the top: always in sight, above the list.
    var top = document.createElement('div'); top.className = 'oeg-dd-top';
    top.appendChild(search);
    panel.appendChild(top);
    var listEl = document.createElement('div'); listEl.className = 'oeg-dd-list';
    var pending = dd.pending || selected;          // ticks in the panel: applied when it closes
    var full = pending.length >= MAX_PROGRAMMERS;
    programmerOptions(counts).forEach(function (name) {
      var on = pending.indexOf(name) >= 0;
      var row = document.createElement('label'); row.className = 'oeg-dd-item' + (!on && full ? ' oeg-dis' : '');
      row.dataset.name = name.toLowerCase();
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = on; cb.disabled = !on && full;
      cb.addEventListener('change', function () {
        var next = (dd.pending || selected).slice();
        var i = next.indexOf(name);
        if (i >= 0) { next.splice(i, 1); } else if (next.length < MAX_PROGRAMMERS) { next.push(name); }
        dd.pending = next;
        schedule(true);                            // only redraws the panel; nothing is loaded yet
      });
      row.appendChild(cb);
      row.appendChild(document.createTextNode(name));
      var n = document.createElement('span'); n.className = 'oeg-n'; n.textContent = counts.prog && counts.prog[name] ? '(' + counts.prog[name] + ')' : '';
      row.appendChild(n);
      if (!on && full) { row.title = 'Máximo ' + MAX_PROGRAMMERS + ' programadores'; }
      listEl.appendChild(row);
    });
    panel.appendChild(listEl);
    var foot = document.createElement('div'); foot.className = 'oeg-dd-foot';
    var cnt = document.createElement('span'); cnt.textContent = pending.length + ' de ' + MAX_PROGRAMMERS + ' seleccionados';
    foot.appendChild(cnt);
    var go = document.createElement('button'); go.type = 'button'; go.className = 'oeg-chip oeg-on oeg-dd-go';
    go.textContent = 'Filtrar';
    go.title = 'Aplicar la selección (también al pulsar fuera; Escape la descarta)';
    go.style.setProperty('--oeg-c', '#3b82f6'); go.style.setProperty('--oeg-on-fg', '#ffffff');
    go.addEventListener('click', function (ev) { ev.stopPropagation(); setOpen(false); });
    top.appendChild(go);
    panel.appendChild(foot);

    function applySearch() {
      var q = dd.search.trim().toLowerCase();
      Array.prototype.forEach.call(listEl.children, function (row) {
        row.classList.toggle('oeg-hidden', !!q && row.dataset.name.indexOf(q) < 0);
      });
    }
    search.addEventListener('input', function () { dd.search = search.value; applySearch(); });
    search.addEventListener('keydown', function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Escape') { setOpen(false, true); }
    });
    applySearch();
    listEl.addEventListener('scroll', function () { dd.scroll = listEl.scrollTop; });
    line.appendChild(panel);
    return line;
  }

  /** After a rebuild, put the programmer list back where it was. */
  function restoreScroll(bar) {
    var listEl = bar.querySelector('.oeg-dd-list');
    if (!listEl || !dd.scroll) { return; }
    listEl.scrollTop = dd.scroll;
    // First build: the bar may not be laid out yet.
    if (listEl.scrollTop !== dd.scroll && window.requestAnimationFrame) {
      requestAnimationFrame(function () { listEl.scrollTop = dd.scroll; });
    }
  }

  // Close the programmer panel: click anywhere outside it (pointerdown, so Octo
  // elements that swallow "click" still count), click outside this webview (the
  // window loses focus) or Escape.
  function outside(ev) {
    return !(ev.target && ev.target.closest && ev.target.closest('.oeg-dd'));
  }
  document.addEventListener('pointerdown', function (ev) { if (dd.open && outside(ev)) { setOpen(false); } }, true);
  document.addEventListener('click', function (ev) { if (dd.open && outside(ev)) { setOpen(false); } }, true);
  window.addEventListener('blur', function () { if (dd.open) { setOpen(false); } });
  document.addEventListener('keydown', function (ev) { if (dd.open && ev.key === 'Escape') { setOpen(false, true); } }, true);

  function makeBar() {
    var bar = document.createElement('div');
    bar.className = 'oeg-bar';
    return bar;
  }

  // ---- Generic layout of one list -----------------------------------------
  // container: parent element of the items
  // items:     [{ el, vals: { env, type } }] (el = direct child of container)
  // kind:      'row' | 'card'
  // outerBar:  toolbar element already placed outside the container, or null
  function layout(view, container, items, kind, colspan, outerBar) {
    var state = view.state;
    // Our previous group headers, by group path: reused below (so a button under the mouse is
    // not replaced while it is being clicked); the ones left over are removed at the end.
    var oldHeaders = {};
    Array.prototype.forEach.call(container.querySelectorAll(':scope > .oeg-group'), function (g) {
      var k = g.dataset.oegPath;
      if (k && !oldHeaders[k]) { oldHeaders[k] = g; } else { g.remove(); }
    });

    var counts = {};
    view.dims.forEach(function (d) { counts[d] = {}; });
    items.forEach(function (it) {
      view.dims.forEach(function (d) { counts[d][it.vals[d]] = (counts[d][it.vals[d]] || 0) + 1; });
      if (it.el.dataset.oegPos === undefined) { it.el.dataset.oegPos = String(++posSeq); }
      it.pos = +it.el.dataset.oegPos;
    });

    var bar = outerBar;
    if (!bar) {
      bar = container.querySelector(':scope > .oeg-bar');
      if (!bar) { bar = makeBar(); }
    }
    // Solutions shown by pages: the chips count the whole task (read from the server) and warn
    // that filtering only reaches the page on screen.
    var pool = items;
    var partial = view === SOL && kind === 'card' ? solutionsPartial(container, items.length) : null;
    if (partial && partial.items) {
      pool = partial.items;
      view.dims.forEach(function (d) { counts[d] = {}; });
      pool.forEach(function (it) { view.dims.forEach(function (d) { counts[d][it.vals[d]] = (counts[d][it.vals[d]] || 0) + 1; }); });
    }
    bar.dataset.oegPartial = partial ? JSON.stringify([partial.shown, partial.total, partial.page, !!partial.items, partial.loading]) : '';
    var facet = { total: {}, n: {} };
    view.dims.forEach(function (d) {
      facet.total[d] = 0; facet.n[d] = {};
      pool.forEach(function (it) {
        if (state.enabled && !passes(view, it, counts, d)) { return; }
        facet.total[d]++;
        facet.n[d][it.vals[d]] = (facet.n[d][it.vals[d]] || 0) + 1;
      });
    });
    buildBar(view, bar, counts, items.length, facet);

    // Anchor = node right after the last item (in current DOM order).
    var last = items.reduce(function (a, it) {
      return !a || (a.compareDocumentPosition(it.el) & Node.DOCUMENT_POSITION_FOLLOWING) ? it.el : a;
    }, null);
    var anchor = last.nextSibling;
    var seq = [];
    if (!outerBar) { seq.push(bar); }

    var dims = state.enabled ? view.groupDims() : [];
    // Solutions: indent the whole list item (Octo's wrapper, with its dotted separator and the
    // multi-select checkbox), not only the card, so it sits under its group headers.
    if (kind === 'card') {
      items.forEach(function (it) { it.el.classList.toggle('oeg-nested', dims.length > 0); });
    }
    var byDims = function (ds) {
      return function (a, b) {
        for (var k = 0; k < ds.length; k++) {
          var d = ds[k], va = a.vals[d], vb = b.vals[d];
          var c = info(d, va).idx - info(d, vb).idx || (va < vb ? -1 : va > vb ? 1 : 0);
          if (c) { return c; }
        }
        var x = view.itemCmp ? view.itemCmp(a, b) : 0;
        if (x) { return x; }
        return a.pos - b.pos;
      };
    };

    if (dims.length === 0) {
      // No headers: sorted by the view's sort dims (or original Octo order).
      // With the master switch off: original order and nothing hidden.
      items.sort(byDims(state.enabled ? view.sortDims() : []));
      items.forEach(function (it) {
        seq.push(it.el);
        var outF = state.enabled && !passes(view, it, counts);
        it.el.classList.toggle('oeg-hidden', outF);
        it.el.classList.toggle('oeg-filtered', outF);
        it.el.classList.remove('oeg-loc-up');           // no groups: each source shows its Location
      });
    } else {
      items.sort(byDims(dims));
      // Visible items per group path (after filters).
      var pathOf = function (it, level) {
        var p = [];
        for (var k = 0; k <= level; k++) { p.push(dims[k] + '=' + it.vals[dims[k]]); }
        return p.join('/');
      };
      var visibleCount = {}, members = {}, locs = {};
      // Solutions shown by pages: each header also says how many of the whole task pass the filters («3 de 5»).
      var wholeCount = null;
      if (pool !== items) {
        wholeCount = {};
        pool.forEach(function (it) {
          if (state.enabled && !passes(view, it, counts)) { return; }
          for (var k = 0; k < dims.length; k++) { var p = pathOf(it, k); wholeCount[p] = (wholeCount[p] || 0) + 1; }
        });
      }
      items.forEach(function (it) {
        if (!passes(view, it, counts)) { return; }
        for (var k = 0; k < dims.length; k++) {
          var p = pathOf(it, k);
          visibleCount[p] = (visibleCount[p] || 0) + 1;
          (members[p] = members[p] || []).push(it.el);
          (locs[p] = locs[p] || {})[it.vals.loc || ''] = 1;
        }
      });
      // Solutions cards: the last group level shows the Location when all its sources share it,
      // and then the cards do not repeat it. Mixed libraries: each card keeps its own.
      var lastK = dims.length - 1;
      var sharedLoc = function (p) {
        var ks = Object.keys(locs[p] || {});
        return view === SOL && kind === 'card' && ks.length === 1 && ks[0] ? ks[0] : '';
      };
      // Checkout / Promote buttons only on Solutions cards inside Octo's solutions list.
      var withActions = GROUP_TRANSFER && view === SOL && kind === 'card' &&
                        !!(container.closest && container.closest('[id^="solutionsContainer"]'));
      var prev = [];
      items.forEach(function (it) {
        var changed = false, folded = false;
        for (var k = 0; k < dims.length; k++) {
          var p = pathOf(it, k);
          if (changed || prev[k] !== p) {
            changed = true;
            prev[k] = p;
            var n = visibleCount[p] || 0;
            seq.push(groupHeader(view, kind, k, dims[k], it.vals[dims[k]], p, n, colspan, folded || n === 0,
                                 withActions ? members[p] : null, oldHeaders, k === lastK ? sharedLoc(p) : '',
                                 wholeCount ? wholeCount[p] || 0 : 0));
          }
          if (state.collapsed[p]) { folded = true; }
        }
        prev.length = dims.length;
        seq.push(it.el);
        var outG = !passes(view, it, counts);
        it.el.classList.toggle('oeg-hidden', outG || folded);
        it.el.classList.toggle('oeg-filtered', outG);   // folded (collapsed) still counts as «in the filter»
        it.el.classList.toggle('oeg-loc-up', !outG && !!sharedLoc(pathOf(it, lastK)));
      });
    }
    // Only move nodes that are out of place (keeps Angular and focus happy).
    var ref = anchor;
    for (var i = seq.length - 1; i >= 0; i--) {
      if (seq[i].nextSibling !== ref || seq[i].parentNode !== container) { container.insertBefore(seq[i], ref); }
      ref = seq[i];
    }
    Object.keys(oldHeaders).forEach(function (k) { oldHeaders[k].remove(); });
  }

  /** Group header for path: the existing one (from old, updated in place) or a new one. */
  function groupHeader(view, kind, level, dim, value, path, n, colspan, hidden, members, old, loc, ofN) {
    var state = view.state;
    var g = old && old[path], cell;
    if (g && (g.tagName === 'TR') === (kind === 'row')) {
      delete old[path];
      cell = kind === 'row' ? g.children[0] : g;
    } else {
      if (kind === 'row') {
        g = document.createElement('tr');
        cell = document.createElement('td');
        cell.colSpan = colspan;
        g.appendChild(cell);
      } else {
        g = cell = document.createElement('div');
      }
      g.dataset.oegPath = path;
      var caret = document.createElement('span');
      caret.className = 'oeg-caret';
      caret.textContent = '▾';
      cell.appendChild(caret);
      var title = document.createElement('span');
      title.className = 'oeg-gtitle';
      cell.appendChild(title);
      g.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (state.collapsed[path]) { delete state.collapsed[path]; } else { state.collapsed[path] = true; }
        save(view); schedule(true);
      });
    }
    var cls = 'oeg-group oeg-l' + level + (state.collapsed[path] ? ' oeg-collapsed' : '') + (hidden ? ' oeg-hidden' : '');
    if (g.className !== cls) { g.className = cls; }
    var gc = info(dim, value).color;
    if (CASCADE && level > 0) {
      var top = String(path).split('/')[0], eq = top.indexOf('=');
      var ti = info(top.slice(0, eq), top.slice(eq + 1));
      gc = lighten(ti.color, Math.min(1, shadeStep(ti) * level));
    }
    g.style.setProperty('--oeg-c', gc);
    g.style.setProperty('--oeg-on-fg', textOn(gc));   // text of a button filled with gc (hover / confirm)
    var t = cell.querySelector('.oeg-gtitle'), text = caption(dim, value, '  —  ') + '  (' + n + (ofN > n ? ' de ' + ofN : '') + ')';
    if (t.textContent !== text) { t.textContent = text; }
    var gl = cell.querySelector(':scope > .oeg-gloc');
    if (loc) {
      if (!gl) { gl = document.createElement('span'); gl.className = 'oeg-gloc'; gl.title = 'Location'; t.parentNode.insertBefore(gl, t.nextSibling); }
      var lt = '(Location: ' + loc + ')';
      if (gl.textContent !== lt) { gl.textContent = lt; }
    } else if (gl) { gl.remove(); }
    // Group buttons read the group's solutions when clicked (they change with the filters).
    g._oegMembers = members || [];
    var act = cell.querySelector(':scope > .oeg-gact');
    if (members && members.length) { if (!act) { cell.appendChild(groupActions(g)); } }
    else if (act) { act.remove(); }
    return g;
  }

  // ---- Checkout / Promote / Build Queue of a group (Solutions) --------------
  // Uses Octo's own multi-select: turns on its switch, ticks the group's solutions (only the
  // ones already ticked in the group, if any; otherwise all of them) and picks the option in
  // Octo's «Actions» (…) menu. Checkout / Promote open ONE Transfer wizard for all of them.
  // Every button first asks for a second click (ask: text shown, N = number of solutions).
  var GROUP_ACTIONS = [
    { label: 'Checkout', icon: 'fa-solid fa-download', menu: ['Transfer', 'Checkout'], ask: '¿Checkout de N? Pulsa otra vez' },
    { label: 'Promote', icon: 'fa-solid fa-rocket', menu: ['Transfer', 'Promote'], ask: '¿Promote de N? Pulsa otra vez' },
    { label: 'Move', icon: 'fa-solid fa-right-left', menu: ['Transfer', 'Move'], ask: '¿Move de N? Pulsa otra vez' },
    { label: 'Add to Build Queue', icon: 'fa-solid fa-list-check', menu: ['Add to Build Queue'], ask: '¿Añadir N? Pulsa otra vez' }
  ];
  var bulkBusy = false, bulkSince = 0;

  function groupActions(g) {
    var box = document.createElement('span');
    box.className = 'oeg-gact';
    // Build Queue only compiles from development: no button on a group of another environment
    // (the server answers «… not found in fix» for a source in TEST).
    var genv = /(?:^|\/)env=([^/]*)/.exec(g.dataset.oegPath || '');
    GROUP_ACTIONS.forEach(function (a) {
      if (a.menu[0] === 'Add to Build Queue' && genv && BQ_ENVS.indexOf(String(genv[1]).trim().toUpperCase()) < 0) { return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'oeg-gbtn';
      b.title = a.menu.join(' → ') + ' de los fuentes marcados de este grupo, o de todos si no hay ninguno marcado' +
                ' (pide confirmar con un segundo clic)';
      var ic = document.createElement('i');
      ic.className = a.icon;
      var txt = document.createElement('span');
      txt.textContent = a.label;
      b.appendChild(ic);
      b.appendChild(txt);
      var disarm = null;
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();                      // do not fold the group
        if (!disarm) {
          var els = targetsOf(g._oegMembers || []);
          txt.textContent = a.ask.replace('N', els.length);
          b.classList.add('oeg-armed');
          disarm = setTimeout(reset, 4000);
          return;
        }
        reset();
        groupAction(g._oegMembers || [], a);
      });
      function reset() {
        if (disarm) { clearTimeout(disarm); disarm = null; }
        txt.textContent = a.label;
        b.classList.remove('oeg-armed');
      }
      box.appendChild(b);
    });
    return box;
  }

  function solRoot(el) { return el && el.closest('[id^="solutionsContainer"]'); }
  function multiSwitch(root) {
    return root && (root.querySelector('#switchCheckReverse') ||
                    root.querySelector('.form-switch input[type="checkbox"]'));
  }
  /**
   * Ticks do not count while Octo's multi-select is off (or was switched off since): Octo keeps
   * them hidden, but for the user they are gone.
   */
  function ticksCleared(root) {
    var sw = multiSwitch(root);
    return !sw || !sw.checked || root.dataset.oegClear === '1';
  }

  /** The group's solutions to act on: the ticked ones, or all if none is ticked. */
  function targetsOf(members) {
    var els = members.filter(function (el) { return isInside(el, document.body); });
    if (!els.length || ticksCleared(solRoot(els[0]))) { return els; }
    var picked = els.filter(function (el) { var cb = solCheckbox(el); return cb && cb.checked; });
    return picked.length ? picked : els;
  }

  // Switching Octo's multi-select off forgets the ticks: Octo itself would keep them hidden and
  // show them again (and act on them) when it is switched back on.
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.closest || t.checked || t !== multiSwitch(solRoot(t))) { return; }
    solRoot(t).dataset.oegClear = '1';
  }, true);
  // Octo's «Select All» ticks every solution, also the ones our filters hide. Right after Octo
  // ticks them, untick those left out by the filters (a collapsed group still counts as shown).
  function isSelectAll(t) {
    if (!t || t.type !== 'checkbox' || !t.closest || /^solutionCheckbox/.test(t.id || '')) { return false; }
    var lab = t.closest('label') || (t.id && document.querySelector('label[for="' + t.id + '"]')) || t.parentElement;
    return !!lab && norm(lab.textContent) === 'Select All';
  }
  function untickFiltered(root) {
    if (!root || bulkBusy) { return 0; }
    var n = 0;
    Array.prototype.forEach.call(root.querySelectorAll('.oeg-filtered input[id^="solutionCheckbox"]'), function (cb) {
      if (cb.checked) { cb.click(); n++; }
    });
    return n;
  }
  // After that, Select All stays unticked (not every solution is ticked), so a second click would
  // tick again instead of clearing. If everything the filters show is already ticked, the click
  // means «untick»: cancel Octo's tick and clear every solution instead.
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!isSelectAll(t) || bulkBusy) { return; }   // t.checked: state after this click
    var root = solRoot(t) || document;
    if (!root.querySelector('.oeg-filtered')) { return; }   // nothing hidden: Octo as always
    var cbs = Array.prototype.slice.call(root.querySelectorAll('input[id^="solutionCheckbox"]'));
    var shown = cbs.filter(function (cb) { return !cb.closest('.oeg-filtered'); });
    var allShown = shown.length > 0 && shown.every(function (cb) { return cb.checked; });
    if (t.checked && !allShown) { return; }        // ticking: Octo ticks all, the change handler trims
    // Unticking (or ticking with all shown already ticked): clear every solution ourselves.
    ev.preventDefault();                           // Octo gets no change
    ev.stopPropagation();
    cbs.forEach(function (cb) { if (cb.checked) { cb.click(); } });
    setTimeout(function () { t.checked = false; }, 0);
  }, true);
  /**
   * With filters hiding solutions, Octo's box would read «not all ticked». Show it ticked when every
   * solution the filters show is ticked (only the box's look: no event, Octo is not told).
   */
  function syncSelectAll(root) {
    if (!root || !root.querySelector('.oeg-filtered')) { return; }
    var box = Array.prototype.filter.call(root.querySelectorAll('input[type="checkbox"]'), isSelectAll)[0];
    if (!box) { return; }
    var shown = Array.prototype.filter.call(root.querySelectorAll('input[id^="solutionCheckbox"]'),
      function (cb) { return !cb.closest('.oeg-filtered'); });
    var all = shown.length > 0 && shown.every(function (cb) { return cb.checked; });
    if (box.checked !== all) { box.checked = all; }
  }
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t && /^solutionCheckbox/.test(t.id || '')) {
      var r = solRoot(t) || document;
      setTimeout(function () { if (!bulkBusy) { syncSelectAll(r); } }, 50);
      return;
    }
    if (!isSelectAll(t) || !t.checked) { return; }
    var root = solRoot(t) || document;
    // Octo may tick them in its own handler or a moment later: check a few times.
    [0, 150, 500, 1200].forEach(function (ms) {
      setTimeout(function () { untickFiltered(root); syncSelectAll(root); }, ms);
    });
  }, false);

  /** After the user switches multi-select on again, untick what was left from before. */
  function clearOldTicks() {
    Array.prototype.forEach.call(document.querySelectorAll('[id^="solutionsContainer"]'), function (root) {
      if (root.dataset.oegClear !== '1' || bulkBusy) { return; }
      var sw = multiSwitch(root);
      if (!sw || !sw.checked) { return; }
      var cbs = root.querySelectorAll('input[id^="solutionCheckbox"]');
      if (!cbs.length) { return; }                 // checkboxes not painted yet
      delete root.dataset.oegClear;
      Array.prototype.forEach.call(cbs, function (cb) { if (cb.checked) { cb.click(); } });
    });
  }

  function notify(msg) {
    var t = document.createElement('div');
    t.className = 'oeg-toast';
    t.textContent = 'Octo-Filters: ' + msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 6000);
  }

  /** Calls fn every 100 ms until it returns something truthy (→ done) or ms pass (→ fail). */
  function waitFor(fn, ms, done, fail) {
    var t0 = Date.now();
    (function tick() {
      var r = null;
      try { r = fn(); } catch (e) { r = null; }
      if (r) { done(r); return; }
      if (Date.now() - t0 > ms) { fail(); return; }
      setTimeout(tick, 100);
    })();
  }

  function solCheckbox(el) { return el.querySelector('input[id^="solutionCheckbox"]'); }

  /** Enabled item of an open Octo context menu (Angular Material) with that exact text. */
  function menuItem(label) {
    var bs = document.querySelectorAll('.octo-context-menu-panel button, .mat-mdc-menu-panel button, [mat-menu-item]');
    for (var i = 0; i < bs.length; i++) {
      if (norm(bs[i].textContent) === label && !bs[i].disabled) { return bs[i]; }
    }
    return null;
  }

  /** exact: act on exactly these solutions, whatever is ticked (the icon of one solution). */
  function groupAction(members, a, exact) {
    // A previous run still going on; after 12 s it is considered dead (never stuck for good).
    if (bulkBusy && Date.now() - bulkSince < 12000) { return; }
    var all = members.filter(function (el) { return isInside(el, document.body); });
    if (!all.length) { return; }
    var root = solRoot(all[0]);
    var sw = multiSwitch(root);
    if (!sw) { notify('no encuentro la selección múltiple de Octo en esta lista.'); return; }
    // Multi-select off (or switched off since): old hidden ticks do not count, whole group.
    var fresh = ticksCleared(root);
    var wasOff = !sw.checked;                      // we switch it on: switch it off again at the end
    delete root.dataset.oegClear;
    bulkBusy = true;
    bulkSince = Date.now();
    document.body.classList.add('oeg-menu-silent');
    var finish = function (msg) {
      bulkBusy = false;
      if (wasOff) {
        // After Octo has taken the selection (wizard opened / added to the queue). Switching it off
        // also marks the ticks as old (change listener), so they never count again.
        setTimeout(function () {
          var s = multiSwitch(root);
          if (s && s.checked && !bulkBusy) { s.click(); }
        }, msg ? 0 : 1500);
      }
      if (msg) {
        notify(msg);
        var backdrop = document.querySelector('.cdk-overlay-backdrop');   // close a half-open menu
        if (backdrop) { backdrop.click(); }
      }
      // Let the menu finish closing before it can be seen again.
      setTimeout(function () { if (!bulkBusy) { document.body.classList.remove('oeg-menu-silent'); } }, 600);
    };
    try {
      if (!sw.checked) { sw.click(); }             // Octo's «Enable multi-select mode»
    } catch (e) { finish('error al activar la selección múltiple: ' + e.message); return; }
    waitFor(function () {
      return all.every(solCheckbox) && root.querySelector('.task-solutions-context-menu-trigger');
    }, 5000, function (trigger) {
      try {
        // Tick exactly the targets (the group's ticked ones, or the whole group) and untick the rest.
        var wanted = (exact || fresh ? all : targetsOf(all)).map(solCheckbox);
        Array.prototype.forEach.call(root.querySelectorAll('input[id^="solutionCheckbox"]'), function (cb) {
          var want = wanted.indexOf(cb) >= 0;
          if (cb.checked !== want) { cb.click(); }
        });
        openMenuPath(trigger, a.menu, function () { finish(); }, finish);
      } catch (e) { finish('error: ' + e.message); }
    }, function () { finish('Octo no mostró las casillas de selección múltiple.'); });
  }

  /**
   * Opens Octo's «Actions» menu and clicks path (e.g. Transfer → Promote). Menus open with an
   * animation and sometimes miss a click, so every step is retried until 6 s have passed.
   */
  function openMenuPath(trigger, path, done, fail) {
    var t0 = Date.now(), lastTry = 0, leaf = path[path.length - 1];
    (function tick() {
      try {
        var item = menuItem(leaf);
        if (item) { item.click(); done(); return; }
        if (Date.now() - t0 > 6000) { fail('no se pudo abrir «' + path.join(' → ') + '» en el menú de Octo. Vuelve a intentarlo.'); return; }
        if (Date.now() - lastTry > 1000) {
          lastTry = Date.now();
          var parent = path.length > 1 ? menuItem(path[0]) : null;
          if (parent) {                              // submenu: hover + click on its trigger
            parent.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
            parent.click();
          } else if (!menuOpen()) {
            trigger.click();                         // «Actions» (…) menu
          }
        }
      } catch (e) { fail('error: ' + e.message); return; }
      setTimeout(tick, 100);
    })();
  }
  function menuOpen() {
    return !!document.querySelector('.octo-context-menu-panel, .mat-mdc-menu-panel');
  }

  var posSeq = 0;

  function paint(el, valEl, env) {
    if (!COLORIZE) { return; }
    var ei = envInfo(env), color = ei.color;
    if (CASCADE) { color = lighten(color, Math.min(1, shadeStep(ei) * 2)); }
    el.style.setProperty('--oeg-c', color);
    valEl.classList.add('oeg-envval');
    valEl.style.setProperty('--oeg-c', color);
    valEl.style.setProperty('color', readableText(color, valEl), 'important');
  }

  // ---- A) Solution cards ----------------------------------------------------
  function labelValue(scope, labels) {
    var strongs = scope.querySelectorAll('strong');
    for (var i = 0; i < strongs.length; i++) {
      if (labels.indexOf(norm(strongs[i].textContent).toLowerCase()) >= 0 && strongs[i].nextElementSibling) {
        return strongs[i].nextElementSibling;
      }
    }
    return null;
  }

  /** Highest ancestor of el (below card) that does not contain avoid. */
  function topWithout(card, el, avoid) {
    var x = el;
    while (x.parentElement && x.parentElement !== card && !x.parentElement.contains(avoid)) { x = x.parentElement; }
    return x;
  }
  /**
   * One line per solution: hides the whole line holding «Location / Environment / Status / Type»
   * and shows the library (Location value) right after the source name. Found through the labels,
   * not through Octo's layout classes.
   */
  /**
   * A locked source (Status *LOCK...) keeps its status and Octo's padlock visible on the name line,
   * since the details line is hidden. Our padlock is a copy: a click on it clicks Octo's (unlock).
   */
  // «lock» as a word (fa-lock, padlock, unlock, lock.svg), not inside «block» / «d-inline-block».
  var LOCK_RE = /(^|[^a-z]|pad|un)lock/;
  function lockBadge(card, details, a) {
    var badge = card.querySelector('.oeg-lock');
    var stVal = labelValue(details, ['status:']);
    var st = stVal ? norm(stVal.textContent) : '';
    if (!/LOCK/i.test(st)) { if (badge) { badge.remove(); } return; }
    // Octo's padlock: an icon / image / button with «lock» in it, near the status.
    var pad = null;
    Array.prototype.some.call(details.querySelectorAll('i, svg, img, button, span'), function (e) {
      var k = String((e.getAttribute && (e.getAttribute('class') || '')) + ' ' + (e.getAttribute('data-icon') || '') + ' ' +
                     (e.getAttribute('src') || '') + ' ' + (e.getAttribute('title') || '')).toLowerCase();
      if (LOCK_RE.test(k) && e !== stVal) { pad = e; return true; }
      return false;
    });
    if (!pad && stVal) {                               // no hint in its classes: what follows the status value
      var nx = stVal.nextElementSibling;
      if (nx && String(nx.tagName).toLowerCase() !== 'strong') { pad = nx; }
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'oeg-lock';
      ['pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach(function (t) {
        badge.addEventListener(t, function (ev) { ev.stopPropagation(); });
      });
    }
    var key = st + '|' + (pad ? pad.outerHTML : '');
    if (badge.dataset.oegKey !== key) {
      badge.dataset.oegKey = key;
      badge.textContent = '';
      var txt = document.createElement('span');
      txt.className = 'oeg-lock-st';
      txt.textContent = '(' + st;
      badge.appendChild(txt);
      if (pad) {
        var copy = pad.cloneNode(true);
        if (copy.removeAttribute) { copy.removeAttribute('id'); }
        var btn = document.createElement('span');
        btn.className = 'oeg-lock-btn';
        btn.title = pad.getAttribute('title') || 'Desbloquear';
        btn.appendChild(copy);
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation(); ev.preventDefault();
          // Octo's own padlock (looked up again: Angular may have redrawn it).
          var d = card.querySelector('.oeg-details-off') || details;
          var target = null;
          Array.prototype.some.call(d.querySelectorAll('i, svg, img, button, span'), function (e) {
            var k = String((e.getAttribute('class') || '') + ' ' + (e.getAttribute('data-icon') || '') + ' ' +
                           (e.getAttribute('src') || '') + ' ' + (e.getAttribute('title') || '')).toLowerCase();
            if (LOCK_RE.test(k)) { target = e; return true; }
            return false;
          });
          target = target || pad;
          var clickable = target.closest('button, a, [role=button]') || target;
          if (clickable.click) { clickable.click(); }
          else { clickable.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); }
        });
        badge.appendChild(btn);
      }
      var close = document.createElement('span');
      close.textContent = ')';
      badge.appendChild(close);
    }
    // Same colour and size as the source name (like the Location).
    var nameEl = a.querySelector('span') || a;
    var cs = window.getComputedStyle ? getComputedStyle(nameEl) : null;
    var col = (cs && cs.color) || a.style.color || '';
    if (col && badge.style.color !== col) { badge.style.color = col; }
    if (cs && cs.fontSize && badge.style.fontSize !== cs.fontSize) { badge.style.fontSize = cs.fontSize; }
    var after = card.querySelector(':scope .oeg-loc') || a;
    if (after.nextSibling !== badge) { after.parentNode.insertBefore(badge, after.nextSibling); }
  }

  function compactCard(card, on) {
    var a = card.querySelector('a');
    var envVal = labelValue(card, CARD_ENV_LABELS);
    var envLbl = envVal && envVal.previousElementSibling;
    var loc = card.querySelector(':scope .oeg-loc');
    var details = a && envLbl ? topWithout(card, envLbl, a) : null;
    if (!on || !details || details.contains(a)) {
      if (loc) { loc.remove(); }
      var lk = card.querySelector('.oeg-lock'); if (lk) { lk.remove(); }
      if (a && a.dataset.oegInline) { a.style.removeProperty('display'); a.style.removeProperty('width'); delete a.dataset.oegInline; }
      Array.prototype.forEach.call(card.querySelectorAll('.oeg-details-off'), function (e) { e.classList.remove('oeg-details-off'); });
      return;
    }
    if (!details.classList.contains('oeg-details-off')) { details.classList.add('oeg-details-off'); }
    lockBadge(card, details, a);
    var locVal = labelValue(card, ['location:']);
    var lib = locVal ? norm(locVal.textContent) : '';
    if (!lib) { if (loc) { loc.remove(); } return; }
    var text = '(Location: ' + lib + ')';
    if (!loc) { loc = document.createElement('span'); loc.className = 'oeg-loc'; loc.title = 'Location'; }
    if (loc.textContent !== text) { loc.textContent = text; }
    if (a.nextSibling !== loc) { a.parentNode.insertBefore(loc, a.nextSibling); }
    var lkb = card.querySelector('.oeg-lock');
    if (lkb && loc.nextSibling !== lkb) { loc.parentNode.insertBefore(lkb, loc.nextSibling); }
    // Same colour as the source name (Octo sets it on the link, and it changes with the theme).
    var nameEl = a.querySelector('span') || a;
    var cs = window.getComputedStyle ? getComputedStyle(nameEl) : null;
    var col = (cs && cs.color) || a.style.color || '';
    if (col && loc.style.color !== col) { loc.style.color = col; }
    if (cs && cs.fontSize && loc.style.fontSize !== cs.fontSize) { loc.style.fontSize = cs.fontSize; }
    // The name link may be a full-width block (Bootstrap .row): make it inline so the library fits beside it.
    if (!a.dataset.oegInline) {
      a.dataset.oegInline = '1';
      a.style.setProperty('display', 'inline-flex', 'important');
      a.style.setProperty('width', 'auto', 'important');
    }
  }

  /**
   * «Add to Build Queue» of this one solution (development environment only): an icon at the end of
   * Octo's own icons on the name line, same colour and size. First click asks, second within 4 s adds it,
   * through the same path as the group button (multi-select with only this solution ticked).
   */
  var BQ_ONE = { label: 'Add to Build Queue', menu: ['Add to Build Queue'] };
  // Only sources in these environments get the icon (development: where you compile).
  var BQ_ENVS = (CFG.bqEnvs && CFG.bqEnvs.length ? CFG.bqEnvs : ['PRG']).map(function (e) { return String(e).trim().toUpperCase(); });
  function bqIcon(card, on) {
    var btn = card.querySelector('.oeg-bq1');
    var envVal = labelValue(card, CARD_ENV_LABELS);
    var env = envVal ? norm(envVal.textContent).toUpperCase() : '';
    if (!on || BQ_ENVS.indexOf(env) < 0) { if (btn) { btn.remove(); } return; }
    // Octo's icons on the source line (eye, tree, compare, rocket...; often buttons, maybe Font Awesome
    // SVGs): the one furthest right on screen. Menu triggers («...») and hidden ones do not count.
    var last = null, lastRight = -Infinity, n = 0, first = null, firstLeft = Infinity;
    Array.prototype.forEach.call(card.querySelectorAll('i, svg'), function (ic) {
      n++;
      if (btn && btn.contains(ic)) { return; }
      var p = ic.parentElement;
      if (p && String(p.tagName).toLowerCase() === 'svg') { return; }            // nested svg
      // Not: hidden details, Octo's «...» actions menu (shown on hover, at the far right).
      if (ic.closest('.oeg-details-off') || ic.closest('.oeg-lock') || ic.closest('[class*="task-components-menu-fade"]') ||
          ic.closest('.dropdown-toggle') || /ellipsis/.test(String(ic.getAttribute && ic.getAttribute('class')))) { return; }
      var right = n;                                  // not laid out (tests): document order
      if (ic.getBoundingClientRect) {
        var r = ic.getBoundingClientRect();
        if (!r.width || !r.height) { return; }      // hidden
        right = r.right;
      }
      if (right >= lastRight) { lastRight = right; last = ic; }
      // The look comes from the leftmost icon (the eye): the last ones can be warnings
      // (version-change arrows in orange / red) and their colour must not spread to ours.
      var left = ic.getBoundingClientRect ? ic.getBoundingClientRect().left : n;
      if (left < firstLeft) { firstLeft = left; first = ic; }
    });
    var ref = first || last;
    function holderOf(icon) {
      var h = icon;
      while (h && h.parentElement && h.parentElement !== card &&
             (h.parentElement.tagName === 'SPAN' || h.parentElement.tagName === 'BUTTON') &&
             h.parentElement.querySelectorAll('i, svg').length === 1) { h = h.parentElement; }
      return h === icon ? null : h;
    }
    // Holders: the button / span around an icon (only the icon inside). We go after the last one,
    // and copy the look of the first one.
    var holder = last ? holderOf(last) : null;
    var model = ref ? holderOf(ref) : null;
    // Ours is a copy of the rocket's holder (same classes, style and Angular attributes: same look),
    // with our own icon; rebuilt if that holder changes kind.
    var want = model ? model.tagName : 'SPAN';
    if (btn && btn.tagName !== want) { btn.remove(); btn = null; }
    if (!btn) {
      btn = model ? model.cloneNode(false) : document.createElement('span');
      if (btn.removeAttribute) { btn.removeAttribute('id'); btn.removeAttribute('disabled'); }
      btn.classList.add('oeg-bq1');
      if (btn.tagName === 'BUTTON') { btn.type = 'button'; }
      btn.title = 'Add to Build Queue de este fuente';
      var ic = document.createElement('i');
      ic.className = 'fa-solid fa-list-check';
      btn.appendChild(ic);
      // Octo reacts to clicks on the card (selects / opens the source): keep them to ourselves.
      ['pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach(function (t) {
        btn.addEventListener(t, function (ev) { ev.stopPropagation(); });
      });
      var self = btn;
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        // Straight away, no confirmation; a short flash in the environment colour as feedback.
        self.classList.add('oeg-armed');
        setTimeout(function () { self.classList.remove('oeg-armed'); }, 800);
        groupAction([itemOf(card)], BQ_ONE, true);
      });
    }
    var c = envInfo(env).color;                       // hover / click colour: the environment's
    btn.style.setProperty('--oeg-c', c);
    btn.style.setProperty('--oeg-on-fg', textOn(c));
    // Same icon colour and size as the rocket.
    var mine = btn.querySelector('i, svg');
    var cs = ref && window.getComputedStyle ? getComputedStyle(ref) : null;
    if (mine && cs) {
      if (cs.color && mine.style.color !== cs.color) { mine.style.color = cs.color; }
      if (cs.fontSize && mine.style.fontSize !== cs.fontSize) { mine.style.fontSize = cs.fontSize; }
    }
    // Place: right after the rocket's holder; with no Octo icons, after the library.
    var after = holder || last || card.querySelector('.oeg-loc') || card.querySelector('a');
    if (!after || !after.parentNode) { return; }
    if (after.nextSibling !== btn) { after.parentNode.insertBefore(btn, after.nextSibling); }
  }
  /** The element Octo-Filters moves for a card: its highest ancestor holding only this card. */
  function itemOf(card) {
    var item = card;
    while (item.parentElement && item.parentElement !== document.body &&
           item.parentElement.querySelectorAll(CARD_SELECTOR).length === 1) { item = item.parentElement; }
    return item;
  }

  function processCards() {
    var lists = new Map();
    Array.prototype.forEach.call(document.querySelectorAll(CARD_SELECTOR), function (card) {
      var val = labelValue(card, CARD_ENV_LABELS);
      if (!val) { return; }
      var env = norm(val.textContent).toUpperCase();
      if (!env) { return; }
      var typeEl = labelValue(card, CARD_TYPE_LABELS);
      var type = classifyType(typeEl ? typeEl.textContent : '');
      if (COLORIZE) { card.classList.add('oeg-card'); }
      compactCard(card, COMPACT_CARDS && SOL.state.enabled);   // switch off: Octo's own view
      bqIcon(card, GROUP_TRANSFER && SOL.state.enabled && !!card.closest('[id^="solutionsContainer"]'));
      paint(card, val, env);

      var locEl = labelValue(card, ['location:']);
      var vals = { env: env, type: type, otype: exactType(typeEl ? typeEl.textContent : ''), loc: locEl ? norm(locEl.textContent) : '' };
      var lone = loneSolutionItem(card);
      if (lone) {
        var c = lone.parentElement;
        if (!lists.has(c)) { lists.set(c, []); }
        lists.get(c).push({ el: lone, vals: vals });
      } else {
        addToList(lists, card, CARD_SELECTOR, vals);
      }
    });
    lists.forEach(function (items, container) {
      if (!items.length) { return; }                // also with one source: groups show its environment and type
      layout(SOL, container, items, 'card', 0, null);
    });
    // A task left without sources (e.g. after Disconnect): our bar and group headers of a solutions
    // list that no longer has cards would stay behind, empty. Remove them.
    Array.prototype.forEach.call(document.querySelectorAll('[id^="solutionsContainer"] div.oeg-bar, [id^="solutionsContainer"] div.oeg-group'), function (el) {
      var c = el.parentElement;
      if (c && !lists.has(c) && !c.querySelector(CARD_SELECTOR)) { el.remove(); }
    });
  }

  /**
   * The only solution of a task: climbing «while no other card» would go up to the whole page.
   * Octo's list repeats <div><div><div>[checkbox]<tdoms-task-solution>…: the item is the outer div.
   */
  function loneSolutionItem(card) {
    var root = card.closest('[id^="solutionsContainer"]');
    if (!root || root.querySelectorAll(CARD_SELECTOR).length !== 1) { return null; }
    var host = card.closest('tdoms-task-solution');
    var item = host && host.parentElement && host.parentElement.parentElement && host.parentElement.parentElement.parentElement;
    if (!item || item === root || !root.contains(item) || !item.parentElement || item.parentElement === root) { return null; }
    return item;
  }

  /** Adds el's list item (highest ancestor containing no other match) to lists[container]. */
  function addToList(lists, el, selector, vals, single) {
    var item = el;
    if (single) {
      // Only one match on the page: climbing would take the whole list as the item.
      // Octo wraps each task in its own element, so that wrapper is the item.
      item = el.parentElement && el.parentElement !== document.body ? el.parentElement : el;
    } else {
      while (item.parentElement && item.parentElement !== document.body &&
             item.parentElement.querySelectorAll(selector).length === 1) {
        item = item.parentElement;
      }
    }
    var container = item.parentElement;
    if (!container || container === document.body) { return; }
    if (!lists.has(container)) { lists.set(container, []); }
    var arr = lists.get(container);
    if (!arr.some(function (x) { return x.el === item; })) { arr.push({ el: item, vals: vals }); }
  }

  // ---- C) Task list (Work Management, left side) --------------------------
  // The task bar is kept in a variable so that it still works when the list is empty
  // (e.g. programmers with no tasks): then it goes right below Octo's filter row.
  var taskBar = null;

  function isInside(node, anc) {
    for (var n = node; n; n = n.parentNode) { if (n === anc) { return true; } }
    return false;
  }
  /** Element holding Octo's Application / Open / Programmer dropdowns. */
  function octoFilterRow() {
    var d = octoProgDD();
    if (!d) { return null; }
    var uls = Array.prototype.filter.call(document.querySelectorAll('ul'), function (ul) {
      return !ul.closest('.oeg-bar') && Array.prototype.some.call(ul.querySelectorAll('button'), function (b) { return norm(b.textContent) === 'All'; });
    });
    var row = d.ul.parentElement;
    while (row && row !== document.body && !uls.every(function (ul) { return isInside(ul, row); })) { row = row.parentElement; }
    return row && row !== document.body ? row : null;
  }

  /**
   * One line per task (Work Management): hides the «App / Status / Programmer» line and shows, right
   * after the task title, «[APP STATUS PROGRAMMER]»: app in its colour, status in its environment
   * colour, programmer and brackets in the title's own colour (Octo sets it for the theme). Icons of
   * the hidden line (e.g. «with files») are copied after it; a click on a copy clicks Octo's icon.
   */
  function compactTask(task, on, app, prog) {
    var a = task.querySelector('a');
    var appVal = labelValue(task, TASK_APP_LABELS);
    var appLbl = appVal && appVal.previousElementSibling;
    var info = task.querySelector('.oeg-tinfo');
    var details = a && appLbl ? topWithout(task, appLbl, a) : null;
    if (!on || !details || details.contains(a)) {
      if (info) { info.remove(); }
      if (a && a.dataset.oegInline) { a.style.removeProperty('display'); a.style.removeProperty('width'); delete a.dataset.oegInline; }
      Array.prototype.forEach.call(task.querySelectorAll('.oeg-details-off'), function (e) { e.classList.remove('oeg-details-off'); });
      return;
    }
    if (!details.classList.contains('oeg-details-off')) { details.classList.add('oeg-details-off'); }
    var stVal = labelValue(task, ['status:']);
    var st = stVal ? norm(stVal.textContent).toUpperCase() : '';
    // Icons of the hidden line (not the label / value texts).
    var icons = Array.prototype.filter.call(details.querySelectorAll('i, svg, img'), function (ic) {
      var p = ic.parentElement;
      return !(p && String(p.tagName).toLowerCase() === 'svg');
    });
    // Octo colours some icons through the element around them (e.g. the cloud): the copy, out
    // of there, would lose it, so it gets the colour the original really has.
    var iconColors = icons.map(function (ic) { return window.getComputedStyle ? getComputedStyle(ic).color : ''; });
    var iconSig = icons.map(function (ic, i) { return ic.outerHTML + iconColors[i]; }).join('');
    var bgKey = String(backgroundOf(task) || '');
    var key = app + '|' + st + '|' + prog + '|' + iconSig + '|' + bgKey;
    if (!info) {
      info = document.createElement('span');
      info.className = 'oeg-tinfo';
      ['pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach(function (t) {
        info.addEventListener(t, function (ev) { if (ev.target.closest('.oeg-ticon')) { ev.stopPropagation(); } });
      });
    }
    if (info.dataset.oegKey !== key) {
      info.dataset.oegKey = key;
      info.textContent = '';
      var add = function (text, cls, color) {
        var e = document.createElement('span');
        e.className = cls;
        e.textContent = text;
        info.appendChild(e);
        if (color) { e.style.setProperty('--oeg-c', color); e.style.setProperty('color', readableText(color, task), 'important'); }
        return e;
      };
      add('[', 'oeg-tbr');
      var parts = [];
      if (app) { parts.push(['oeg-tapp oeg-envval', app, appInfo(app).color]); }
      if (st) { parts.push(['oeg-tst oeg-envval', st, envInfo(st).color]); }
      if (prog) { parts.push(['oeg-tprog', prog, null]); }
      parts.forEach(function (p, i) {
        if (i) { add(' ', 'oeg-tsep'); }
        add(p[1], p[0], p[2]);
      });
      add(']', 'oeg-tbr');
      icons.forEach(function (ic, i) {
        var copy = ic.cloneNode(true);
        if (copy.removeAttribute) { copy.removeAttribute('id'); }
        if (iconColors[i] && copy.style) { copy.style.setProperty('color', iconColors[i], 'important'); }
        var w = document.createElement('span');
        w.className = 'oeg-ticon';
        w.title = ic.getAttribute('title') || (ic.closest('[title]') && ic.closest('[title]').getAttribute('title')) || '';
        w.appendChild(copy);
        w.addEventListener('click', function (ev) {
          ev.stopPropagation(); ev.preventDefault();
          // Octo's own icon, looked up again (Angular may have redrawn it).
          var d = task.querySelector('.oeg-details-off') || details;
          var now = Array.prototype.filter.call(d.querySelectorAll('i, svg, img'), function (x) {
            var pp = x.parentElement; return !(pp && String(pp.tagName).toLowerCase() === 'svg');
          })[i] || ic;
          var target = now.closest('button, a, [role=button]') || now;
          if (target.click) { target.click(); } else { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); }
        });
        info.appendChild(w);
      });
      info.title = 'App: ' + (app || '-') + '  ·  Status: ' + (st || '-') + '  ·  Programmer: ' + (prog || '-');
    }
    if (a.nextSibling !== info) { a.parentNode.insertBefore(info, a.nextSibling); }
    // Brackets, programmer and icons: the colour and size of the task title (it follows the theme).
    // The element that really holds the title text (the link may wrap it in other tags).
    var nameEl = a;
    var walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null);
    for (var tn = walker.nextNode(); tn; tn = walker.nextNode()) {
      if (norm(tn.nodeValue) && !(info.contains(tn))) { nameEl = tn.parentElement || a; break; }
    }
    var cs = window.getComputedStyle ? getComputedStyle(nameEl) : null;
    if (cs) {
      // Same colour, size, weight and font as the title: only app and status keep their colours.
      ['color', 'fontSize', 'fontWeight', 'fontFamily', 'fontStyle'].forEach(function (k) {
        if (cs[k] && info.style[k] !== cs[k]) { info.style[k] = cs[k]; }
      });
    }
    // The title link may be a full-width block: inline, so the rest fits beside it.
    if (!a.dataset.oegInline) {
      a.dataset.oegInline = '1';
      a.style.setProperty('display', 'inline-flex', 'important');
      a.style.setProperty('width', 'auto', 'important');
    }
  }
  // ---- Sources tree in the task list (as in RDi) ---------------------------------
  // A ▸ before each task: opened, the task's sources (Octo's table OMEROV1, the same as the task
  // details view) are listed below it, by environment and type (*FILE.DSPF, *PGM.RPGLE...). They are
  // asked to the TD/OMS server with the view's own session (ConnectionInfo, exposed by patcher.js).
  var TASK_TREE = CFG.taskTree !== false;
  // Colours of the task and of each level of its tree: octoFilters.arbolPaleta with, over it,
  // octoFilters.arbolColores (extension.js joins them; theme colours come as var(--vscode-...)).
  // An empty one keeps the colour of the task title, as before.
  var TREE_COLORS = (function (c) {
    c = c || {};
    function v(x) { return x == null ? '' : String(x).trim(); }
    return { task: v(c.tarea), env: v(c.entorno), type: v(c.tipo), member: v(c.miembro) };
  })(CFG.treeColors);

  var treeState = {};                    // "APP|TASK" -> { open, status: 'loading'|'ok'|'error', recs, msg, closed: {} }
  var treeSeq = 0;                       // bumped on every change, to redraw only then

  function tdomsSession() {
    var set = window.__octoFiltersCI;
    if (!set || !set.forEach) { return null; }
    var found = null;
    set.forEach(function (C) {
      if (found) { return; }
      try {
        var ci = C.getInstance();
        var base = ci.getBasePath && ci.getBasePath(), token = ci.getAccessToken && ci.getAccessToken();
        if (base && token) { found = { base: String(base).replace(/\/+$/, ''), token: token }; }
      } catch (e) { /* next */ }
    });
    return found;
  }

  /** All the sources of a task, every page (the server gives 50 at a time). */
  function fetchTaskSolutions(app, fix) {
    return fetchSources([{ field: 'applicationCode', value: app, operator: 'EQ' }, { field: 'fixNumber', value: fix, operator: 'EQ' }], 40);
  }

  /** Records of OMEROV1 (sources of tasks) that meet the selections, up to maxPages pages of 50. */
  function fetchSources(selections, maxPages) {
    var s = tdomsSession();
    if (!s) { return Promise.reject(new Error('No se encuentra la sesión de Octo (recarga la ventana).')); }
    var all = [];
    function page(n) {
      var body = { listInput: { pageNumber: n, recordsPerPage: 50, returnFields: [], returnTotalRecords: true,
        fieldSelections: selections,
        table: 'OMEROV1', skipChecks: false }, returnExtendedMessageText: false };
      return fetch(s.base + '/OMRDBA/get', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'Authorization': 'Bearer ' + s.token },
        body: JSON.stringify(body)
      }).then(function (r) {
        if (!r.ok) { throw new Error('El servidor ha respondido ' + r.status); }
        return r.json();
      }).then(function (j) {
        var st = j && j.returnStatus;
        if (st && st.status && st.status !== '*NORM') {
          var m = (st.messages || []).map(function (x) { return x.messageText; }).filter(Boolean).join(' ');
          throw new Error(m || ('Estado ' + st.status));
        }
        var recs = (j && j.records) || [];
        all = all.concat(recs);
        var total = j && j.listStatus && +j.listStatus.totalRecords;
        if (recs.length === 50 && (!total || all.length < total) && n < maxPages) { return page(n + 1); }
        all.total = total || all.length;
        return all;
      });
    }
    return page(1);
  }

  // ---- «Fuente:» search ------------------------------------------------------------------------
  // The server is asked for the sources whose member or object contains the text (both, up to
  // SRC_PAGES pages of 50 each). The list keeps the tasks that have one, with their tree open
  // on it; the tasks that have one but are not in Octo's list are named below the field.
  var SRC_PAGES = 4, srcTimer = null;

  function runSourceSearch(text) {
    var q = norm(text || '').toUpperCase();
    SRC.input = text || '';
    if (srcTimer) { clearTimeout(srcTimer); srcTimer = null; }
    if (q === SRC.q && SRC.status !== 'error') { return; }
    // Trees opened by the previous search are closed again.
    Object.keys(treeState).forEach(function (k) {
      var t = treeState[k];
      t.hitQ = ''; t.srcQ = '';
      if (t.bySearch) { t.open = false; t.bySearch = false; }
    });
    var my = ++SRC.seq;
    var had = SRC.status === 'ok';
    userTouched = true;                      // the start-up phase must not put Current back
    SRC.q = q; SRC.keys = {}; SRC.missing = []; SRC.msg = ''; SRC.more = false;
    treeSeq++;
    if (!q) {
      SRC.status = '';
      schedule(true);
      // Octo's list as usual again (by pages, without our filter).
      if (had) { reloadOctoTasks(true, 300); }
      return;
    }
    SRC.status = 'loading';
    schedule(true);
    Promise.all([
      fetchSources([{ field: 'memberCode', value: q, operator: 'CONTAINS' }], SRC_PAGES),
      fetchSources([{ field: 'objectCode', value: q, operator: 'CONTAINS' }], SRC_PAGES)
    ]).then(function (res) {
      if (my !== SRC.seq) { return; }
      res.forEach(function (recs) {
        if (recs.total > recs.length) { SRC.more = true; }
        recs.forEach(function (r) {
          var app = norm(String(r.applicationCode || '')).toUpperCase(), fix = norm(String(r.fixNumber || ''));
          if (app && fix) { SRC.keys[app + '|' + fix] = true; }
        });
      });
      SRC.status = 'ok';
      treeSeq++;
      schedule(true);
      // Searched where the user is: with Octo's filters as they are (Current = own tasks, All = every
      // programmer's). Octo loads all the pages of that list and keeps only these (window.__octoTaskFilter).
      reloadOctoTasks(true, 300);
    }, function (e) {
      if (my !== SRC.seq) { return; }
      SRC.status = 'error';
      SRC.msg = (e && e.message) || String(e);
      schedule(true);
    });
  }

  /** Does the source rec match the «Fuente:» search? */
  function sourceHit(r) {
    if (SRC.status !== 'ok' || !SRC.q) { return false; }
    return String(r.memberCode || '').toUpperCase().indexOf(SRC.q) >= 0 ||
      String(r.objectCode || '').toUpperCase().indexOf(SRC.q) >= 0;
  }

  function sourceLine() {
    var line = document.createElement('div'); line.className = 'oeg-line oeg-src-line';
    var lbl = document.createElement('span'); lbl.className = 'oeg-dim'; lbl.textContent = 'Fuente:';
    line.appendChild(lbl);
    var inp = document.createElement('input');
    inp.type = 'text'; inp.className = 'oeg-src-input'; inp.spellcheck = false;
    inp.placeholder = 'Programa (p. ej. PDP200)';
    inp.title = 'Tareas que tienen un fuente cuyo nombre contiene este texto';
    inp.value = SRC.input;
    ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'keyup', 'keypress'].forEach(function (ev) {
      inp.addEventListener(ev, function (e) { e.stopPropagation(); });
    });
    inp.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); runSourceSearch(inp.value); }
      else if (e.key === 'Escape') { inp.value = ''; runSourceSearch(''); }
    });
    inp.addEventListener('input', function () {
      SRC.input = inp.value;
      if (srcTimer) { clearTimeout(srcTimer); }
      var v = inp.value;
      srcTimer = setTimeout(function () { var n = norm(v).length; if (n >= 3 || n === 0) { runSourceSearch(v); } }, 900);
    });
    inp.addEventListener('focus', function () { SRC.focus = true; });
    inp.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== inp) { SRC.focus = false; } }, 0); });
    line.appendChild(inp);
    var go = document.createElement('button'); go.type = 'button'; go.className = 'oeg-src-btn'; go.title = 'Buscar';
    go.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i>';
    go.addEventListener('click', function (ev) { ev.stopPropagation(); runSourceSearch(inp.value); });
    line.appendChild(go);
    if (SRC.q) {
      var clr = document.createElement('button'); clr.type = 'button'; clr.className = 'oeg-chip'; clr.textContent = 'Quitar filtro';
      clr.style.setProperty('--oeg-c', '#6b7280');
      clr.addEventListener('click', function (ev) { ev.stopPropagation(); runSourceSearch(''); });
      line.appendChild(clr);
    }
    var note = null;
    if (SRC.status === 'loading') { note = 'Buscando tareas con «' + SRC.q + '»…'; }
    else if (SRC.status === 'error') { note = 'No se ha podido buscar: ' + SRC.msg; }
    else if (SRC.status === 'ok') {
      if (!Object.keys(SRC.keys).length) { note = 'Ninguna tarea tiene un fuente con «' + SRC.q + '».'; }
      else if (SRC.more) { note = 'Hay muchos fuentes con «' + SRC.q + '» y no se han leído todos: escribe más letras.'; }
    }
    if (note) { var nd = document.createElement('div'); nd.className = 'oeg-note'; nd.textContent = note; line.appendChild(nd); }
    if (SRC.focus) {
      setTimeout(function () { try { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* ignore */ } }, 0);
    }
    return line;
  }

  // ---- Solutions of a task shown by pages ---------------------------------------------------
  // Octo asks for the solutions 50 at a time (the server takes no more) and paints one page, so
  // the chips would only count that page. patcher.js leaves Octo's component in
  // window.__octoFiltersSol[id] (its list is "solutionsContainer" + id): with its task, the whole
  // task is read from the server (as the tree does) and counted.
  var solCounts = {};                    // "APP|TASK|total" -> { status: 'loading'|'ok'|'error', recs }

  /** Octo's component of a solutions list (or null). */
  function solutionsComponent(root) {
    var reg = window.__octoFiltersSol;
    if (!reg) { return null; }
    var id = root.id.slice('solutionsContainer'.length);
    if (reg[id]) { return reg[id]; }
    var keys = Object.keys(reg);
    return keys.length === 1 ? reg[keys[0]] : null;
  }

  /**
   * Octo's pager (and its «Total / Page Size» line) of a solutions list: hidden when patcher.js
   * has loaded every page into one list (page 1 then holds them all).
   */
  function solutionsPager(root, show) {
    var host = root.parentElement;
    while (host && host !== document.body && !host.querySelector('pagination')) { host = host.parentElement; }
    if (!host || host === document.body) { return; }
    var pg = host.querySelector('pagination');
    var box = pg;
    // Up to the element that holds only the pager and its «Total: N  Page Size: 50».
    while (box.parentElement && box.parentElement !== host && !box.parentElement.contains(root)) { box = box.parentElement; }
    box.classList.toggle('oeg-hidden', !show);
  }

  /**
   * A solutions list with more solutions than shown: { shown, total, page, loading, items }.
   * items: every solution of the task as [{ vals }], when read and Octo's list is not narrowed
   * by its own search or filter (then the totals differ and only the page is counted).
   */
  function solutionsPartial(container, shown) {
    var root = container.closest && container.closest('[id^="solutionsContainer"]');
    if (!root) { return null; }
    var comp = null, total = 0, page = 0, app = '', fix = '';
    try {
      comp = solutionsComponent(root);
      if (comp) {
        total = +comp.totalRecords || 0; page = +comp.currentPage || 0;
        app = String(comp.task.getApplicationCode() || '').trim(); fix = String(comp.task.getFixNumber() || '').trim();
      }
    } catch (e) { comp = null; }
    if (!comp) {
      // Without the hook: Octo's pager says that there are more pages, not how many solutions.
      return document.querySelector('pagination') ? { shown: shown, total: 0, page: 0 } : null;
    }
    solutionsPager(root, !comp.__oegAll);
    if (total <= shown) { return null; }
    var res = { shown: shown, total: total, page: page };
    if (!app || !fix) { return res; }
    var k = app + '|' + fix + '|' + total;
    var c = solCounts[k];
    if (!c) {
      c = solCounts[k] = { status: 'loading' };
      fetchTaskSolutions(app, fix).then(function (recs) { c.status = 'ok'; c.recs = recs; schedule(true); },
        function () { c.status = 'error'; schedule(true); });
    }
    res.loading = c.status === 'loading';
    if (c.status === 'ok' && c.recs.length === total) {
      res.items = c.recs.map(function (r) {
        var t = solType(r);
        return { vals: { env: norm(r.environmentCode).toUpperCase() || '?', type: classifyType(t), otype: exactType(t) } };
      });
    }
    return res;
  }

  function treeKey(app, fix) { return app + '|' + fix; }

  /** The element that really holds the text of the task title. */
  function titleTextElement(a) {
    var walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null);
    for (var tn = walker.nextNode(); tn; tn = walker.nextNode()) {
      if (norm(tn.nodeValue) && !(tn.parentElement && tn.parentElement.closest('.oeg-tinfo'))) { return tn.parentElement || a; }
    }
    return a;
  }

  /** Colour of the text of the task title. */
  function titleTextColor(a) {
    return window.getComputedStyle ? getComputedStyle(titleTextElement(a)).color : '';
  }

  /** The task title in the colour of octoFilters.arbolColores.tarea, if there is one. */
  function colorTaskTitle(a) {
    if (!TREE_COLORS.task || !a) { return; }
    var el = titleTextElement(a);
    if (el === a) {
      // The title text is right in the link: [APP ESTADO PROGRAMADOR] keeps the colour it had.
      var info = a.querySelector('.oeg-tinfo');
      if (info && !info.hasAttribute('data-oeg-c0') && window.getComputedStyle) {
        info.setAttribute('data-oeg-c0', getComputedStyle(info).color);
        info.style.setProperty('color', info.getAttribute('data-oeg-c0'), 'important');
      }
    }
    // Compared with a mark: the browser gives back «#6CB6FF» or «var(...)» in other words (rgb...).
    if (el.getAttribute('data-oeg-tc') !== TREE_COLORS.task || !el.style.getPropertyValue('color')) {
      el.style.setProperty('color', TREE_COLORS.task, 'important');
      el.setAttribute('data-oeg-tc', TREE_COLORS.task);
    }
  }

  function toggleTree(app, fix) {
    var k = treeKey(app, fix);
    var t = treeState[k] || (treeState[k] = { open: false, closed: {} });
    t.open = !t.open;
    treeSeq++;
    // Read again on every opening: a Checkout / Promote / Move may have changed the sources.
    if (t.open) { loadTree(t, app, fix); }
    schedule(true);
  }

  /** Reads the task's sources; while a reload runs, the tree keeps showing the ones it had. */
  function loadTree(t, app, fix) {
    if (t.busy) { return; }
    t.busy = true;
    t.loadedAt = Date.now();
    if (t.status !== 'ok') { t.status = 'loading'; }
    fetchTaskSolutions(app, fix).then(function (recs) {
      t.busy = false; t.status = 'ok'; t.recs = recs; treeSeq++; schedule(true);
    }, function (e) {
      t.busy = false;
      if (t.status !== 'ok') { t.status = 'error'; t.msg = (e && e.message) || String(e); }
      treeSeq++; schedule(true);
    });
  }

  /** Reads again the sources of every open tree (back to the list, or Octo's refresh). */
  var lastTreeReload = 0;
  function reloadOpenTrees() {
    var now = Date.now();
    if (now - lastTreeReload < 2000) { return; }
    lastTreeReload = now;
    Object.keys(treeState).forEach(function (k) {
      var t = treeState[k], p = k.split('|');
      if (t.open) { loadTree(t, p[0], p[1]); }
    });
  }

  if (TASK_TREE) {
    window.addEventListener('focus', reloadOpenTrees);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { reloadOpenTrees(); } });
    // Octo's refresh button (title / tooltip «Refresh»).
    document.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[title],[aria-label],[ngbtooltip],[mattooltip]');
      if (!el || (el.closest && el.closest('.oeg-tree, .oeg-tree-menu'))) { return; }
      var tip = el.getAttribute('title') || el.getAttribute('aria-label') || el.getAttribute('ngbtooltip') || el.getAttribute('mattooltip') || '';
      var ic = el.querySelector && el.querySelector('i');
      if (/refresh|reload|actualizar/i.test(tip) || (ic && /fa-(rotate|arrows-rotate|sync|refresh)/.test(ic.className))) {
        lastTreeReload = 0;
        setTimeout(reloadOpenTrees, 300);
      }
    }, true);
  }

  function solName(r) { return r.memberCode || r.iFSObjectCode || r.objectCode || '?'; }
  function solType(r) { return (r.objectType || '') + (r.objectAttribute ? '.' + r.objectAttribute : ''); }
  // A member of a source file with another name (copys: QCPYSRC / MICOPY) comes as *FILE.PF, like
  // the data files: Octo's Solutions tab shows it as «QCPYSRC (MICOPY)». Its own group, here.
  function solFile(r) {
    var o = String(r.objectCode || '').trim(), m = String(r.memberCode || '').trim();
    return o && m && o !== m ? o : '';
  }
  function solGroup(r) { var f = solFile(r); return (solType(r) || '?') + (f ? ' · ' + f : ''); }
  function solLine(r) {
    var desc = norm(r.memberText || r.objectDescription || '');
    var f = solFile(r);
    return solName(r) + (f ? ' (' + f + ')' : '') + ' [' + [r.environmentCode, r.statusField, solType(r)].filter(Boolean).join(' - ') + ']' + (desc ? ' - ' + desc : '');
  }

  /** The tree of one task, as DOM. */
  function buildTree(k, t) {
    var box = document.createElement('div');
    box.className = 'oeg-tree';
    if (t.status === 'loading') { box.innerHTML = '<div class="oeg-tree-msg">Cargando fuentes…</div>'; return box; }
    if (t.status === 'error') { var em = document.createElement('div'); em.className = 'oeg-tree-msg'; em.textContent = 'No se han podido leer los fuentes: ' + t.msg; box.appendChild(em); return box; }
    var recs = t.recs || [];
    if (!recs.length) { box.innerHTML = '<div class="oeg-tree-msg">La tarea no tiene fuentes.</div>'; return box; }
    var byEnv = {};
    recs.forEach(function (r) { var e = r.environmentCode || '?'; (byEnv[e] = byEnv[e] || []).push(r); });
    var envs = Object.keys(byEnv).sort(function (a, b) { return (envInfo(a).idx - envInfo(b).idx) || (a < b ? -1 : a > b ? 1 : 0); });
    // «Fuente:» search: open the groups that hold the sources found (once per search).
    if (SRC.status === 'ok' && SRC.q && t.hitQ !== SRC.q) {
      t.hitQ = SRC.q;
      recs.forEach(function (r) {
        if (!sourceHit(r)) { return; }
        var e = r.environmentCode || '?';
        t.closed['env:' + e] = false;
        t.closed['type:' + e + ':' + solGroup(r)] = false;
      });
    }
    function node(cls, depth, text, gk, n) {
      var d = document.createElement('div');
      d.className = cls;
      var col = [TREE_COLORS.env, TREE_COLORS.type, TREE_COLORS.member][depth];
      if (col) { d.style.setProperty('color', col, 'important'); }
      d.style.paddingLeft = (depth * 14 + (gk ? 0 : 18)) + 'px';
      if (gk) {
        var open = !t.closed[gk];
        d.textContent = (open ? '▾ ' : '▸ ') + text + ' (' + n + ')';
        d.setAttribute('data-oeg-tg', gk);
      } else {
        d.textContent = text;
      }
      box.appendChild(d);
      return d;
    }
    envs.forEach(function (env) {
      var list = byEnv[env].slice().sort(function (a, b) { var x = solName(a), y = solName(b); return x < y ? -1 : x > y ? 1 : 0; });
      var info = envInfo(env);
      var gEnv = 'env:' + env;
      node('oeg-tree-grp', 0, 'En entorno ' + env + (info.label ? ' · ' + info.label : ''), gEnv, list.length);
      if (t.closed[gEnv]) { return; }
      // By exact type (*FILE.DSPF, *PGM.RPGLE...), alphabetically and closed, as in RDi.
      var byType = {};
      list.forEach(function (r) { var ty = solGroup(r); (byType[ty] = byType[ty] || []).push(r); });
      Object.keys(byType).sort().forEach(function (ty) {
        var gTy = 'type:' + env + ':' + ty;
        if (t.closed[gTy] === undefined) { t.closed[gTy] = true; }
        node('oeg-tree-grp', 1, ty, gTy, byType[ty].length);
        if (t.closed[gTy]) { return; }
        byType[ty].forEach(function (r) {
          var d = node('oeg-tree-src', 2, solLine(r));
          d.setAttribute('data-oeg-i', String(recs.indexOf(r)));
          if (sourceHit(r)) { d.classList.add('oeg-tree-hit'); }
          d.title = 'Doble clic para abrir el fuente';
        });
      });
    });
    return box;
  }

  /** Octo's bridge to VS Code commands (defined by Octo's own script in this page). */
  function commandExecutor() {
    try { if (typeof _vsCommandExecutor !== 'undefined' && _vsCommandExecutor) { return _vsCommandExecutor; } } catch (e) { /* next */ }
    var c = window._octoContext;
    return c && c.get ? c.get('context.property.command.executor') : null;
  }

  /** Double click on a source of the tree: our command hands it to Octo, which opens it as from Solutions. */
  function openTreeSource(rec, el) {
    var s = tdomsSession(), ex = commandExecutor();
    if (!rec || !s || !ex) { if (el) { el.title = 'No se puede abrir: falta la sesión de Octo (recarga la ventana).'; } return; }
    if (el) { el.classList.add('oeg-tree-opening'); setTimeout(function () { el.classList.remove('oeg-tree-opening'); }, 1500); }
    // Octo joins the first argument's items with ",": a single JSON text goes through untouched.
    ex.executeCommand(function () { /* the source opens in its tab */ }, 'octoFilters.abrirSolucion',
      [[JSON.stringify({ sol: rec, base: s.base, token: s.token })]]);
  }

  // ---- Right-click menu on a source of the tree ---------------------------------------------
  // The actions are those of the source's card in Octo's Solutions tab (component
  // "tdoms-task-solution", whose class the patcher leaves in window.__octoFiltersTS): a loose card
  // is made with the tree's source and the same method as its menu is called.
  var TREE_ACTIONS = [
    { label: 'Open with', icon: 'fa-regular fa-folder-open', children: [
      { id: 'solEditor', label: 'Solution Editor', icon: 'fa-solid fa-file-lines' },
      { id: 'cmpEditor', label: 'Component Editor', icon: 'fa-solid fa-pen-to-square' }
    ] },
    { sep: true },
    { id: 'checkout', label: 'Checkout', icon: 'fa-solid fa-download' },
    { id: 'promote', label: 'Promote', icon: 'fa-solid fa-rocket' },
    { id: 'move', label: 'Move', icon: 'fa-solid fa-right-left' },
    { sep: true },
    { id: 'bq', label: 'Add to Build Queue', icon: 'fa-solid fa-list-check' },
    { sep: true },
    { id: 'cmpProd', label: 'Compare with Production', icon: 'fa-solid fa-code-compare' },
    { id: 'cmpRev', label: 'Compare with Revision', icon: 'fa-solid fa-code-branch' }
  ];

  /** A loose Octo source card holding rec (the OMEROV1 record), with a live session if there is one. */
  function treeCard(rec) {
    var classes = [], err = null, fallback = null;
    if (window.__octoFiltersTS && window.__octoFiltersTS.forEach) { window.__octoFiltersTS.forEach(function (c) { classes.push(c); }); }
    // Any getter of the probe answers '': it only serves to learn the card's solution class.
    var probe = typeof Proxy === 'function' ? new Proxy({}, { get: function () { return function () { return ''; }; } }) : null;
    for (var i = 0; i < classes.length; i++) {
      try {
        var card = new classes[i]();
        var Sol = card.convertObjectOrDetailToSolution(probe).constructor;
        var sol = new Sol();
        sol = sol.fromMap(new Map(Object.keys(rec).map(function (key) { return [key, rec[key]]; }))) || sol;
        card.solution = sol;
        var ci = card.connectionInfo;
        if (ci && ci.getAccessToken && ci.getAccessToken()) { return card; }
        fallback = fallback || card;
      } catch (e) { err = e; }
    }
    if (fallback) { return fallback; }
    // No card class: Octo was opened before Octo-Filters patched it (e.g. just updated).
    throw err || new Error('Octo se abrió antes de actualizar Octo-Filters: recarga la ventana (Ctrl+Shift+P → «Developer: Reload Window»).');
  }

  function treeToast(text, x, y) {
    var d = document.createElement('div');
    d.className = 'oeg-tree-toast';
    d.textContent = text;
    d.style.left = Math.max(4, Math.min(x, window.innerWidth - 320)) + 'px';
    d.style.top = Math.max(4, y) + 'px';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 6000);
  }

  function runTreeAction(id, rec, x, y) {
    var card;
    try { card = treeCard(rec); } catch (e) { treeToast(String(e && e.message || e), x, y); return; }
    var ev = new Event('click');
    try {
      if (id === 'solEditor') { card.handleOpenSolutionEditor(); }
      else if (id === 'cmpEditor') { card.handleOpenComponentEditor(); }
      else if (id === 'checkout') { card.handleTransfer(card.TRANSFER_TYPE_CHECKOUT || 'Checkout', card.TRANSFER_METHOD_COPY || 'Copy'); }
      else if (id === 'promote') { card.handleTransfer(card.TRANSFER_TYPE_PROMOTE || 'Promote', card.TRANSFER_METHOD_MOVE || 'Move'); }
      else if (id === 'move') { card.handleTransfer(card.TRANSFER_TYPE_TRANSFER || 'Transfer', card.TRANSFER_METHOD_MOVE || 'Move'); }
      else if (id === 'bq') { card.handleAddToBuildQueue(ev); }
      else if (id === 'cmpProd') { card.handleCompareWithProduction(ev); }
      else if (id === 'cmpRev') { card.handleCompareWithRevision(ev); }
    } catch (e) { treeToast('Octo: ' + (e && e.message || e), x, y); return; }
    // Octo's handlers keep their errors in errorAlert (shown by the card, which here is not drawn).
    setTimeout(function () {
      var a = card.errorAlert;
      if (a) { treeToast('Octo: ' + (a.message || (a.asString && a.asString(true, true, false)) || a), x, y); }
    }, 2500);
  }

  function closeTreeMenu() {
    var m = document.querySelector('.oeg-tree-menu');
    if (m) { m.remove(); }
  }

  function openTreeMenu(rec, src, x, y) {
    closeTreeMenu();
    var probe = null;
    try { probe = treeCard(rec); } catch (e) { /* every item still tries, and says why it can't */ }
    var m = document.createElement('div');
    m.className = 'oeg-tree-menu';
    var head = document.createElement('div');
    head.className = 'oeg-tree-menu-head';
    head.textContent = solName(rec) + ' · ' + (rec.environmentCode || '');
    m.appendChild(head);
    function addItems(box, list) {
      list.forEach(function (a) {
        if (a.sep) { var s = document.createElement('div'); s.className = 'oeg-tree-menu-sep'; box.appendChild(s); return; }
        var it = document.createElement('div');
        it.className = 'oeg-tree-menu-item';
        var off = false;
        try {
          if (probe && a.id === 'checkout' && probe.canCheckout) { off = !probe.canCheckout(); }
          if (probe && (a.id === 'cmpProd' || a.id === 'cmpRev') && probe.isSourceAvailable) { off = !probe.isSourceAvailable(); }
        } catch (e) { off = false; }
        // Build Queue only from development (PRG): elsewhere the server does not find the source.
        if (a.id === 'bq' && BQ_ENVS.indexOf(String(rec.environmentCode || '').trim().toUpperCase()) < 0) {
          off = true;
          it.title = 'Solo para fuentes en desarrollo (' + BQ_ENVS.join(', ') + '): haz antes un Checkout';
        }
        if (off) { it.classList.add('oeg-off'); }
        var ic = document.createElement('i');
        ic.className = a.icon;
        it.appendChild(ic);
        it.appendChild(document.createTextNode(a.label));
        if (a.children) {
          // Submenu (Open with): opens on hover, to the right or, without room, to the left.
          it.classList.add('oeg-has-sub');
          var arrow = document.createElement('span');
          arrow.className = 'oeg-tree-menu-arrow';
          arrow.textContent = '▸';
          it.appendChild(arrow);
          var sub = document.createElement('div');
          sub.className = 'oeg-tree-menu oeg-tree-sub';
          addItems(sub, a.children);
          it.appendChild(sub);
          it.addEventListener('mouseenter', function () {
            var r = it.getBoundingClientRect();
            sub.classList.toggle('oeg-sub-left', r.right + 220 > window.innerWidth);
          });
          it.addEventListener('click', function (e) { e.stopPropagation(); });
          box.appendChild(it);
          return;
        }
        it.addEventListener('click', function (e) {
          e.stopPropagation();
          closeTreeMenu();
          if (off) { return; }
          src.classList.add('oeg-tree-opening');
          setTimeout(function () { src.classList.remove('oeg-tree-opening'); }, 1500);
          runTreeAction(a.id, rec, x, y);
        });
        box.appendChild(it);
      });
    }
    addItems(m, TREE_ACTIONS);
    ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'].forEach(function (ev) {
      m.addEventListener(ev, function (e) { e.stopPropagation(); if (ev === 'contextmenu') { e.preventDefault(); } });
    });
    document.body.appendChild(m);
    var r = m.getBoundingClientRect();
    m.style.left = Math.max(2, Math.min(x, window.innerWidth - r.width - 4)) + 'px';
    m.style.top = Math.max(2, Math.min(y, window.innerHeight - r.height - 4)) + 'px';
  }

  if (TASK_TREE) {
    document.addEventListener('mousedown', function (e) { if (!(e.target.closest && e.target.closest('.oeg-tree-menu'))) { closeTreeMenu(); } }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeTreeMenu(); } }, true);
    window.addEventListener('blur', closeTreeMenu);
    document.addEventListener('scroll', closeTreeMenu, true);
  }

  /** The ▸ before the task title and, when open, its tree at the end of the task. */
  function taskTree(task, app, fix) {
    var a = task.querySelector('a');
    var tog = task.querySelector('.oeg-tt');
    var old = task.querySelector('.oeg-tree');
    colorTaskTitle(a);
    if (!TASK_TREE || !a || !fix) {
      if (tog) { tog.remove(); }
      if (old) { old.remove(); }
      return;
    }
    var k = treeKey(app, fix);
    var t = treeState[k] || { open: false };
    // «Fuente:» search: the tasks found open their tree (once per search: the user may close it).
    if (SRC.status === 'ok' && SRC.keys[k] && t.srcQ !== SRC.q) {
      t = treeState[k] || (treeState[k] = { open: false, closed: {} });
      t.srcQ = SRC.q;
      if (!t.open) { t.open = true; t.bySearch = true; treeSeq++; loadTree(t, app, fix); }
    }
    if (!tog) {
      tog = document.createElement('span');
      tog.className = 'oeg-tt';
      tog.title = 'Ver los fuentes de la tarea';
      ['pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach(function (ev) { tog.addEventListener(ev, function (e) { e.stopPropagation(); }); });
      a.parentNode.insertBefore(tog, a);
      // Octo drew this task anew (its refresh, or the list read again): read the open tree again.
      if (t.open && treeState[k] && Date.now() - (t.loadedAt || 0) > 3000) { t.loadedAt = Date.now(); loadTree(t, app, fix); }
    }
    tog.setAttribute('data-oeg-k', k);
    tog.onclick = function (e) { e.stopPropagation(); e.preventDefault(); toggleTree(app, fix); };
    var mark = t.open ? '▾' : '▸';
    if (tog.textContent !== mark) { tog.textContent = mark; }
    // The colour of the task title (the task element itself has Octo's faint gray).
    var titleColor = titleTextColor(a);
    if (titleColor && tog.style.color !== titleColor) { tog.style.setProperty('color', titleColor, 'important'); }
    if (!t.open) { if (old) { old.remove(); } return; }
    if (old && titleColor && old.style.color !== titleColor) { old.style.setProperty('color', titleColor, 'important'); }
    var sig = k + '#' + treeSeq;
    if (old && old.getAttribute('data-oeg-sig') === sig && old.parentNode === task && !old.nextSibling) { return; }
    var box = buildTree(k, t);
    box.setAttribute('data-oeg-sig', sig);
    if (titleColor) { box.style.setProperty('color', titleColor, 'important'); }
    ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'].forEach(function (ev) {
      box.addEventListener(ev, function (e) {
        e.stopPropagation();
        if (ev === 'contextmenu') {
          var cs = e.target.closest && e.target.closest('[data-oeg-i]');
          if (cs) { e.preventDefault(); openTreeMenu(t.recs && t.recs[+cs.getAttribute('data-oeg-i')], cs, e.clientX, e.clientY); }
          return;
        }
        if (ev === 'dblclick') {
          var src = e.target.closest && e.target.closest('[data-oeg-i]');
          if (src) { e.preventDefault(); openTreeSource(t.recs && t.recs[+src.getAttribute('data-oeg-i')], src); }
          return;
        }
        if (ev !== 'click') { return; }
        var g = e.target.closest && e.target.closest('[data-oeg-tg]');
        if (g) { var gk = g.getAttribute('data-oeg-tg'); t.closed[gk] = !t.closed[gk]; treeSeq++; schedule(true); }
      });
    });
    if (old) { old.remove(); }
    task.appendChild(box);
  }

  function processTasks() {
    startOctoProgrammer();
    var lists = new Map();
    var present = {};
    var tasks = document.querySelectorAll(TASK_SELECTOR);
    Array.prototype.forEach.call(tasks, function (task) {
      var val = labelValue(task, TASK_APP_LABELS);
      if (!val) { return; }
      var app = norm(val.textContent).toUpperCase();
      if (!app) { return; }
      if (COLORIZE) {
        val.classList.add('oeg-envval');
        val.style.setProperty('--oeg-c', appInfo(app).color);
        val.style.setProperty('color', readableText(appInfo(app).color, val), 'important');
      }
      var progEl = labelValue(task, TASK_PROG_LABELS);
      var prog = progEl ? norm(progEl.textContent) : '';
      try { compactTask(task, COMPACT_TASKS, app, prog); } catch (e) { console.warn('[octo-env] task line', e); }
      var stEl = labelValue(task, ['status:']);
      var ta = task.querySelector('a');
      var title = '';
      if (ta) { Array.prototype.forEach.call(ta.childNodes, function (n) { if (!(n.nodeType === 1 && n.classList.contains('oeg-tinfo'))) { title += n.textContent; } }); }
      var fix = taskCode(norm(title));
      present[app + '|' + fix] = true;
      try { taskTree(task, app, fix); } catch (e) { console.warn('[octo-env] task tree', e); }
      addToList(lists, task, TASK_SELECTOR, { app: app, prog: prog || '(sin programador)', st: stEl ? norm(stEl.textContent).toUpperCase() : '', title: norm(title), fix: fix }, tasks.length === 1);
    });
    var missing = SRC.status === 'ok' ? Object.keys(SRC.keys).filter(function (k) { return !present[k]; }).sort() : [];
    if (missing.join() !== SRC.missing.join()) { SRC.missing = missing; }
    if (lists.size) {
      var progs = {};
      lists.forEach(function (items) { items.forEach(function (it) { progs[it.vals.prog] = true; }); });
      checkStartTasks(progs);
      lists.forEach(function (items, container) {
        // One task is enough (a programmer chosen on the server may have just one).
        if (taskBar && taskBar.parentNode !== container) { container.insertBefore(taskBar, container.firstChild); }
        layout(TASKS, container, items, 'card', 0, null);
        taskBar = container.querySelector(':scope > .oeg-bar') || taskBar;      });
      return;
    }
    // No tasks: keep the bar (and the programmer dropdown) usable below Octo's filters.
    if (!octoProgDD()) { return; }                       // not the Work Management view
    // The group headers of the last list (e.g. «PROGRAMADOR (1)») go too: no task is left under them.
    if (taskBar && taskBar.parentNode) {
      Array.prototype.forEach.call(taskBar.parentNode.querySelectorAll(':scope > .oeg-group'), function (g) { g.remove(); });
    }
    if (!taskBar || !isInside(taskBar, document.body)) {
      var row = octoFilterRow();
      if (!row || !row.parentNode) { return; }
      taskBar = taskBar || makeBar();
      row.parentNode.insertBefore(taskBar, row.nextSibling);
    }
    buildBar(TASKS, taskBar, { app: {}, prog: {} }, 0, { total: { app: 0, prog: 0 }, n: { app: {}, prog: {} } });
  }

  // ---- B) Tables with an "Environment" column -----------------------------
  /**
   * Tables left exactly as Octo draws them: those of dialogs where our bar and groups get in the way
   * (in «Disconnect Solutions» Octo shows «Disconnect Only / Delete Object and Source» only with
   * its own table). Found through the dialog title: the tables near it (a few levels up).
   */
  var UNTOUCHED_TITLES = ['Disconnect Solutions'];
  function untouchedTables() {
    var out = [];
    if (!document.evaluate) { return out; }
    UNTOUCHED_TITLES.forEach(function (title) {
      var res = document.evaluate('//*[normalize-space(text())="' + title + '"]', document.body, null,
                                  XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (var i = 0; i < res.snapshotLength; i++) {
        var box = res.snapshotItem(i);
        for (var up = 0; up < 8 && box && box !== document.body; up++) {
          var ts = box.querySelectorAll('table');
          if (ts.length) { Array.prototype.push.apply(out, ts); break; }
          box = box.parentElement;
        }
      }
    });
    return out;
  }

  function processTable(table) {
    var ths = table.querySelectorAll('thead th');
    var col = { environment: -1, type: -1, attribute: -1 };
    for (var i = 0; i < ths.length; i++) {
      var h = norm(ths[i].textContent).toLowerCase();
      if (col.hasOwnProperty(h) && col[h] < 0) { col[h] = i; }
    }
    var tbody = table.tBodies[0];
    if (col.environment < 0 || !tbody) { return; }
    // Rows equal in every column: all but the first (in Octo's original order) are duplicates.
    // With «Ocultar duplicados» ticked they are hidden and left out of groups and counts.
    var rows = Array.prototype.filter.call(tbody.children, function (tr) {
      return tr.tagName === 'TR' && !tr.classList.contains('oeg-group') && tr.cells.length > col.environment;
    });
    var firstOf = {}, dupRows = [];
    rows.forEach(function (tr, i) {
      var key = Array.prototype.map.call(tr.cells, function (td) { return norm(td.textContent); }).join('\u0001');
      var pos = tr.dataset.oegPos !== undefined ? +tr.dataset.oegPos : 1e9 + i;   // new rows: after the known ones
      var f = firstOf[key];
      if (!f) { firstOf[key] = { tr: tr, pos: pos }; return; }
      if (pos < f.pos) { dupRows.push(f.tr); firstOf[key] = { tr: tr, pos: pos }; } else { dupRows.push(tr); }
    });
    var items = [], dups = dupRows.length;
    rows.forEach(function (tr) {
      var dup = dupRows.indexOf(tr) >= 0;
      tr.classList.toggle('oeg-dup', dup && SOL.state.dedupe);
      if (dup && SOL.state.dedupe) { return; }
      var env = norm(tr.cells[col.environment].textContent).toUpperCase();
      var rawType = col.type >= 0 && tr.cells[col.type] ? norm(tr.cells[col.type].textContent) : '';
      if (col.attribute >= 0 && tr.cells[col.attribute] && norm(tr.cells[col.attribute].textContent)) {
        rawType += '.' + norm(tr.cells[col.attribute].textContent);
      }
      if (COLORIZE) { tr.classList.add('oeg-item'); }
      paint(tr, tr.cells[col.environment], env);
      items.push({ el: tr, vals: { env: env, type: classifyType(rawType), otype: exactType(rawType) } });
    });
    if (!items.length) { return; }   // also with one row: groups show its environment and type

    var bar = table.previousElementSibling;
    if (!bar || !bar.classList.contains('oeg-bar')) {
      bar = makeBar();
      table.parentNode.insertBefore(bar, table);
    }
    bar.dataset.oegTable = '1';
    bar.dataset.oegDups = String(dups);
    layout(SOL, tbody, items, 'row', ths.length || items[0].el.cells.length, bar);
  }

  // ---- Build Queue: sort by clicking a column header -------------------------
  // Tables with Status, Order, Object... and Job columns (Octo's Build Queue). Each click on a
  // header: first direction → the other one → Octo's own order again. Status and Date/Time start
  // with what is running / newest on top. Remembered between windows.
  var BQ_SORT = CFG.buildQueueSort !== false;
  var BQ_KEY = 'octoBqSort.v1';
  var BQ_COLS = ['status', 'order', 'object', 'location', 'type', 'attribute', 'date', 'time', 'job'];
  var BQ_DESC_FIRST = { status: 1, date: 1, time: 1 };
  // Status icon (Octo's getImage) → rank: higher = more «alive» (running first when descending).
  var BQ_STATUS = [
    ['fa-person-running', 6],         // *RUN
    ['fa-pause', 5],                  // *SUBM
    ['fa-hourglass', 4],              // *OPEN
    ['fa-lock', 3],                   // *HOLD
    ['fa-triangle-exclamation', 2],   // unknown status
    ['fa-xmark', 1],                  // *COMP with error / *TERM
    ['fa-check', 0]                   // *COMP *NORM
  ];
  var bqSort = (function () {
    var s = readState(BQ_KEY);
    return s && BQ_COLS.indexOf(s.col) >= 0 && (s.dir === 1 || s.dir === -1) ? { col: s.col, dir: s.dir } : { col: '', dir: 0 };
  })();

  // Date as Octo writes it (Intl.DateTimeFormat of the webview): the order of day, month and
  // year comes from that same format.
  var BQ_DATE_ORDER = (function () {
    try {
      return new Intl.DateTimeFormat().formatToParts(new Date(2001, 10, 22))
        .filter(function (p) { return p.type === 'year' || p.type === 'month' || p.type === 'day'; })
        .map(function (p) { return p.type; });
    } catch (e) { return ['month', 'day', 'year']; }
  })();

  function bqDateTime(dateText, timeText) {
    var n = (dateText.match(/\d+/g) || []);
    if (n.length < 3 || BQ_DATE_ORDER.length !== 3) { return -1; }
    var d = {};
    BQ_DATE_ORDER.forEach(function (k, i) { d[k] = +n[i]; });
    if (d.year < 100) { d.year += 2000; }
    var t = (timeText.match(/\d+/g) || []).map(Number);
    return ((d.year * 100 + d.month) * 100 + d.day) * 1e6 + ((t[0] || 0) * 100 + (t[1] || 0)) * 100 + (t[2] || 0);
  }

  function bqStatus(td) {
    var i = td && td.querySelector('i');
    var cl = i ? ' ' + i.className + ' ' : '';
    for (var k = 0; k < BQ_STATUS.length; k++) {
      if (cl.indexOf(' ' + BQ_STATUS[k][0] + ' ') >= 0) { return BQ_STATUS[k][1]; }
    }
    return -1;
  }

  function bqHeaderText(th) {
    return norm(Array.prototype.filter.call(th.childNodes, function (n) {
      return !(n.nodeType === 1 && n.classList.contains('oeg-bq-ind'));
    }).map(function (n) { return n.textContent; }).join('')).toLowerCase();
  }

  function processBuildQueue(table) {
    var ths = table.tHead ? table.tHead.querySelectorAll('th') : [];
    var col = {};
    for (var i = 0; i < ths.length; i++) {
      var h = ths[i].dataset.oegBqCol || bqHeaderText(ths[i]);
      if (BQ_COLS.indexOf(h) >= 0 && col[h] === undefined) { col[h] = i; }
    }
    if (col.status === undefined || col.order === undefined || col.object === undefined || col.job === undefined) { return; }
    var tbody = table.tBodies[0];
    if (!tbody) { return; }
    table.dataset.oegBq = '1';

    // Clickable headers with ▲ / ▼ on the sorted one.
    Object.keys(col).forEach(function (k) {
      var th = ths[col[k]];
      if (th.dataset.oegBqCol !== k) {
        th.dataset.oegBqCol = k;
        th.classList.add('oeg-bq-th');
        th.title = 'Ordenar por ' + norm(th.textContent) + ' (otro clic: al revés; otro: orden de Octo)';
        th.addEventListener('click', function () {
          if (bqSort.col !== k) { bqSort = { col: k, dir: BQ_DESC_FIRST[k] ? -1 : 1 }; }
          else if (bqSort.dir === (BQ_DESC_FIRST[k] ? -1 : 1)) { bqSort.dir = -bqSort.dir; }
          else { bqSort = { col: '', dir: 0 }; }
          try { localStorage.setItem(BQ_KEY, JSON.stringify(bqSort)); } catch (e) { /* sin persistencia */ }
          schedule(true);
        });
      }
      var ind = th.querySelector('.oeg-bq-ind');
      var mark = bqSort.col === k ? (bqSort.dir > 0 ? '▲' : '▼') : '';
      if (mark && !ind) { ind = document.createElement('span'); ind.className = 'oeg-bq-ind'; th.appendChild(ind); }
      if (ind && ind.textContent !== mark) { ind.textContent = mark; }
      if (ind && !mark) { ind.remove(); }
    });

    var rows = Array.prototype.filter.call(tbody.children, function (tr) {
      return tr.tagName === 'TR' && tr.cells.length >= ths.length && tr.cells.length > col.job;
    });
    if (rows.length < 2) { return; }
    // Octo's order: position of each row the first time it is seen (new rows go after the known ones).
    var seen = rows.filter(function (tr) { return tr.dataset.oegBqPos !== undefined; }).length;
    var next = seen ? Math.max.apply(null, rows.map(function (tr) { return +tr.dataset.oegBqPos || 0; })) + 1 : 0;
    rows.forEach(function (tr, i) { if (tr.dataset.oegBqPos === undefined) { tr.dataset.oegBqPos = String(seen ? next++ : i); } });

    var key = bqSort.col, dir = bqSort.dir;
    if (!key || col[key] === undefined) {
      if (!seen) { return; }   // nothing moved yet: the DOM is already in Octo's order
      key = ''; dir = 1;
    }
    function text(tr, k) { return col[k] === undefined || !tr.cells[col[k]] ? '' : norm(tr.cells[col[k]].textContent); }
    var items = rows.map(function (tr) {
      var it = { tr: tr, pos: +tr.dataset.oegBqPos, dt: bqDateTime(text(tr, 'date'), text(tr, 'time')) };
      if (key === 'status') { it.v = bqStatus(tr.cells[col.status]); }
      else if (key === 'order') { it.v = parseFloat(text(tr, 'order').replace(/[^\d.-]/g, '')) || 0; }
      else if (key === 'date' || key === 'time') { it.v = it.dt; }
      else if (key) { it.v = text(tr, key); }
      return it;
    });
    items.sort(function (a, b) {
      if (key) {
        var c = typeof a.v === 'string' ? a.v.localeCompare(b.v, undefined, { numeric: true, sensitivity: 'base' }) : a.v - b.v;
        if (c) { return c * dir; }
        if (key === 'status' && a.dt !== b.dt) { return (a.dt - b.dt) * dir; }   // same status: newest first
      }
      return a.pos - b.pos;
    });

    // Only move rows that are out of place.
    var ref = rows[rows.length - 1].nextSibling;
    for (var j = items.length - 1; j >= 0; j--) {
      var tr = items[j].tr;
      if (tr.nextSibling !== ref) { tbody.insertBefore(tr, ref); }
      ref = tr;
    }
  }

  /**
   * Sorts the Build Queue right away, inside the MutationObserver callback (before the browser
   * paints). While something is pending, Octo repaints the table every few seconds in its own
   * order; waiting for the debounced run() showed that order for a moment (rows «dancing»).
   * Idempotent: once sorted it moves nothing, so its own moves end the loop.
   */
  function sortBuildQueuesNow() {
    if (!BQ_SORT) { return; }
    var ts = document.getElementsByTagName('table');
    for (var i = 0; i < ts.length; i++) {
      try { processBuildQueue(ts[i]); } catch (e) { console.warn('[octo-env] build queue', e); }
    }
  }

  // ---- Light / dark theme ---------------------------------------------------
  function parseColor(s) {
    var m;
    s = String(s || '').trim();
    if ((m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i))) {
      var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
      return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16), 1];
    }
    if ((m = s.match(/^rgba?\(([^)]+)\)$/i))) {
      var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    return null;
  }
  function luminance(c) { return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }

  /** Black or white text, whichever reads better on the given colour. */
  /** color mixed with white: f = 0 the same, 1 white. Returns #rrggbb (or color if unreadable). */
  function lighten(color, f) {
    var c = parseColor(color);
    if (!c) { return color; }
    var h = function (v) { var x = Math.round(v + (255 - v) * f).toString(16); return x.length < 2 ? '0' + x : x; };
    return '#' + h(c[0]) + h(c[1]) + h(c[2]);
  }

  /** WCAG relative luminance of [r, g, b]. */
  function relLum(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  /**
   * color as text on el's real background, readable with any theme: darker on light backgrounds,
   * lighter on dark ones, only as much as needed for a contrast of at least 4.5 (WCAG).
   */
  function readableText(color, el) {
    var c = parseColor(color);
    if (!c) { return color; }
    var bg = backgroundOf(el) || (isLightTheme() ? [255, 255, 255, 1] : [30, 30, 30, 1]);
    var lb = relLum(bg), toBlack = lb > 0.18;
    var hx = function (v) { var x = v.toString(16); return x.length < 2 ? '0' + x : x; };
    for (var k = 0; k <= 20; k++) {
      var t = k / 20;
      var m = [0, 1, 2].map(function (i) { return Math.round(toBlack ? c[i] * (1 - t) : c[i] + (255 - c[i]) * t); });
      var lc = relLum(m);
      if ((Math.max(lc, lb) + 0.05) / (Math.min(lc, lb) + 0.05) >= 4.5) { return '#' + m.map(hx).join(''); }
    }
    return toBlack ? '#000000' : '#ffffff';
  }

  function textOn(color) {
    var c = parseColor(color);
    return c && luminance(c) > 0.6 ? '#111111' : '#ffffff';
  }

  /** First opaque background colour from el upwards. */
  function backgroundOf(el) {
    while (el && el.nodeType === 1) {
      var c = parseColor(getComputedStyle(el).backgroundColor);
      if (c && c[3] > 0.5) { return c; }
      el = el.parentElement;
    }
    return null;
  }

  /** Light theme? Real background behind our toolbar/cards first; VS Code theme class as fallback. */
  function isLightTheme() {
    var probes = [document.querySelector('.oeg-bar'), document.querySelector(CARD_SELECTOR), document.body];
    for (var i = 0; i < probes.length; i++) {
      var bg = probes[i] && backgroundOf(probes[i]);
      if (bg) { return luminance(bg) > 0.55; }
    }
    var cl = document.body.classList;
    return cl.contains('vscode-light') || cl.contains('vscode-high-contrast-light');
  }

  // ---- Light theme with a dark editor ---------------------------------------
  // A light theme can have dark editor colours (e.g. Light Modern plus the editor of a dark theme,
  // as the "Light Modern RDi" themes). VS Code gives every webview the editor's text colour
  // (light), and Octo, painted for a light theme, does not set its own on most texts: in Octo's
  // views of the side bar and panel (light background) that text is too light. And Octo leaves
  // its background transparent, so its tabs in the editor area show the dark editor background.
  // In all Octo windows the text takes the window's text colour (dark); in the tabs the page also
  // gets a white background, so they look like the views.
  var DARK_EDITOR = false;       // light theme with a dark editor (worked out in each run())
  var DARK_EDITOR_TAB = false;   // ... and this window is a tab of the editor area

  function editorBackground() {
    return parseColor(getComputedStyle(document.documentElement).getPropertyValue('--vscode-editor-background'));
  }

  /** true: a view of the side bar or panel; false: an editor tab; null: unknown. */
  function inWebviewView() {
    try {
      // The VS Code frame around this page says what the webview is for.
      return /[?&]purpose=webviewView(&|$)/.test(window.parent.location.search);
    } catch (e) { return null; }
  }

  function isDarkEditor() {
    var cl = document.body.classList;
    if (!cl.contains('vscode-light') && !cl.contains('vscode-high-contrast-light')) { return false; }
    var bg = editorBackground();
    return !!bg && luminance(bg) <= 0.45;
  }

  // Octo's light theme gives most texts (rows, tabs, headers) its own gray, rgb(109 103 109), as an
  // inline style (sometimes !important). With these themes it is darkened to the window's text colour.
  var OCTO_GRAY = /(^|[;\s])color:\s*rgb\(109,? 103,? 109\)/;   // not background-color
  var OCTO_GRAY_SEL = '[style*="109, 103, 109"],[style*="109 103 109"]';

  /** Classes on <html> for the styles above (html.oeg-dk-text / html.oeg-dk-bg), and Octo's gray. */
  function applyDarkEditor() {
    var cl = document.documentElement.classList;
    if (cl.contains('oeg-dk-text') !== DARK_EDITOR) { cl.toggle('oeg-dk-text', DARK_EDITOR); }
    if (cl.contains('oeg-dk-bg') !== DARK_EDITOR_TAB) { cl.toggle('oeg-dk-bg', DARK_EDITOR_TAB); }
    if (DARK_EDITOR) {
      var fg = getComputedStyle(document.documentElement).getPropertyValue('--vscode-foreground').trim() || '#3b3b3b';
      Array.prototype.forEach.call(document.querySelectorAll(OCTO_GRAY_SEL), function (el) {
        if (!OCTO_GRAY.test(el.getAttribute('style') || '')) { return; }   // a background, not the text
        el.setAttribute('data-oeg-dkc', el.style.getPropertyPriority('color'));
        el.style.setProperty('color', fg, 'important');
      });
    } else {
      // Back to Octo's gray (theme changed while the window was open).
      Array.prototype.forEach.call(document.querySelectorAll('[data-oeg-dkc]'), function (el) {
        el.style.setProperty('color', 'rgb(109, 103, 109)', el.getAttribute('data-oeg-dkc'));
        el.removeAttribute('data-oeg-dkc');
      });
    }
  }

  // ---- «Títulos finos» with the RDi Colors themes --------------------------------
  // Octo's titles are bold and, in light mode, have an "engraved" shadow. With one of the themes
  // of IBM i: RDi Colors (Dark Modern / Dark Dimmed / Light Modern RDi Dark / Dimmed) they can be
  // shown with the weight of the rest of the text. On/off with the «Títulos finos» box of the task
  // list, which keeps it in the setting octoFilters.titulosFinos (default on) for every Octo window.
  var THIN_TITLES = CFG.thinTitles !== false;
  var RDI_THEME = false;   // worked out at the start of each run()

  function isRdiTheme() {
    var d = document.body.dataset;
    return /ibmi-rdi-colors/i.test(d.vscodeThemeId || '') || /(^|\s)RDi(\s|$)/.test(d.vscodeThemeName || '');
  }

  function applyThinTitles() {
    var cl = document.documentElement.classList, on = RDI_THEME && THIN_TITLES;
    if (cl.contains('oeg-thin') !== on) { cl.toggle('oeg-thin', on); }
  }

  /** The box of the task list: here at once, and in the setting (Octo runs the command for us). */
  function setThinTitles(on) {
    THIN_TITLES = on;
    applyThinTitles();
    schedule(true);
    try {
      if (typeof _vsCommandExecutor !== 'undefined') {   // Octo's bridge to VS Code commands
        _vsCommandExecutor.executeCommand(function () { /* nothing to do */ }, 'octoFilters.titulosFinos', [[on ? 'true' : 'false']]);
      }
    } catch (e) { console.warn('[octo-env] titulosFinos', e); }
  }

  var lastTheme = null;
  function applyTheme() {
    var light = isLightTheme();
    var fg = FIXED_FG || (light ? '#1f1f1f' : '#ffffff');
    var key = fg + '|' + light;
    if (key === lastTheme) { return; }
    lastTheme = key;
    document.body.classList.toggle('oeg-light', light);
    var r = document.documentElement.style;
    r.setProperty('--oeg-fg', fg);
    r.setProperty('--oeg-sel-bg', light ? '#ffffff' : '#2b2b2b');
    r.setProperty('--oeg-sel-bd', light ? '#bbbbbb' : '#555555');
  }

  // ---- Observe Angular re-renders -----------------------------------------
  var timer = null, busy = false, observer = null;
  var OBS = { childList: true, subtree: true, characterData: true };

  function run() {
    timer = null;
    busy = true;
    if (observer) { observer.disconnect(); }
    try {
      try {
        DARK_EDITOR = isDarkEditor();
        DARK_EDITOR_TAB = DARK_EDITOR && inWebviewView() === false;
      } catch (e) { DARK_EDITOR = DARK_EDITOR_TAB = false; }
      try { RDI_THEME = isRdiTheme(); } catch (e) { RDI_THEME = false; }
      addStyles();
      try { processCards(); } catch (e) { console.warn('[octo-env] cards', e); }
      try { clearOldTicks(); } catch (e) { console.warn('[octo-env] ticks', e); }
      try { processTasks(); } catch (e) { console.warn('[octo-env] tasks', e); }
      var skip = untouchedTables();
      Array.prototype.forEach.call(document.querySelectorAll('table'), function (t) {
        if (skip.indexOf(t) >= 0) { return; }
        try { processTable(t); } catch (e) { console.warn('[octo-env] table', e); }
        if (BQ_SORT) { try { processBuildQueue(t); } catch (e) { console.warn('[octo-env] build queue', e); } }
      });
      try { applyTheme(); } catch (e) { console.warn('[octo-env] theme', e); }
      try { applyDarkEditor(); } catch (e) { console.warn('[octo-env] dark editor', e); }
      try { applyThinTitles(); } catch (e) { console.warn('[octo-env] thin titles', e); }
      document.body.classList.toggle('oeg-all-loaded', !!window.__octoLoadedAll);
    } finally {
      busy = false;
      if (observer) { observer.observe(document.body, OBS); }
    }
  }

  function schedule(now) {
    if (timer) { clearTimeout(timer); }
    timer = setTimeout(run, now ? 0 : 150);
  }

  function start() {
    observer = new MutationObserver(function () { if (!busy) { sortBuildQueuesNow(); schedule(false); } });
    observer.observe(document.body, OBS);
    // VS Code switches the body class (vscode-light / vscode-dark) when the theme changes.
    new MutationObserver(function () { schedule(false); })
      .observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-vscode-theme-name', 'data-vscode-theme-id'] });
    // ...and the theme colours (--vscode-*) on <html>, e.g. when only the editor colours change.
    new MutationObserver(function () { schedule(false); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    // Build Queue sorted: a row changes status only through its icon's class.
    if (BQ_SORT) {
      new MutationObserver(function (muts) {
        if (busy || !bqSort.col) { return; }
        for (var i = 0; i < muts.length; i++) {
          var t = muts[i].target;
          if (t.tagName === 'I' && t.closest && t.closest('table[data-oeg-bq]')) { sortBuildQueuesNow(); return; }
        }
      }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
    }
    schedule(true);
  }

  if (document.body) { start(); } else { document.addEventListener('DOMContentLoaded', start); }
})();
