# Octo-Filters

**[English](#english) · [Español](#español)**

> Unofficial extension: not made or endorsed by Remain Software.
> Extensión no oficial: no es de Remain Software ni está respaldada por ellos.

![Solutions tab grouped by environment and exact type](https://raw.githubusercontent.com/diegoorta4/Octo-Filters/main/images/solutions.png)

---

## English

See at a glance which environment each source of an **Octo** task (Remain Software TD/OMS) is in
and what kind of object it is, and filter or group by both. It also sorts and filters the task list.

### Solutions tab

- **Colour per environment:** bar on the left, soft background and the environment value in colour.
  - PRG (Development): blue
  - TEST (Test): purple
  - TESTC (Clone): yellow
  - TMP (Production): orange
  - Any other environment: grey
- **Tree:** grouped by **environment** and, inside, by Octo's **exact type** (`*PGM.RPGLE`,
  `*PGM.SQLRPGLE`, `*FILE.DSPF`, `*FILE.PF`...). Each source is indented under its headers, and
  every header folds and unfolds with a click.
- **One line per source:** the name followed by *(Location: LIBRARY)*. Environment, Status and Type
  are hidden, because the headers already show them.
- **Filter bar** above the list:
  - **☑ Filtros y agrupación** (filters and grouping): master switch. Unticked, the list looks
    exactly as Octo shows it.
  - **Entorno** (environment): `Todos · PRG · TEST · TESTC · TMP`, with the number of sources of each.
  - **Tipo** (type): `Todos · Pantallas · Programas · Ficheros · Impresos · Otros`
    (all, screens, programs, files, printer files, others).
  - Tick one, several or none (= all) in each row; both rows combine.
  - Tasks with more than 50 sources: Octo asks for them 50 at a time (the TD/OMS server takes no
    larger pages) and shows them by pages. The extension asks for every page and joins them in one
    list, without pager, so each type comes together and filters see the whole task (up to 500).
    Larger tasks stay by pages: the numbers count the whole task, read from the server; group headers
    say how many are on this page («*PGM.CLP (3 de 5)»), and a note warns that filtering and grouping
    only reach the page on screen.
- **Checkout / Promote / Move / Add to Build Queue per group:** four buttons on every group header.
  - They act on the **ticked** sources of that group (Octo's multi-select checkboxes) or, if none is
    ticked, on **all** visible sources of the group.
  - Each one asks for a second click to confirm.
  - Checkout and Promote then open Octo's Transfer wizard, where you review and confirm as usual.
    Add to Build Queue adds the sources straight away.
  - The buttons only drive Octo's own controls (multi-select switch, checkboxes and *Actions*
    menu). If multi-select was off, it is switched off again afterwards.
- **Add to Build Queue of one source:** on sources in PRG (development) only, an icon (list with a
  tick) after Octo's own icons on the source's line, same colour and size as them. One click adds only that source, whatever else is ticked.
- **Hide duplicates (tables such as Components):** a box next to «Filtros y agrupación». With Octo's
  «Merge Related Applications» on, a row can be listed twice; ticked, rows equal in every column are
  shown once (the number shows how many are repeated). It is remembered.
- **Locked sources:** the status (*LOCK…) and Octo's padlock stay on the name line; clicking the padlock unlocks, as in Octo.
- **Location on the type header:** when every source of a group is in the same library, it is shown once on the header instead of on each source.
- **Add to Build Queue from the editor:** right-click inside a source opened from an Octo task and
  choose «Add to Build Queue». Only that source is added. It needs one window reload after
  installing, and the source must be opened after that reload.
- **Line dates:** in sources opened from an Octo task, the change date (SRCDAT) of each line is
  shown before it, like «Show dates» in RDi. New or changed lines not saved yet show today's date,
  highlighted. It needs [Code for IBM i](https://marketplace.visualstudio.com/items?itemName=halcyontechltd.code-for-ibmi)
  connected to the same system; without it nothing is shown. Dates are read once, when the source
  is opened, never after saving. Switch them on or off with **Octo-Filters: show/hide line dates** (Shift+Alt+F2),
  or with **Show/Hide Date** in the editor's right-click menu.
- **Search by date:** like F14 «Search options» → «Search by date» in the 5250 source editor.
  **Octo-Filters: search by date…** (Shift+F2, or **Search by Date…** in the right-click menu)
  asks for less than, equal to, greater than or between two dates. Matching lines are highlighted
  and marked on the scroll bar; **Alt+F3** / **Shift+Alt+F3**, or the ↑ ↓ buttons at the top right
  of the editor and in the status bar, go to the next / previous one,
  wrapping around. Clicking the search in the status bar lists every matching line (date, number
  and text) to jump to, change or clear the search. It uses the dates already read; unsaved lines
  count as today.
- **Light or dark theme:** texts turn black or white to match Octo's real background.
- **Light theme with a dark editor** (such as the *Light Modern RDi* themes of *IBM i: RDi Colors*):
  Octo's tabs get a white background and Octo's texts the dark text color of the window, instead of
  the light editor text and Octo's own light gray. Other themes are not affected.

### Task list (Work Management)

![Task list grouped by programmer](https://raw.githubusercontent.com/diegoorta4/Octo-Filters/main/images/tasks.png)

- **☑ Ordenar y filtrar** (sort and filter): sorts tasks by application; unticked, the list looks as
  Octo shows it.
- **Agrupar por** (group by): none, application, programmer, or both.
- **Ordenar por** (sort by): application and task number (Octo's order), task number (highest or lowest first), status, title or **RDI** (the same order as RDi's task list); inside each group when grouped. Remembered.
- **Títulos finos** (thin titles): only with a color theme of *IBM i: RDi Colors* (Dark Modern RDi, Dark Dimmed RDi, Light Modern RDi Dark or Dimmed). On (default): Octo's titles without bold or the "engraved" shadow of the light mode, task titles with the weight of the sources of a task. Applies to every Octo window and is kept in the `octoFilters.titulosFinos` setting; a task already open in a tab shows the change when opened again.
- **Sources tree:** an arrow ▸ before each task unfolds its sources below it, as in RDi: by
  environment and, inside, by exact type (`*FILE.DSPF`, `*PGM.RPGLE`…), closed at first. Each
  source shows `NAME [ENVIRONMENT - STATUS - TYPE] - description`; **double click** opens it as from
  Octo's Solutions tab. Turned off with `octoFilters.arbolTareas`. The colours of the task title and of
  each level of the tree (environment, type, member) come from a palette, chosen in a drop-down with
  `octoFilters.arbolPaleta` (*From the theme* by default, Dark, Pastel, Light or No colours); single
  levels can be changed over it with `octoFilters.arbolColores`, which has VS Code's colour picker.
  Easier: the **Octo-Filters: task tree colours…** command, with a sample of each colour.
  **Right click** on a source: Open with (Solution Editor, Component Editor), Checkout, Promote, Move,
  Add to Build Queue, Compare with Production and Compare with Revision, as in its Solutions menu.
  The tree is read again when unfolded, when going back to the list and on Octo's refresh.
- **Fuente** (source): type a program name, or part of it (e.g. `PDP200`), and press Enter. The list
  keeps the tasks that have a source with that name, with their tree open on it. It searches where you
  are, with Octo's filters as they are: Current = your tasks, All = everybody's (all the pages are loaded).
  Esc or «Quitar filtro» go back to the usual list.
- **App:** filter by application, with the number of tasks of each.
- **Programador** (programmer): dropdown with search; tick up to 5 programmers. Their tasks are
  listed together, in the order you ticked them.
- **All the tasks of the ticked programmers:** Octo loads tasks 50 at a time. With programmers ticked,
  the extension makes Octo fetch every page and keeps only their tasks, in a single list.
- On start, Octo's own *Programmer* dropdown is set to **Current**; ticking programmers sets it to
  **All**, and clearing the filter sets it back to **Current**.

### Build Queue

- **Sort by any column:** click a column header (Status, Order, Object, Location, Type, Attribute,
  Date, Time, Job). Another click reverses the order, and another goes back to Octo's order. The
  sorted column shows ▲ or ▼.
- **Status** puts what is running on top (running, submitted, open, held, warning, error and, last,
  finished OK), newest first within each status. **Date** and **Time** sort by date and time
  together, newest first.
- A row that changes status is moved to its place by itself. The chosen order is remembered. Only
  the rows Octo has loaded (the page shown) are sorted.

### Settings

`File → Preferences → Settings`, search for **Octo-Filters**. Environments, type categories,
applications and their colours can be changed there; every feature can be switched off.
Setting descriptions are shown in English or Spanish, following VS Code's display language.

### How it works

Octo injects `script-injection/plugin_webview_bridge_injection.html` into all its views. The
extension appends a small script to that file (between `OCTO-FILTERS` markers) that only changes
what is shown on screen. To load every page of the task list it also adds a few lines to Octo's
`dist/octo-app/main*.js` (between `/*OCTO-FILTERS:ALL*/` markers). Nothing is changed on the IBM i.
Everything is undone with the command **Octo-Filters: quitar** or when the extension is
uninstalled, and re-applied after Octo updates.

---

## Español

Distingue de un vistazo en qué entorno está cada fuente de una tarea en **Octo**
(Remain Software TD/OMS) y de qué tipo es, y filtra o agrupa por ambos. También ordena y filtra la
lista de tareas.

### Pestaña Solutions

En la pestaña **Solutions** de una tarea, y en las tablas de Octo con columna *Environment*:

- **Color por entorno:** barra a la izquierda, fondo suave y valor del entorno en color.
  - PRG (Desarrollo): azul
  - TEST (Pruebas): morado
  - TESTC (Clon): amarillo
  - TMP (Producción): naranja
  - Cualquier otro entorno: gris
- **Árbol:** agrupado por **entorno** y, dentro, por el **type exacto** de Octo (`*PGM.RPGLE`,
  `*PGM.SQLRPGLE`, `*FILE.DSPF`, `*FILE.PF`...), con el color de su categoría. Cada fuente sale
  sangrado debajo de sus cabeceras, y cada cabecera se pliega y despliega con un clic.
- **Una línea por fuente:** el nombre y, a su derecha, *(Location: LIBRERÍA)*. Environment, Status y
  Type se ocultan, porque ya salen en las cabeceras (ajuste `fuentesEnUnaLinea`).
- **Barra de filtros** encima de la lista:
  - **☑ Filtros y agrupación**: casilla general. Desmarcada, la lista se ve tal cual la muestra Octo:
    orden original, sin grupos y sin ocultar nada.
  - **Entorno:** `Todos · PRG · TEST · TESTC · TMP`, con el número de fuentes de cada uno.
  - **Tipo:** `Todos · Pantallas · Programas · Ficheros · Impresos · Otros`.
  - En cada fila se pueden marcar uno, varios o ninguno (= Todos). Las dos filas se combinan:
    por ejemplo, *Programas* de *PRG* y *TESTC*.
  - Tareas con más de 50 fuentes: Octo las pide de 50 en 50 (el servidor de TD/OMS no admite páginas
    más grandes) y las muestra por páginas. La extensión pide todas las páginas y las junta en una sola
    lista, sin paginador: cada tipo sale junto y los filtros ven toda la tarea (hasta 500).
  - Tareas de más de 500: siguen por páginas. Los números cuentan toda la tarea, leída del servidor; las cabeceras de grupo
    dicen cuántos de ellos hay en esta página («*PGM.CLP (3 de 5)»), y un aviso debajo de
    la barra recuerda que al filtrar y agrupar solo se ve la página actual. Si una búsqueda o el
    filtro de Octo reducen la lista, los números son solo de la página, y el aviso lo dice.
- **Checkout / Promote / Move / Add to Build Queue de un grupo:** cada cabecera de grupo lleva cuatro botones.
  - Actúan sobre los fuentes **marcados** de ese grupo (casillas de la selección múltiple de Octo).
    Si no hay ninguno marcado en el grupo, sobre **todos** los visibles del grupo (respetando los
    filtros de Entorno y Tipo). Los marcados de otros grupos se desmarcan.
  - Con la selección múltiple apagada no cuenta nada marcado: se coge todo el grupo. Al apagarla y
    volver a encenderla, las casillas salen desmarcadas (Octo las recordaba ocultas).
  - Activan la selección múltiple de Octo si hace falta y eligen la opción en su menú *Actions*:
    *Transfer → Checkout / Promote / Move* o *Add to Build Queue*.
  - Los tres piden confirmar con un segundo clic («¿Promote de N? Pulsa otra vez», «¿Añadir N?
    Pulsa otra vez»...); si no se pulsa otra vez en 4 segundos, se cancela.
  - Después, Checkout, Promote y Move abren el asistente de Transfer de Octo con todos ellos, y ahí se
    revisa y confirma como siempre. Add to Build Queue no tiene asistente en Octo: se añade directamente.
  - Si la selección múltiple estaba apagada, se vuelve a apagar al terminar; si la tenías
    encendida, se queda como estaba.
  - Se pueden quitar con el ajuste `botonesGrupo`.
- **Add to Build Queue de un solo fuente:** en los fuentes de **PRG** (desarrollo), al final de los
  iconos de Octo de su línea, hay un icono (lista con un check) del mismo color y tamaño que ellos.
  - **Un clic** lo añade directamente, sin confirmación: solo ese fuente, aunque haya otros marcados
    (esos se desmarcan).
  - Funciona igual que el botón de grupo: si la selección múltiple estaba apagada, se vuelve a apagar.
  - Se quita con el mismo ajuste `botonesGrupo`.
- Cada usuario conserva su elección (casilla, filtros, grupos plegados). La lista de tareas no:
  empieza siempre de cero al iniciar o recargar.
- **Ocultar duplicados (tablas como Components):** casilla junto a «Filtros y agrupación».
  - Con «Merge Related Applications» de Octo encendido (busca también en las aplicaciones
    relacionadas), Octo puede listar la misma fila dos veces.
  - Marcada, de las filas iguales en todas las columnas se ve solo la primera; las demás se ocultan y
    no cuentan en grupos ni filtros. Entre paréntesis, cuántas hay repetidas.
  - Se recuerda, y funciona también con «Filtros y agrupación» desmarcado.
- **Fuentes bloqueados:** el estado (*LOCK…) y el candado de Octo se ven en la línea del nombre; pulsar el candado desbloquea, igual que en Octo.
- **Location en la cabecera del tipo:** si todos los fuentes de un grupo están en la misma biblioteca, se ve una vez en la cabecera («(Location: DORMOD)») y no en cada fuente. Con bibliotecas distintas, cada fuente lleva la suya.
- **Add to Build Queue desde el editor:** clic derecho dentro de un fuente abierto desde una tarea de
  Octo → «Add to Build Queue». Añade solo ese fuente a la Build Queue de su tarea.
  - Tras instalar hay que recargar la ventana una vez, y abrir el fuente después de recargar.
  - Si no puede leer el objeto o la tarea del fuente, avisa y no añade nada (nunca la tarea entera).
- **Fechas de línea:** en los fuentes abiertos desde una tarea de Octo, delante de cada línea sale su
  fecha de modificación (SRCDAT), como «Mostrar fechas» en RDi.
  - Las líneas nuevas o cambiadas sin guardar llevan la fecha de hoy, resaltada; al deshacer vuelve
    la original.
  - Necesita [Code for IBM i](https://marketplace.visualstudio.com/items?itemName=halcyontechltd.code-for-ibmi)
    conectado a la misma máquina. Sin él no se ve nada (y no hace falta para lo demás).
  - Las fechas se leen una vez, al abrir el fuente, y nunca después de guardar (una lectura en ese
    momento choca con el guardado de Octo).
  - Al comparar con producción llevan fechas los dos lados; al comparar con una revisión, el de la
    tarea (si lo guardado en la revisión no coincide con lo que enseña Octo, ese lado sale sin
    fechas). La biblioteca se toma del título de la pestaña, así que hace falta el ajuste
    `tituloComparar` (activado por defecto).
  - Se encienden y apagan con **Octo-Filters: mostrar/ocultar fechas de línea** (Mayús+Alt+F2), o con
    **Mostrar/Ocultar Fecha** en el menú del botón derecho del editor.
- **Buscar por fecha:** como F14 «Opciones de búsqueda» → «Buscar por fecha» del editor 5250.
  - **Octo-Filters: buscar por fecha…** (Mayús+F2, o **Buscar por Fecha…** en el botón derecho del
    editor) pide cómo comparar (menor que, igual a, mayor que o entre) y la fecha: AA/MM/DD
    (como en el 5250), AAAA/MM/DD o AAMMDD (como en el margen). Debajo dice cómo la ha entendido.
  - Las líneas que cumplen se resaltan y se marcan en la barra de desplazamiento. **Alt+F3** va a la
    siguiente y **Mayús+Alt+F3** a la anterior, o las flechas ↑ ↓ que salen mientras hay búsqueda arriba
    a la derecha del editor (junto a la lista y ✕ para quitarla) y en la barra de estado. Al llegar al
    final sigue desde el principio.
  - En la barra de estado sale la búsqueda y en qué coincidencia estás («3/17»). Con un clic, la
    lista de todas las líneas que cumplen (fecha, número y texto) para ir a una; desde ahí también
    se cambia o se quita la búsqueda.
  - La búsqueda vale para todos los fuentes de Octo hasta que se quita. Usa las fechas ya leídas
    (no vuelve a leer el miembro); las líneas sin guardar cuentan con la fecha de hoy.
- **Tema claro u oscuro:** el texto de la barra y de las cabeceras se pone negro o blanco según el
  fondo real de Octo, y cambia solo si cambias de tema. El texto de los botones activos también se
  adapta al color de cada botón.
- **Tema claro con editor oscuro** (como los temas *Light Modern RDi* de *IBM i: RDi Colors*): las
  pestañas de Octo tienen fondo blanco y los textos de Octo toman el color oscuro de la ventana, en
  lugar del gris claro del editor y del gris propio de Octo. Con otros temas no cambia nada.

### Lista de tareas (Work Management, a la izquierda)

Encima de la lista de tareas aparece otra barra:

- **☑ Ordenar y filtrar**: ordena las tareas por aplicación (las de `octoFilters.apps` primero, en
  ese orden, y después el resto por orden alfabético). Dentro de cada aplicación se mantiene el orden
  de Octo. Desmarcada, la lista se ve tal cual la muestra Octo.
- **Agrupar por**: Sin agrupar, App, Programador, App y programador, o Programador y app.
  Las cabeceras se pliegan y despliegan con un clic.
- **Ordenar por**: App y nº de tarea (el orden de Octo: con ficheros, luego sin ficheros), Nº de tarea (mayor o menor primero), Estado, Título (A-Z) o **RDI** (el mismo orden que la lista de tareas de RDi). Con la lista agrupada, ordena dentro de cada grupo. Se recuerda.
- **Títulos finos**: solo con un tema de color de *IBM i: RDi Colors* (Dark Modern RDi, Dark Dimmed RDi, Light Modern RDi Dark o Dimmed). Marcada (por defecto): los títulos de Octo sin negrita ni la sombra «grabada» del modo claro, y los de las tareas con el grosor de los fuentes de una tarea. Vale para todas las ventanas de Octo y se guarda en el ajuste `octoFilters.titulosFinos`; una tarea ya abierta en pestaña lo muestra al volver a abrirla.
- **Árbol de fuentes**: una flecha ▸ delante de cada tarea despliega sus fuentes debajo, como en
  RDi: por entorno y, dentro, por tipo exacto (`*FILE.DSPF`, `*PGM.RPGLE`…), que salen cerrados.
  Cada fuente sale como `NOMBRE [ENTORNO - ESTADO - TIPO] - descripción`; con **doble clic** se abre
  como desde la pestaña Solutions de Octo. Se quita con `octoFilters.arbolTareas`. El color del título
  de la tarea y de cada nivel del árbol (entorno, tipo, miembro) sale de una paleta que se elige en un
  desplegable con `octoFilters.arbolPaleta` (*Según el tema* por defecto, Oscura, Pastel, Clara o Sin
  colores); encima, se puede cambiar algún nivel con `octoFilters.arbolColores`, con el selector de color.
  Más fácil: el comando **Octo-Filters: colores del árbol de tareas…**, con una muestra de cada color.
  Con el **botón derecho** sobre un fuente: Open with (Solution Editor, Component Editor), Checkout,
  Promote, Move, Add to Build Queue, Compare with Production y Compare with Revision, como en su menú
  de Solutions. El árbol se vuelve a leer al desplegarlo, al volver a la lista y al actualizar Octo.
- **Fuente:** escribe un programa, o parte (p. ej. `PDP200`), y pulsa Enter. La lista se queda con las
  tareas que tienen un fuente con ese nombre, con su árbol desplegado en él. Busca donde estás, con
  los filtros de Octo tal como estén: Current = tus tareas, All = las de todos (se cargan todas las
  páginas). Esc o «Quitar filtro» vuelven a la lista de siempre.
- **App:** `Todas · …`, con el número de tareas de cada una. Se pueden marcar una, varias o
  ninguna (= Todas). El valor de *App:* de cada tarea sale en el color de su aplicación.
- **Programador:** desplegable con todos los programadores (los del filtro *Current* de Octo y los
  de las tareas de la lista), con buscador. Se marcan con un ✓, hasta 5 a la vez
  (ajuste `maxProgramadores`). «Quitar filtro» vuelve a mostrarlos todos.
  - Marcar casillas no carga nada: la selección se aplica de una vez con **Filtrar**, al pulsar
    fuera o al volver a pulsar el desplegable. **Escape** la descarta.
  - Con programadores marcados, la lista sale ordenada por programador en el orden en que se
    marcaron y, dentro de cada uno, por App. El filtro de App se combina con el de programador.
  - Al marcar el primer programador, «Agrupar por» pasa a **Programador** (si la agrupación no lo
    incluía ya). Se puede cambiar después.
- **Todas las tareas de los programadores marcados:** Octo carga las tareas de 50 en 50 (el servidor
  de TD/OMS no admite páginas más grandes). Con programadores marcados, la extensión hace que Octo
  pida todas las páginas, se quede solo con las tareas de esos programadores y las muestre en una
  sola lista, sin paginador. Sin programadores marcados, la lista va como siempre, por páginas.
  Se puede desactivar con `tareasCargarTodas`.
- **Relación con el desplegable *Programmer* de Octo** (que filtra en el servidor):
  - Al iniciar o recargar, la lista empieza como al abrirla (sin filtros) y el de Octo se pone en
    **Current**.
  - Al marcar programadores en la extensión, el de Octo pasa a **All** (si no, solo llegarían las
    tareas de un programador).
  - Al quitar el filtro (o desmarcar el último), el de Octo vuelve a **Current**.
- Si no hay tareas que mostrar, la barra sigue funcionando y lo avisa.

### Build Queue

- **Ordenar por cualquier columna:** pinchando en su cabecera (Status, Order, Object, Location,
  Type, Attribute, Date, Time, Job). Otro clic invierte el orden y otro vuelve al orden de Octo. La
  columna ordenada lleva ▲ o ▼.
- **Status** pone arriba lo que está en marcha (en ejecución, enviado, abierto, retenido, con aviso,
  con error y, al final, terminado bien) y, dentro de cada estado, lo más reciente primero.
  **Date** y **Time** ordenan por fecha y hora juntas, lo más reciente primero.
- Si una fila cambia de estado, se recoloca sola. El orden elegido se recuerda. Se ordenan las filas
  que Octo tiene cargadas (la página que se ve).

### Tipos

El tipo se obtiene de la columna *Type* de Octo (`*PGM.RPGLE`, `*FILE.DSPF`...).
Se mira primero el atributo (RPGLE, DSPF, PF...) y, si no hay, el tipo de objeto (*PGM, *FILE...):

| Categoría | Incluye por defecto |
|-----------|---------------------|
| Pantallas | DSPF |
| Programas | RPGLE, SQLRPGLE, RPG, SQLRPG, RPG38, CLLE, CLP, CL, CBLLE, SQLCBLLE, CBL, *PGM, *SRVPGM, *MODULE |
| Ficheros  | PF, LF, PF38, LF38, TABLE, VIEW, INDEX, *FILE |
| Impresos  | PRTF |
| Otros     | todo lo demás |

### Uso

1. Instala la extensión (Marketplace, o Extensiones → `...` → **Install from VSIX...**).
2. Se aplica sola al arrancar VS Code. Cierra y vuelve a abrir la tarea en Octo.

Cuando Octo se actualiza, la extensión vuelve a aplicar el parche al arrancar VS Code.

### Ajustes

`Archivo → Preferencias → Configuración`, y busca **Octo-Filters**. Las descripciones salen en
español o en inglés, según el idioma de VS Code:

| Ajuste | Para qué |
|--------|----------|
| `octoFilters.entornos` | Entornos: código, etiqueta, color y orden de los grupos. Opcional `aclarado` (0-1): cuánto se aclara su color en cada nivel con «tonos por nivel» (por defecto 0.3) |
| `octoFilters.tipos` | Categorías de tipo: nombre, color y qué atributos o tipos de objeto incluye |
| `octoFilters.apps` | Aplicaciones de la lista de tareas: código, color y orden |
| `octoFilters.tareasOrdenarPorDefecto` | Estado inicial de la casilla «Ordenar y filtrar» de la lista de tareas |
| `octoFilters.tareasAgrupacionPorDefecto` | Agrupación inicial de la lista de tareas (ninguna, app, programador, app-programador, programador-app) |
| `octoFilters.maxProgramadores` | Máximo de programadores que se pueden marcar a la vez (5 por defecto) |
| `octoFilters.tareasCargarTodas` | Con programadores marcados, cargar todas las páginas y mostrar solo sus tareas en una sola lista (activado por defecto) |
| `octoFilters.tareasPorPagina` | Tareas que Octo pide de una vez en la lista de tareas. Experimental. 0 (por defecto) = como Octo, 50 por página. El servidor rechazó 200, 999 y 1000: si pruebas otro valor y la lista sale vacía, vuelve a 0 |
| `octoFilters.botonesGrupo` | Botones Checkout, Promote, Move y Add to Build Queue en las cabeceras de grupo de Solutions, e icono de Add to Build Queue en cada fuente (activado por defecto) |
| `octoFilters.ordenarBuildQueue` | Build Queue: ordenar pinchando en la cabecera de las columnas (activado por defecto) |
| `octoFilters.tituloComparar` | Comparar fuentes: la pestaña dice la biblioteca y el fichero de cada lado (activado por defecto) |
| `octoFilters.titulosFinos` | Con un tema de IBM i: RDi Colors: títulos de Octo sin negrita ni sombra «grabada». Es la casilla «Títulos finos» de la lista de tareas (activado por defecto) |
| `octoFilters.arbolTareas` | Lista de tareas: flecha ▸ para desplegar los fuentes de cada tarea en árbol; doble clic abre el fuente (activado por defecto) |
| `octoFilters.arbolPaleta` | Lista de tareas: paleta de colores del título de la tarea y de su árbol: `tema` (por defecto; tonos suaves con tema oscuro y más oscuros con tema claro, cambia sola), `oscura`, `pastel`, `clara` o `ninguna` (todo con el color del título, como antes de la 1.34.0) |
| `octoFilters.arbolColores` | Lista de tareas: cambia sobre la paleta el color del título de la tarea (`tarea`) o de algún nivel del árbol (`entorno`, `tipo`, `miembro`). Color CSS o del tema de VS Code (`charts.green`); en `settings.json`, con selector de color. Vacío: el de la paleta |
| `octoFilters.tareasEnUnaLinea` | Lista de tareas: cada tarea en una línea: título y «[APP ESTADO PROGRAMADOR]», sin la línea App / Status / Programmer (activado por defecto) |
| `octoFilters.fuentesEnUnaLinea` | Solutions: cada fuente en una línea (nombre + librería); oculta Environment, Status y Type (activado por defecto) |
| `octoFilters.colorear` | Colorear o no cada fuente según su entorno (y el valor App según su aplicación) |
| `octoFilters.tonosPorNivel` | Tonos por nivel: los grupos de debajo y los fuentes toman el color de su grupo principal, cada nivel un poco más claro. Activado por defecto |
| `octoFilters.filtrosActivosPorDefecto` | Estado inicial de la casilla «Filtros y agrupación» |
| `octoFilters.colorTexto` | Color del texto de la barra y de las cabeceras. `auto` (por defecto): negro con tema claro y blanco con tema oscuro. También admite un color fijo |
| `octoFilters.fechasLinea` | Fechas de línea (SRCDAT) en los fuentes abiertos desde Octo (activado por defecto). Necesita Code for IBM i |

Los valores «por defecto» solo cuentan la primera vez. Después manda lo que cada uno elija en la propia barra.

### Comandos

- **Octo-Filters: aplicar colores en Octo**
- **Octo-Filters: quitar (dejar Octo como estaba)**
- **Octo-Filters: colores del árbol de tareas…**: paleta y color de cada nivel del árbol, con muestras
- **Octo-Filters: mostrar/ocultar fechas de línea** (Mayús+Alt+F2)
- **Octo-Filters: buscar por fecha…** (Mayús+F2)
- **Octo-Filters: siguiente línea por fecha** (Alt+F3) y **anterior línea por fecha** (Mayús+Alt+F3)
- **Octo-Filters: lista de líneas por fecha**
- **Octo-Filters: quitar la búsqueda por fecha**

Al desinstalar la extensión, Octo también queda como estaba.

### Cómo funciona

Octo inserta el fichero `script-injection/plugin_webview_bridge_injection.html` en todas sus
ventanas. La extensión añade al final de ese fichero un pequeño script, entre marcadores
`OCTO-FILTERS`. El script cambia el aspecto (clases, colores y orden en pantalla). Los botones
Checkout / Promote / Move / Add to Build Queue de grupo solo pulsan controles de Octo (interruptor de
selección múltiple, casillas y menú *Actions*): la transferencia o el Build Queue los hace Octo.

Para cargar todas las páginas (`tareasCargarTodas`) añade unas líneas a la función de Octo que pide
las tareas (`dist/octo-app/main*.js`, entre los comentarios `/*OCTO-FILTERS:ALL*/` y
`/*OCTO-FILTERS:ALL-END*/`): si el script le da un filtro (hay programadores marcados), después de
la página 1 pide las siguientes, de 50 en 50, y se queda solo con las tareas que lo pasan.
Se quita borrando ese bloque, al desactivar el ajuste, con «Octo-Filters: quitar» o al desinstalar.

Para contar toda la tarea en Solutions, deja a mano el componente de la lista de soluciones de Octo
(`dist/octo-app/main*.js`, entre `/*OCTO-FILTERS:SOL*/` y `/*OCTO-FILTERS:SOL-END*/`), para saber
de qué tarea es; las soluciones las pide el script al servidor, de 50 en 50, como el árbol.
Además, en esa función, después de la página 1 pide las siguientes y las junta en una sola lista
(entre `/*OCTO-FILTERS:SALL*/` y `/*OCTO-FILTERS:SALL-END*/`). Se quita igual que lo demás.

Solo si se pone `tareasPorPagina` distinto de 0, cambia además un único número en el código de Octo
(`dist/octo-app/main*.js`: `recordsPerPage=50` pasa a `recordsPerPage=/*OCTO-FILTERS:50*/N`),
dejando el valor original anotado para poder deshacerlo. Con 0 (por defecto) el código de Octo no
se toca. No toca nada en el IBM i.

Las fechas de línea no tocan Octo: se pintan como decoración del editor. Las lee la conexión de
Code for IBM i, solo en lectura (`OVRDBF` + `SELECT` de SRCDAT y SRCDTA del miembro).

Es un apaño temporal, a la espera de que Remain Software incluya esta función en Octo.
El registro de lo que hace está en **Ver → Salida → Octo-Filters**.

*Las imágenes son de ejemplo, con datos inventados. / Images are examples with made-up data.*
