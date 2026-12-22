'use strict';
// Colores del árbol de la lista de tareas: paletas (octoFilters.arbolPaleta), colores propios
// (octoFilters.arbolColores) y el comando «Colores del árbol…» para elegirlos sin tocar el JSON.
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const LEVELS = [
  { key: 'tarea', label: 'Tarea', detail: 'Título de la tarea y su flecha ▸' },
  { key: 'entorno', label: 'Entorno', detail: '«En entorno PRG…»' },
  { key: 'tipo', label: 'Tipo', detail: '*FILE.DSPF, *PGM.RPGLE…' },
  { key: 'miembro', label: 'Fuentes', detail: 'Los miembros del árbol' }
];

// «tema» son variables CSS de media/octo-env.js: tonos suaves con un tema oscuro y esos mismos
// tonos, más oscuros, con uno claro. THEME_SWATCH repite sus valores para las muestras del comando.
const TREE_PALETTES = {
  tema: { tarea: 'var(--oeg-tree-tarea)', entorno: 'var(--oeg-tree-entorno)', tipo: 'var(--oeg-tree-tipo)', miembro: 'var(--oeg-tree-miembro)' },
  oscura: { tarea: '#6CB6FF', entorno: '#F69D50', tipo: '#DCBDFB', miembro: '#ADBAC7' },
  pastel: { tarea: '#6EE7B7', entorno: '#F9A8D4', tipo: '#FDE68A', miembro: '#CBD5E1' },
  clara: { tarea: '#0969DA', entorno: '#BC4C00', tipo: '#8250DF', miembro: '#57606A' },
  ninguna: { tarea: '', entorno: '', tipo: '', miembro: '' }
};
const THEME_SWATCH = {
  dark: { tarea: '#7DD3FC', entorno: '#FDBA74', tipo: '#C4B5FD', miembro: '#CBD5E1' },
  light: { tarea: '#0369A1', entorno: '#C2410C', tipo: '#6D28D9', miembro: '#475569' }
};
const PALETTE_INFO = {
  tema: { label: 'Según el tema', detail: 'Se adapta sola: tonos suaves con tema oscuro y más oscuros con tema claro' },
  oscura: { label: 'Oscura', detail: 'Para temas oscuros: azul, naranja, lila y gris' },
  pastel: { label: 'Pastel', detail: 'Para temas oscuros: verde menta, rosa, amarillo y gris claro' },
  clara: { label: 'Clara', detail: 'Para temas claros: azul, naranja, morado y gris oscuros' },
  ninguna: { label: 'Sin colores', detail: 'Todo con el color del título de la tarea, como antes de la 1.34.0' }
};

// Colores con nombre para elegir un nivel suelto.
const NAMED_COLORS = [
  { group: 'Para temas oscuros' },
  { name: 'Azul cielo', hex: '#7DD3FC' }, { name: 'Azul', hex: '#6CB6FF' },
  { name: 'Verde menta', hex: '#6EE7B7' }, { name: 'Verde', hex: '#8DDB8C' },
  { name: 'Amarillo', hex: '#FDE68A' }, { name: 'Melocotón', hex: '#FDBA74' },
  { name: 'Naranja', hex: '#F69D50' }, { name: 'Rosa', hex: '#F9A8D4' },
  { name: 'Rojo', hex: '#F47067' }, { name: 'Lavanda', hex: '#C4B5FD' },
  { name: 'Lila', hex: '#DCBDFB' }, { name: 'Gris claro', hex: '#CBD5E1' },
  { name: 'Gris', hex: '#ADBAC7' }, { name: 'Blanco', hex: '#FFFFFF' },
  { group: 'Para temas claros' },
  { name: 'Azul oscuro', hex: '#0969DA' }, { name: 'Verde oscuro', hex: '#1A7F37' },
  { name: 'Naranja oscuro', hex: '#BC4C00' }, { name: 'Rojo oscuro', hex: '#CF222E' },
  { name: 'Morado', hex: '#8250DF' }, { name: 'Gris oscuro', hex: '#57606A' },
  { name: 'Negro', hex: '#000000' }
];

/**
 * Un color de arbolColores en CSS. Un color del tema de VS Code (p. ej. `charts.blue` o
 * `textLink.foreground`) se pasa a su variable CSS: `var(--vscode-charts-blue)`.
 */
function cssColor(v) {
  const s = v == null ? '' : String(v).trim();
  if (s !== 'foreground' && !/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/.test(s)) { return s; }
  return 'var(--vscode-' + s.replace(/\./g, '-') + ')';
}

/** Colores del árbol: los de la paleta elegida y, encima, los que se hayan puesto en arbolColores. */
function treeColors(c) {
  const pal = TREE_PALETTES[c.get('arbolPaleta', 'tema')] || TREE_PALETTES.ninguna;
  const own = c.get('arbolColores', {}) || {};
  const out = {};
  for (const { key } of LEVELS) {
    const v = own[key] == null ? '' : String(own[key]).trim();
    out[key] = cssColor(v || pal[key]);
  }
  return out;
}

// ---- Comando «Colores del árbol…» ------------------------------------------------------------

/** Lo que vale un color CSS: #rgb(a), #rrggbb(aa), rgb()/hsl(), un nombre o un color del tema. */
function validColor(s) {
  return /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?)\([^()]+\)|[a-z]+|[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+)$/i.test(s);
}

function isDarkTheme() {
  const k = vscode.window.activeColorTheme.kind;
  return k === vscode.ColorThemeKind.Dark || k === vscode.ColorThemeKind.HighContrast;
}

/** El color de la muestra: '' sin color, '?' un color del tema (no se puede dibujar). */
function swatchColor(paletteKey, level, own) {
  if (own) { return /^(#|rgb|hsl)/i.test(own) || /^[a-z]+$/i.test(own) ? own : '?'; }
  if (paletteKey === 'tema') { return THEME_SWATCH[isDarkTheme() ? 'dark' : 'light'][level]; }
  return (TREE_PALETTES[paletteKey] || {})[level] || '';
}

/** Icono SVG con una muestra de cada color (uno = cuadrado; varios = franjas), en globalStorage. */
function swatchIcon(ctx, colors) {
  if (colors.includes('?')) { return new vscode.ThemeIcon('symbol-color'); }   // un color del tema
  const cols = colors.filter(Boolean);
  if (!cols.length) { return new vscode.ThemeIcon('circle-slash'); }
  const dir = path.join(ctx.globalStorageUri.fsPath, 'muestras');
  const name = cols.map((c) => c.replace(/[^0-9a-z]/gi, '')).join('-').toLowerCase() + '.svg';
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true });
    const w = 14 / cols.length;
    const rects = cols.map((c, i) => `<rect x="${1 + i * w}" y="1" width="${w}" height="14" fill="${c}"/>`).join('');
    fs.writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">${rects}` +
      '<rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="#888" stroke-width="1"/></svg>');
  }
  return vscode.Uri.file(file);
}

function paletteColors(key) {
  return LEVELS.map((l) => swatchColor(key, l.key, ''));
}

/** Elegir la paleta. Devuelve su clave, o undefined si se cancela. */
async function pickPalette(ctx, current) {
  const items = Object.keys(TREE_PALETTES).map((k) => ({
    key: k,
    label: PALETTE_INFO[k].label,
    description: k === current ? '(actual)' : '',
    detail: PALETTE_INFO[k].detail,
    iconPath: swatchIcon(ctx, paletteColors(k))
  }));
  const r = await vscode.window.showQuickPick(items, { title: 'Colores del árbol: paleta', placeHolder: 'Elige una paleta' });
  return r && r.key;
}

/** El color de la paleta para un nivel, en texto: «#CBD5E1», o los dos de «Según el tema». */
function paletteText(paletteKey, level) {
  if (paletteKey === 'tema') {
    const d = THEME_SWATCH.dark[level], l = THEME_SWATCH.light[level];
    return isDarkTheme() ? d + ' (con tema claro, ' + l + ')' : l + ' (con tema oscuro, ' + d + ')';
  }
  return (TREE_PALETTES[paletteKey] || {})[level] || 'el color del título de la tarea';
}

/** Lista de selección con el cursor ya en `active` (el color actual). */
function quickPick(items, opts, active) {
  return new Promise((resolve) => {
    const qp = vscode.window.createQuickPick();
    Object.assign(qp, opts, { items });
    if (active) { qp.activeItems = [active]; }
    let done = false;
    qp.onDidAccept(() => { done = true; resolve(qp.selectedItems[0]); qp.hide(); });
    qp.onDidHide(() => { if (!done) { resolve(undefined); } qp.dispose(); });
    qp.show();
  });
}

/** Elegir el color de un nivel. Devuelve el valor ('' = el de la paleta), o undefined si se cancela. */
async function pickLevelColor(ctx, level, own, paletteKey) {
  const items = [];
  const now = '  ✓ actual';
  const palItem = { value: '', label: 'Como la paleta', description: PALETTE_INFO[paletteKey].label + ': ' + paletteText(paletteKey, level.key) + (own ? '' : now),
    iconPath: swatchIcon(ctx, [swatchColor(paletteKey, level.key, '')]) };
  let active = own ? null : palItem;
  items.push(palItem);
  const custom = { value: null, label: 'Personalizado…', description: 'Escribir un color (#hex, rgb(), un nombre o un color del tema)',
    iconPath: new vscode.ThemeIcon('edit') };
  items.push(custom);
  for (const c of NAMED_COLORS) {
    if (c.group) { items.push({ label: c.group, kind: vscode.QuickPickItemKind.Separator }); continue; }
    const isNow = !!own && own.toUpperCase() === c.hex;
    const it = { value: c.hex, label: c.name, description: c.hex + (isNow ? now : ''), iconPath: swatchIcon(ctx, [c.hex]) };
    if (isNow) { active = it; }
    items.push(it);
  }
  if (own && !active) { custom.description = own + now; active = custom; }   // un color que no está en la lista
  const r = await quickPick(items, { title: 'Colores del árbol: ' + level.label, placeholder: level.detail }, active);
  if (!r) { return undefined; }
  if (r.value !== null) { return r.value; }
  const palHex = swatchColor(paletteKey, level.key, '');
  const typed = await vscode.window.showInputBox({
    title: 'Colores del árbol: ' + level.label,
    prompt: 'Color CSS (#facc15, rgb(250,204,21), orange) o del tema de VS Code (charts.green). Vacío: el de la paleta (' + paletteText(paletteKey, level.key) + ').',
    value: own || palHex || '',
    validateInput: (s) => (!s.trim() || validColor(s.trim()) ? null : 'No parece un color válido')
  });
  return typed == null ? undefined : typed.trim();
}

/**
 * Comando «Octo-Filters: Colores del árbol…». Cada cambio se guarda en los ajustes de usuario al
 * momento; `onChanged` se llama al cerrar si ha cambiado algo (para volver a parchear Octo una vez).
 */
async function chooseTreeColors(ctx, section, onChanged) {
  let changed = false;
  for (;;) {
    const c = vscode.workspace.getConfiguration(section);
    const pal = TREE_PALETTES[c.get('arbolPaleta', 'tema')] ? c.get('arbolPaleta', 'tema') : 'ninguna';
    const own = Object.assign({}, c.get('arbolColores', {}) || {});
    const hasOwn = LEVELS.some((l) => own[l.key]);
    const items = [
      { action: 'palette', label: 'Paleta: ' + PALETTE_INFO[pal].label, description: hasOwn ? 'con colores propios encima' : '',
        detail: PALETTE_INFO[pal].detail, iconPath: swatchIcon(ctx, paletteColors(pal)) },
      { label: 'Cambiar un nivel', kind: vscode.QuickPickItemKind.Separator }
    ];
    for (const l of LEVELS) {
      const v = own[l.key] ? String(own[l.key]) : '';
      items.push({ action: 'level', level: l, label: l.label, description: v ? v + '  (propio)' : 'de la paleta: ' + paletteText(pal, l.key),
        detail: l.detail, iconPath: swatchIcon(ctx, [swatchColor(pal, l.key, v)]) });
    }
    items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
    if (hasOwn) {
      items.push({ action: 'reset', label: 'Quitar los colores propios', description: 'Usar solo la paleta', iconPath: new vscode.ThemeIcon('discard') });
    }
    items.push({ action: 'settings', label: 'Abrir los ajustes', description: 'octoFilters.arbolPaleta y arbolColores', iconPath: new vscode.ThemeIcon('settings-gear') });

    const r = await vscode.window.showQuickPick(items, {
      title: 'Octo-Filters: colores del árbol de tareas',
      placeHolder: 'Elige qué cambiar (Esc para terminar)'
    });
    if (!r) { break; }
    if (r.action === 'settings') {
      await vscode.commands.executeCommand('workbench.action.openSettings', section + '.arbol');
      break;
    }
    if (r.action === 'palette') {
      const k = await pickPalette(ctx, pal);
      if (k && k !== pal) { await c.update('arbolPaleta', k, vscode.ConfigurationTarget.Global); changed = true; }
    } else if (r.action === 'level') {
      const v = await pickLevelColor(ctx, r.level, own[r.level.key] ? String(own[r.level.key]) : '', pal);
      if (v !== undefined && v !== (own[r.level.key] || '')) {
        own[r.level.key] = v;
        await c.update('arbolColores', own, vscode.ConfigurationTarget.Global);
        changed = true;
      }
    } else if (r.action === 'reset') {
      await c.update('arbolColores', undefined, vscode.ConfigurationTarget.Global);
      changed = true;
    }
  }
  if (changed && onChanged) { onChanged(); }
}

module.exports = { treeColors, chooseTreeColors };
