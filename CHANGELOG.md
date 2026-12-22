# Cambios

## 1.37.2

- **Add to Build Queue solo en desarrollo:** en el menú del clic derecho del árbol de tareas sale apagado si el fuente no está en desarrollo (PRG), y los botones de grupo de Solutions ya no lo ofrecen en los grupos de otros entornos. Desde TEST el servidor no encuentra el fuente y daba «… not found in fix». Como el icono de cada fuente, que ya salía solo en desarrollo.
- **Aviso más claro en el menú del árbol:** si Octo se abrió antes de actualizar Octo-Filters, el menú dice cómo recargar la ventana (Ctrl+Shift+P → «Developer: Reload Window»).

## 1.37.1

- **Copys separadas en el árbol de tareas:** los miembros de un fichero fuente con otro nombre (las copys de QCPYSRC) llegan como `*FILE.PF`, igual que los ficheros físicos, y se mezclaban con ellos. Ahora van en su propio grupo, «*FILE.PF · QCPYSRC», y cada línea dice el fichero, «MICOPY (QCPYSRC)», como en la pestaña Solutions.

## 1.37.0

- **Paletas para los colores del árbol:** nuevo ajuste `octoFilters.arbolPaleta`, un desplegable en los Ajustes de VS Code para elegir los colores del título de la tarea y de su árbol de fuentes sin escribir ningún código de color: **Según el tema** (por defecto), **Oscura**, **Pastel**, **Clara** o **Sin colores** (como antes de la 1.34.0).
- **Según el tema:** con un tema oscuro, tonos suaves (tarea azul cielo, entorno melocotón, tipo lavanda y fuentes gris claro); con uno claro, esos mismos tonos más oscuros, para que se lean sobre blanco. Cambia sola, al momento, al cambiar de tema. Cada opción del desplegable dice qué colores lleva.
- **Comando «Octo-Filters: colores del árbol de tareas…»** (Ctrl+Shift+P): una lista con la paleta y los cuatro niveles (tarea, entorno, tipo y fuentes), cada uno con una muestra de su color. Se elige la paleta, o el color de un nivel de una lista de colores con nombre (para tema oscuro y para tema claro) o escribiéndolo; también «Quitar los colores propios». Se guarda en los ajustes de usuario y, al cerrar la lista, ofrece recargar la ventana una sola vez.
- **`octoFilters.arbolColores` más fácil:** ahora cambia solo los niveles que se rellenen, encima de la paleta (los vacíos toman el de la paleta). En `settings.json` cada valor lleva al lado un cuadrado con su color y, al pasar el ratón por encima, el selector de color de VS Code. Al escribir el ajuste, el autocompletado ofrece plantillas ya rellenas (tema oscuro, tema claro o vacía). Además de cualquier color CSS, admite colores del tema de VS Code por su nombre, p. ej. `charts.green` o `textLink.foreground`.

## 1.36.2

- **Lista de tareas vacía sin cabeceras viejas:** cuando con los filtros no quedaba ninguna tarea (por ejemplo, buscando un fuente en Current que solo tiene otro programador), seguía saliendo la cabecera del grupo de antes, como «PROGRAMADOR (1)». Ahora se quita.
- **Desplegable de programador:** el botón «Filtrar» sale arriba, a la derecha del buscador (más corto), siempre a la vista aunque la lista sea larga. El recuento «N de 5 seleccionados» sigue abajo.

## 1.36.1

- **«Fuente:» busca donde estás:** la búsqueda respeta los filtros de arriba de Octo tal como estén y ya no los cambia. Con Current busca en tus tareas; con All, en las de todos (Octo carga todas las páginas de esa lista y se queda con las que tienen el fuente). Lo mismo con los filtros de aplicación y de estado: el estado de una tarea es el entorno en el que está, así que con el estado en PRG no salen las tareas ya subidas a pruebas; con Open sí.

## 1.36.0

- **Menú de un fuente en el árbol de tareas:** con el botón derecho sobre un fuente del árbol sale un menú con **Open with** (Solution Editor y Component Editor), **Checkout**, **Promote**, **Move**, **Add to Build Queue**, **Compare with Production** y **Compare with Revision**. Hacen lo mismo que en el menú de ese fuente en la pestaña Solutions de Octo (abren sus mismos asistentes). Checkout y los Compare salen apagados cuando Octo no los permite para ese fuente.
- **Buscar tareas por programa:** nuevo campo **«Fuente:»** en la lista de tareas, debajo de «Programador». Escribes un programa (o parte, p. ej. `PDP200`) y la lista se queda con las tareas que tienen un fuente con ese nombre, con su árbol desplegado y el fuente marcado. Busca en el servidor (miembro y objeto) y en las tareas de todos los programadores: Octo pasa a All, carga todas las páginas y se queda solo con esas tareas (con los filtros de Octo de arriba, p. ej. Open). Al quitarlo vuelve a Current. Enter o la lupa buscan; Esc o «Quitar filtro» lo quitan.
- **El árbol se actualiza:** los fuentes de una tarea se vuelven a leer al desplegarla, al volver a la lista (por ejemplo, tras cerrar el asistente de un Checkout) y al actualizar la lista de Octo. Antes se quedaban como la primera vez.

## 1.35.0

- **Solutions en una sola lista:** Octo pide las soluciones de una tarea de 50 en 50 (el servidor de TD/OMS no admite páginas más grandes: rechazó 150) y las muestra por páginas, ordenadas por nombre, así que en una tarea grande cada tipo salía repartido (3 CLP en la página 1, otro en la 2 y otro en la 3). Ahora, al abrir la pestaña, se piden todas las páginas y se juntan en una sola lista, sin paginador: los grupos, las pastillas y los filtros ven toda la tarea, como el árbol de la lista de tareas. Hasta 500 soluciones (10 páginas); con más, Octo sigue por páginas.
- **Tareas de más de 500 soluciones:** siguen por páginas, y en ellas las pastillas de Entorno y Tipo contaban solo la página que se ve («Todos (50)» en una tarea de 101). Ahora cuentan **toda la tarea**: la extensión lee todas sus soluciones del servidor, como el árbol de la lista de tareas. Las cabeceras de grupo dicen cuántos se ven de los que tiene la tarea («*PGM.CLP (3 de 5)»). Debajo sale un aviso: los números son de toda la tarea, pero al filtrar o agrupar solo se ve la página actual. Mientras se leen, o si no se pueden leer (p. ej. con una búsqueda o el filtro de Octo puestos), los números son los de la página y el aviso lo dice.

## 1.34.0

- **Colores del árbol de fuentes:** nuevo ajuste `octoFilters.arbolColores` para elegir el color del título de la tarea (`tarea`, también su flecha ▸) y de cada nivel de su árbol: `entorno`, `tipo` y `miembro`. Acepta cualquier color CSS (p. ej. `#facc15`); el que se deje vacío toma el color del título de la tarea, como hasta ahora (el de los enlaces del tema). Ejemplo en `settings.json`:

  ```json
  "octoFilters.arbolColores": { "tarea": "#22d3ee", "entorno": "#facc15", "tipo": "#a3e635", "miembro": "" }
  ```

## 1.33.0

- **Fuentes de la tarea en árbol:** en la lista de tareas, una flecha ▸ delante de cada tarea despliega sus fuentes debajo, como en RDi: por entorno y, dentro, por tipo exacto (`*FILE.DSPF`, `*PGM.RPGLE`…), que salen cerrados. Cada fuente muestra `NOMBRE [ENTORNO - ESTADO - TIPO] - descripción`; con **doble clic** se abre como desde la pestaña Solutions de Octo. Se quita con el ajuste `octoFilters.arbolTareas`.

## 1.32.0

- **Títulos finos:** nueva casilla «Títulos finos» en la lista de tareas, junto a «Agrupar por» y «Ordenar por». Solo sale con un tema de color de IBM i: RDi Colors (Dark Modern RDi, Dark Dimmed RDi, Light Modern RDi Dark o Dimmed). Marcada (por defecto), los títulos de Octo salen sin negrita ni la sombra «grabada» del modo claro, que los hacía parecer gruesos y algo borrosos: los de las tareas, con el grosor de los fuentes de una tarea. Vale para todas las ventanas de Octo y se guarda en el nuevo ajuste `octoFilters.titulosFinos`; una tarea ya abierta en pestaña lo muestra al volver a abrirla.

## 1.31.0

- **Tema claro con editor oscuro:** con un tema claro cuyo editor es oscuro (p. ej. los temas «Light Modern RDi» de IBM i: RDi Colors), las pestañas de Octo salían sobre el fondo negro del editor con los colores del modo claro (texto oscuro, sombra blanca y bocadillos ilegibles), y en las vistas de la barra lateral y del panel muchos textos salían en el gris claro del editor. Ahora el texto de Octo toma el color oscuro de la ventana (también el gris propio de Octo en filas, pestañas y cabeceras, que con estos temas se lee peor) y, en las pestañas, el fondo es blanco, como en las vistas.

## 1.30.1

- **Iconos de la tarea con su color:** en la lista de tareas en una línea, los iconos copiados (p. ej. la nube) salían sin el color que les da Octo. Ahora conservan su color.

## 1.30.0

- **Ordenar como RDi:** nueva opción «RDI» en «Ordenar por» de la lista de tareas: el mismo orden que la lista de tareas de RDi (por código de tarea como en el IBM i: las letras van antes que los números, así AA000 sale antes que A10001 y A10001 antes que A5253).

## 1.29.0

- **Ordenar las tareas:** nuevo desplegable «Ordenar por» al lado de «Agrupar por» en la lista de tareas: App y nº de tarea (como hasta ahora: primero con ficheros, luego sin ficheros, cada una en el orden de Octo), Nº de tarea (mayor o menor primero, sin separar por aplicación), Estado (PRG, TEST, TESTC, TMP…) o Título. Si la lista está agrupada, ordena dentro de cada grupo. La elección se recuerda.

## 1.28.0

- **Colores legibles con cualquier tema:** la aplicación y el estado de cada tarea, y el entorno de cada fuente, se oscurecen sobre fondo claro o se aclaran sobre fondo oscuro lo justo para leerse bien (contraste mínimo 4.5, el de las pautas de accesibilidad). Antes, con algunos temas claros, el azul de PRG o el amarillo del Clon casi no se veían.

## 1.27.0

- **Tareas en una línea:** en la lista de tareas desaparece la línea «App / Status / Programmer» y, al lado del título, sale «[APP ESTADO PROGRAMADOR]»: la aplicación en su color, el estado en el color de su entorno (PRG azul, TESTC amarillo, TMP naranja…) y el programador en el color del título, que sigue al tema claro u oscuro. Los iconos de esa línea (por ejemplo, el de tarea con ficheros) pasan detrás y funcionan igual. Se puede desactivar con el ajuste `tareasEnUnaLinea`.

## 1.26.0

- **Fechas de línea al comparar:** con «Compare with Production» salen las fechas en los dos lados, y con «Compare with Revision», en el de la tarea (la revisión guardada puede salir sin fechas). Antes, si el fuente no estaba abierto también en otra pestaña, «Mostrar/Ocultar Fecha» no hacía nada, porque Octo no dice de qué biblioteca es cada lado. Ahora se toma del título de la pestaña (ajuste `tituloComparar`).
- **Buscar por fecha:** al pasar el ratón por una línea, la fecha sale como se escribe en la búsqueda (AA/MM/DD); antes salía al revés (DD/MM/AA). Si se escribe una fecha futura, avisa de que el año va primero.

## 1.25.0

- **Comparar fuentes:** con «Compare with Production» y «Compare with Revision», la pestaña dice de dónde sale cada lado, en el mismo orden que los paneles: «MYPGM: PRODLIB/QRPGSRC ↔ DEVLIB/QRPGSRC». Con una revisión, también la fecha en que se guardó. Antes los dos lados llevaban el mismo nombre y no se distinguían.
- Se nota tras recargar la ventana. Se puede desactivar con el ajuste `tituloComparar`.

## 1.24.0

- **Tonos por nivel activados por defecto:** sin tocar nada, los grupos de debajo y los fuentes salen con el color de su entorno, cada nivel más claro.
- Nuevos colores por defecto: **Clon** en amarillo y **Producción** (TMP) en naranja, con sus tipos y fuentes algo más intensos para distinguirlos bien.
- Corregido: el valor `aclarado` de cada entorno no se tenía en cuenta.

## 1.23.0

- **Tonos por nivel** (ajuste `tonosPorNivel`, desactivado por defecto): los grupos de debajo y los fuentes toman el color de su grupo principal, cada nivel un poco más claro. Por ejemplo, Desarrollo en azul, el tipo en azul claro y los fuentes más claro aún.
- Cada entorno admite el valor opcional `aclarado` (de 0 a 1, por defecto 0.3) para decidir cuánto se aclara su color en cada nivel.

## 1.22.1

- Ajustes internos; sin cambios en el uso.

## 1.21.0

- **Build Queue ordenable por columnas:** pinchando en la cabecera de cualquier columna (Status, Order, Object, Location, Type, Attribute, Date, Time, Job) se ordena por ella; otro clic invierte el orden y otro vuelve al orden de Octo. La columna ordenada lleva ▲ o ▼.
- **Status** empieza con lo que está en marcha arriba (en ejecución, enviado, abierto, retenido, con aviso, con error y, al final, terminado bien) y, dentro de cada estado, lo más reciente primero. **Date** y **Time** ordenan por fecha y hora juntas, lo más reciente primero.
- Si una fila cambia de estado mientras está ordenada por Status, se recoloca sola. El orden elegido se recuerda. Ordena las filas que Octo tiene cargadas (la página que se ve).
- Se puede desactivar con el ajuste `ordenarBuildQueue`.

## 1.20.0

- **Buscar por fecha** en los fuentes abiertos desde Octo, como F14 «Opciones de búsqueda» → «Buscar por fecha» del editor 5250: menor que, igual a, mayor que o entre dos fechas. Las líneas que cumplen se resaltan, y se marcan en la barra de desplazamiento.
- Saltar de una a otra con **Alt+F3** (siguiente) y **Mayús+Alt+F3** (anterior), o con las flechas ↑ ↓ que salen, mientras hay búsqueda, arriba a la derecha del editor (donde el cuadro de Ctrl+F) y en la barra de estado; al llegar al final sigue desde el principio, como en el 5250. **Mayús+F2** (la F14 del 5250) abre la búsqueda. También en el botón derecho del editor: «Buscar por Fecha…».
- Atajo para mostrar u ocultar las fechas de línea: **Mayús+Alt+F2**. Las opciones «Mostrar/Ocultar Fecha» y «Buscar por Fecha…» del botón derecho muestran su atajo.
- **Lista de líneas por fecha** (clic en la barra de estado): todas las que cumplen, con su fecha, número y texto; al elegir una salta a ella. Desde la lista también se cambia o se quita la búsqueda.
- Usa las fechas que ya están en memoria: no vuelve a leer el miembro. Las líneas sin guardar cuentan con la fecha de hoy; las líneas sin fecha (SRCDAT 0) no cumplen nunca. Fechas como en el 5250 (AA/MM/DD) o como en el margen (AAMMDD). Años de dos dígitos como el IBM i: 40-99 → 19xx, 00-39 → 20xx.

## 1.19.6

- Las imágenes del README se ven también en el Marketplace (enlazadas desde GitHub), y la ficha enlaza al repositorio.

## 1.19.5

- Tarea que se queda sin fuentes (por ejemplo, tras un Disconnect): desaparecen la barra y las cabeceras de grupo que se quedaban vacías en Solutions.

## 1.19.4

- El diálogo **Disconnect Solutions** queda como lo dibuja Octo, sin barra de filtros ni grupos: con ellos desaparecían las opciones «Disconnect Only / Delete Object and Source from disk».

## 1.19.3

- Fechas de línea sin conexión: si Code for IBM i no está conectado, al encenderlas avisa de que hay que conectarse, y la Salida lo dice (antes no se veía nada y no decía por qué).

## 1.19.2

- «Mostrar/Ocultar Fecha» del botón derecho cambia el ajuste por sí mismo, sin depender de otro comando, y lo apunta en la Salida.

## 1.19.1

- Opción **Mostrar/Ocultar Fecha** en el menú del botón derecho del editor (fuentes abiertos desde Octo): enciende o apaga las fechas de línea.

## 1.19.0

- **Fuentes bloqueados:** con la tarjeta compacta, el estado y el candado de Octo se ven en la línea del nombre, entre paréntesis («(*LOCK 🔒)») y del mismo color que el nombre. Pulsar el candado hace lo mismo que el de Octo (desbloquear).

## 1.18.0

- **Fechas de línea** en los fuentes abiertos desde una tarea de Octo: delante de cada línea, su fecha de modificación (SRCDAT), como «Mostrar fechas» en RDi. Las líneas nuevas o cambiadas sin guardar llevan la fecha de hoy, resaltada.
- Necesita Code for IBM i conectado a la misma máquina; sin él no se ve nada. Lee el miembro una sola vez, al abrir el fuente, y nunca después de guardar.
- Nuevo ajuste `octoFilters.fechasLinea` (activado por defecto) y comando «Octo-Filters: mostrar/ocultar fechas de línea».

## 1.17.1

- El icono «Add to Build Queue» de cada fuente toma el color del primer icono de Octo (el ojo), no del último: ya no se pinta naranja o rojo cuando Octo avisa de posibles cambios de versión.

## 1.17.0
- **Location en la cabecera del tipo** (Solutions): si todos los fuentes de un grupo del último nivel están en la misma biblioteca, la cabecera muestra «(Location: LIB)» y los fuentes ya no la repiten. Si hay bibliotecas distintas, cada fuente conserva la suya. Sin agrupación, como antes.

## 1.16.0
- Nuevo botón de grupo **Move** en Solutions (entre Promote y Add to Build Queue): hace *Transfer → Move* de Octo con los fuentes marcados del grupo, o todos si no hay ninguno marcado. Como los demás, pide un segundo clic.

## 1.15.6
- Tareas con **un solo fuente**: ahora sí se reconoce la lista (antes se buscaba hasta la página entera) y salen la barra y los grupos de entorno y tipo.

## 1.15.5
- Con **un solo fuente** (en Solutions o en una tabla) también se muestran la barra y los grupos de entorno y tipo, para ver de un vistazo dónde está (p. ej. TMP · Producción).

## 1.15.4
- **Select All** con filtros: la casilla se queda marcada mientras estén marcados todos los fuentes que se ven, y al desmarcarla se desmarcan todos.

## 1.15.3
- **Select All** con filtros: si ya están marcados todos los fuentes que se ven, pulsarlo los desmarca todos (antes volvía a marcarlos y no había forma de desmarcar).

## 1.15.2
- **Select All** de Octo en Solutions respeta los filtros: al marcarlo, se desmarcan enseguida los fuentes que los filtros ocultan. Los de un grupo plegado sí cuentan (están dentro del filtro).

## 1.15.1
- Add to Build Queue del editor: busca el fuente abierto también si su ruta viene escrita de otra forma, y deja en la salida «Octo-Filters» qué ha encontrado (para ver por qué no reconoce un fuente).

## 1.15.0
- **Add to Build Queue en el clic derecho del editor**: en un fuente abierto desde una tarea de Octo,
  el menú contextual tiene «Add to Build Queue», que añade ese fuente a la Build Queue de su tarea
  (abre la vista Build Queue de Octo con el objeto, como su propio botón).
- Para saber la tarea y el objeto del fuente abierto, se deja visible la lista de fuentes abiertos de
  Octo (una línea marcada en su `dist/extension.js`, que se quita con «Octo-Filters: quitar» o al
  desinstalar). Hace falta recargar la ventana una vez.
- Si falta el objeto o la tarea, avisa y no añade nada (Octo añadiría la tarea entera).

## 1.14.0
- **Ocultar duplicados** en las tablas con columna Environment (p. ej. Components): casilla junto a
  «Filtros y agrupación». Con «Merge Related Applications» de Octo encendido, una fila puede salir dos
  veces; marcada, se ve solo la primera de las que son iguales en todas las columnas y las demás no
  cuentan en grupos ni filtros. El número entre paréntesis dice cuántas hay repetidas. Se recuerda.

## 1.13.4
- Icono de Add to Build Queue de un fuente: al pasar el ratón se pone **rosa** como los iconos de Octo.

## 1.13.3
- Icono de Add to Build Queue de un fuente: ahora es una **copia del botón del último icono de Octo**
  (el cohete), con sus mismas clases y estilo, y va **justo detrás de él**. Se localiza por su posición
  en pantalla (el que queda más a la derecha), sin contar el menú «...» de Octo. Antes no se
  encontraban los iconos porque son botones y quedaba a la izquierda del ojo.

## 1.13.2
- Icono de Add to Build Queue de un fuente: **un solo clic** lo añade (sin confirmación). Ahora encuentra
  los iconos de Octo aunque estén dibujados como SVG, así que queda a la derecha del último (el cohete)
  y con su mismo tamaño.

## 1.13.1
- Icono de Add to Build Queue de un fuente: **solo en los fuentes de PRG** (desarrollo), siempre al
  **final** de los iconos de Octo (también si Octo pinta uno después) y con su **mismo color y tamaño**.

## 1.13.0
- **Add to Build Queue de un solo fuente:** icono al final de la línea de cada fuente en Solutions,
  después de los iconos de Octo. Primer clic pide confirmar; el segundo añade solo ese fuente (los
  demás marcados se desmarcan). Usa el mismo camino que el botón de grupo y el ajuste `botonesGrupo`.

## 1.12.0
- Ajustes y comandos en **inglés y español**: VS Code muestra las descripciones en el idioma en que
  esté (`package.nls.json` en inglés, `package.nls.es.json` en español).
- **Tema claro:** el valor de entorno y de *App:* sale algo más oscuro para leerse bien sobre blanco.
  Los botones de grupo, al pasar el ratón o al pedir confirmación, ponen el texto negro o blanco
  según su color (antes, con ámbar o turquesa, costaba leerlo).
- Limpieza: fuera los estilos de un tercer nivel del árbol que ya no existe, comentarios de
  funciones quitadas y la parte del parche que añadía el enganche a la Build Queue (se mantiene
  solo la que lo borra si quedó de la 1.7.1–1.7.2).

## 1.11.8
- Icono propio de la extensión (`images/icon.png`): un árbol con cabeceras de color y filas
  sangradas, como la vista agrupada de Solutions. Sin cambios de funcionamiento.

## 1.11.7
- README en inglés y en español, con dos imágenes de ejemplo (datos inventados): la pestaña
  Solutions agrupada y la lista de tareas agrupada por programador.
- El paquete incluye las imágenes (`images/`). Sin cambios de funcionamiento.

## 1.11.6
- El sangrado se aplica al bloque entero de cada fuente (el de Octo, con su línea de puntos y la
  casilla de selección múltiple): la línea divisora empieza a la altura del fuente.

## 1.11.5
- Solutions: cada fuente sale sangrado un escalón más a la derecha que la cabecera de su type,
  para que se vea dentro del árbol. Con «Filtros y agrupación» desmarcada, sin sangrado (como Octo).

## 1.11.4
- Vuelta a la 1.10.4: se quitan los iconos de las cabeceras (1.11.0–1.11.2) y la comprobación
  periódica de la 1.11.3. El script es el mismo que en 1.10.4.

## 1.11.3
- Solutions se podía quedar desordenado (fuentes en el orden de Octo, fuera de sus grupos y sin
  barra de color) después de que Octo volviera a pintar la lista. Ahora:
  - un fallo al poner la línea única o los iconos ya no corta la agrupación;
  - cada 2 s se comprueba si hay fuentes sin procesar o movidos por Octo, y se reorganiza;
  - si hay un error, sale un aviso con el mensaje para poder diagnosticarlo.

## 1.11.2
- Icono también en las cabeceras de entorno, detrás de la cantidad: PRG `fa-laptop-code`,
  TESTC `fa-clone`, TMP `fa-triangle-exclamation`, PROD `fa-circle-check`.

## 1.11.1
- El icono de las cabeceras de type va detrás de la cantidad: «*FILE.DSPF (2) 🖥».
- Icono también para los programas (RPGLE, SQLRPGLE, CL...): `fa-file-code`.

## 1.11.0
- Icono en las cabeceras de type del árbol de Solutions: pantalla (`fa-desktop`) para DSPF y
  base de datos (`fa-database`) para ficheros (PF, LF, TABLE...). Iconos de Font Awesome, que ya
  carga Octo.

## 1.10.4
- Botones de grupo (Checkout, Promote, Add to Build Queue): si la selección múltiple de Octo estaba
  apagada, se vuelve a apagar al terminar (antes se quedaba encendida con las casillas a la vista).
  Si ya estaba encendida, se deja como estaba.

## 1.10.3
- Lista de tareas: si el desplegable *Programmer* de Octo tenía un programador elegido (p. ej. ZBORJA)
  y se recargaba la ventana, pasaba a *Current* pero seguían las tareas de ese programador (la
  petición antigua de Octo llegaba después). Ahora, si la extensión cambia el desplegable al
  arrancar, pide la lista otra vez a los 3 segundos.

## 1.10.2
- La librería junto al nombre sale como «(Location: DORMOD)», con el mismo color y tamaño de letra
  que el nombre del fuente (antes salía en negro y no se veía con el tema oscuro).

## 1.10.1
- Corregido «una línea por fuente»: en 1.10.0 se ocultaba el nombre y quedaba la línea de
  Environment / Status / Type. Ahora se oculta la línea que contiene «Environment:» (buscada por su
  etiqueta, no por la maquetación de Octo) y la librería se muestra justo después del nombre.

## 1.10.0
- Solutions: cada fuente ocupa **una sola línea**: el nombre y, a su derecha, la librería
  (Location). Environment, Status y Type se ocultan: ya salen en las cabeceras.
  Con «Filtros y agrupación» desmarcada se ve como en Octo. Ajuste `fuentesEnUnaLinea`.

## 1.9.0
- Solutions se agrupa siempre por **entorno y type exacto**: se quita el desplegable «Agrupar por»
  y el ajuste `agrupacionPorDefecto`. La casilla «Filtros y agrupación» sigue permitiendo ver la
  lista tal cual la muestra Octo, y los filtros de Entorno y Tipo siguen igual.

## 1.8.1
- «Entorno y type exacto» es la primera opción de «Agrupar por» y la agrupación por defecto.
- Quien tenía guardado «Entorno» (el antiguo valor por defecto) pasa una vez a «Entorno y type
  exacto». Si después vuelve a elegir «Entorno», se respeta.

## 1.8.0
- «Agrupar por» admite el **type exacto** de Octo (`*PGM.RPGLE`, `*PGM.SQLRPGLE`, `*FILE.DSPF`...),
  no solo las categorías: «Type exacto», «Entorno y type exacto» y «Entorno, tipo y type exacto»
  (árbol de tres niveles). Cada cabecera se pliega por separado y lleva sus botones de grupo.
- Agrupación inicial por defecto: «Entorno y type exacto» (solo para quien no haya elegido otra).

## 1.7.3
- Quitado «Compilar X y ver resultado» (clic derecho en un fuente) y su ajuste
  `compilarConClicDerecho`: el release automático no funcionaba en la Build Queue de Octo.
  Al arrancar se borra de `dist/octo-app/main*.js` la línea `/*OCTO-FILTERS:BQ*/` que añadían
  las versiones 1.7.1 y 1.7.2. Lo demás queda como en 1.6.x (botones de grupo incluidos).

## 1.7.2
- «Compilar X y ver resultado»: el estado *OPEN (reloj de arena) cuenta como «en la cola, sin lanzar»
  (antes se tomaba por «ya lanzado» y se quedaba esperando sin hacer el release).
- Si a los 20 s del release sigue sin lanzarse, lo vuelve a intentar (hasta 3 veces).
- El aviso indica si el panel Build Queue aún no tiene el parche cargado.

## 1.7.1
- «Compilar X y ver resultado» (clic derecho en un fuente) ya no necesita tocar nada en la Build Queue.
  En vez de buscar y pulsar sus botones, usa las propias funciones del panel Build Queue de Octo:
  1. espera a que el fuente entre en la cola;
  2. **vacía la cola**: borra las demás entradas de la tarea, una a una;
  3. hace el release solo de ese objeto;
  4. espera a que termine y abre su **Compile Result**.
  Para ello añade una línea a `dist/octo-app/main*.js` (entre `/*OCTO-FILTERS:BQ*/` y
  `/*OCTO-FILTERS:BQ-END*/`) que deja el panel Build Queue accesible al script. Se quita con el ajuste
  `compilarConClicDerecho`, con «Octo-Filters: quitar» o al desinstalar.
- Si el Auto-Release de Octo ya lo ha lanzado, no borra ni lanza nada: espera y abre el resultado.

## 1.7.0
- **Clic derecho en un fuente** (pestaña Solutions) → **«Compilar X y ver resultado»**:
  1. lo añade a la Build Queue (solo ese fuente);
  2. en el panel Build Queue selecciona solo su fila y pulsa *Release Queue*, así que se lanza solo ese
     objeto aunque haya otros en la cola;
  3. espera a que termine (refrescando la cola) y abre su **Compile Result**.
  Abajo a la derecha del panel Build Queue se ve en qué paso va. Ajuste `compilarConClicDerecho`.

## 1.6.5
- Arreglo: al apagar la selección múltiple de Octo, las casillas desaparecían pero Octo seguía
  recordando las marcadas, y los botones de grupo las usaban (p. ej. Promote de 2 cuando el grupo tiene 4).
  Ahora, con la selección múltiple apagada, los botones cogen todo el grupo. Y si se apaga y se vuelve
  a encender, las casillas salen desmarcadas.

## 1.6.4
- Los botones de grupo **Checkout** y **Promote** también piden confirmar con un segundo clic
  («¿Promote de N? Pulsa otra vez»), como Add to Build Queue. Sin el segundo clic en 4 segundos, se cancela.

## 1.6.3
- El botón de grupo «Build Queue» pasa a llamarse «Add to Build Queue», como en el menú de Octo.

## 1.6.2
- Botones de grupo en Solutions: el menú *Actions* (…) de Octo ya no se ve abrirse mientras el botón
  lo usa; solo aparece el asistente (o el Build Queue). Si algo falla, el menú se cierra y sale el aviso.

## 1.6.1
- Botones de grupo en Solutions: si en el grupo hay fuentes marcados (casillas de la selección múltiple),
  Checkout / Promote actúan solo sobre esos; si no hay ninguno marcado, sobre todo el grupo.
- Nuevo botón **Build Queue** en cada grupo (*Actions → Add to Build Queue*). Como Octo lo añade
  directamente, sin asistente, el botón pide un segundo clic para confirmar («¿Añadir N? Pulsa otra vez»).
- Arreglo: a veces había que pulsar varias veces. Las cabeceras de grupo se rehacían cada vez que Octo
  cambiaba algo en pantalla y el clic se perdía; ahora se reutilizan. Además se reintenta abrir el menú
  de Octo si no responde al primer clic, y un fallo ya no deja los botones bloqueados.
- La fila «Select All» de Octo tapaba la barra de filtros al hacer scroll: ahora tiene fondo.

## 1.6.0
- Pestaña Solutions: botones **Checkout** y **Promote** en cada cabecera de grupo (p. ej. «TESTC — Clon (3)»).
  Hacen lo mismo que marcar a mano esos fuentes con la selección múltiple de Octo y elegir
  *Actions → Transfer → Checkout / Promote*: Octo abre un solo asistente para todos y allí se confirma
  como siempre. Solo entran los fuentes visibles del grupo (con los filtros de Entorno y Tipo aplicados).
  Se pueden quitar con el ajuste `botonesGrupo`.

## 1.5.1
- Arreglo: al recargar la ventana, Octo mostraba «Current» pero con las tareas de todos (su primera petición
  sale con *All* mientras recupera su filtro guardado). Ahora, al arrancar, si Octo está en Current y hay
  tareas de varios programadores, se recarga la lista (como pulsar su lupa), como mucho 3 veces y esperando
  a que Octo termine de cargar.

## 1.5.0
- Desplegable «Programador»: marcar casillas ya no carga nada. La selección se aplica de una vez al pulsar
  el nuevo botón **Filtrar**, al pulsar fuera del desplegable o al volver a pulsar el desplegable
  (Escape la descarta). Así Octo carga una sola vez para varios programadores.
- Al iniciar o recargar, la lista de tareas empieza siempre como al abrirla: sin filtros, con la agrupación
  y la casilla por defecto, y el *Programmer* de Octo en **Current**. Como Octo aún está cargando al
  arrancar y puede volver a poner su valor guardado, se insiste unos segundos hasta que quede en Current
  (se deja de insistir en cuanto tocas un filtro).

## 1.4.3
- Al marcar el primer programador en «Programador», la lista se agrupa por programador (salvo que la
  agrupación ya lo incluya, p. ej. «App y programador»). Se puede cambiar después en «Agrupar por».

## 1.4.2
- Al marcar programadores en «Programador», el desplegable *Programmer* de Octo pasa a **All**, esté donde esté
  (si no, Octo solo enviaría las tareas de uno).
- Al quitar el filtro (o desmarcar el último programador), el de Octo vuelve a **Current**.
- Al entrar, el filtro «Programador» empieza vacío y el de Octo se pone en **Current**.
- Arreglo: con la lista vacía (p. ej. un programador sin tareas con los filtros de Octo), la barra dejaba de
  responder y el desplegable no se abría. Ahora sigue funcionando y avisa de que no hay tareas.

## 1.4.1
- Arreglo: con 1.4.0, Octo se bloqueaba unos segundos y daba «Failed to fetch all entities». Cada tarea que
  pinta Octo hace sus propias consultas al servidor (conflictos de versión, errores de compilación), y se
  pintaban las 379 a la vez. Ahora solo se cargan todas las páginas cuando hay programadores marcados en
  «Programador», y Octo pinta solo sus tareas. Sin programadores marcados, la lista va como siempre (páginas de 50).
- Al marcar o quitar programadores, Octo recarga la lista él solo (como si pulsaras su lupa).

## 1.4.0
- Lista de tareas **sin páginas**: después de la página 1, Octo pide también las demás de 50 en 50 (el tamaño
  que admite el servidor) y las junta en una sola lista con scroll. El paginador se oculta. Así el filtro
  «Programador» funciona con **varios** programadores a la vez sobre todas las tareas, igual que el de App.
  Ajuste `tareasCargarTodas` (activado por defecto). Si una página falla, se muestran las que se cargaron.
- El desplegable «Programador» vuelve a ser independiente: ya no cambia el filtro de Octo ni le sigue.

## 1.3.6
- Arreglo: con un programador marcado en «Programador» y el desplegable de Octo cambiado a mano a «All», la lista
  salía vacía (se filtraba por ese programador una página sin sus tareas). Ahora el desplegable de la extensión sigue
  al de Octo: un programador → ese; *All*, *Current* o *Unassigned* → «Todos».

## 1.3.5
- Arreglo: el filtro «Programador» solo miraba la página de 50 tareas que Octo tenía cargada, así que un
  programador cuyas tareas estaban en otra página salía con 0. Ahora, con **un** programador marcado, se elige
  también en el desplegable de Octo y el servidor trae todas sus tareas. Con varios, el desplegable de Octo
  vuelve a «All» y se filtra la página que se ve (sale un aviso). Al quitar el filtro, Octo vuelve a «All».
- La barra también sale cuando la lista tiene una sola tarea.

## 1.3.4
- La lista de tareas vuelve a las páginas de 50 de Octo: el servidor de TD/OMS rechaza páginas más grandes
  (probado con 200, 999 y 1000: «is not valid for field 'recordsPerPage'»). `tareasPorPagina` pasa a valer 0
  por defecto (no toca el código de Octo) y queda como ajuste experimental. Al actualizar se deja Octo como el original.

## 1.3.3
- El servidor de TD/OMS también rechaza 999 tareas por página. Ahora se piden 200 (por defecto y como máximo).
  Si hay más de 200 tareas, Octo vuelve a mostrar páginas de 200.

## 1.3.2
- Arreglo: con 1000 tareas por página el servidor de TD/OMS daba el error «Value '1000' is not valid for field
  'recordsPerPage'» y la lista salía vacía. Ahora se piden 999 (el máximo que admite) y el ajuste `tareasPorPagina`
  no deja pasar de 999.

## 1.3.1
- Arreglo: la lista de tareas de VS Code seguía en páginas de 50. Octo tiene dos vistas Work Management
  (web y VS Code) y solo se cambiaba la de la web; ahora se cambian las dos.
- El filtro de App vuelve a aplicarse también con programadores marcados.
- Con programadores marcados, la lista sale ordenada por programador en el orden en que se marcaron y,
  dentro de cada uno, por App.
- Los números de los botones cuentan solo lo que pasa los demás filtros (p. ej. App cuenta solo las
  tareas de los programadores marcados).

## 1.3.0
- Lista de tareas sin páginas: Octo pedía las tareas de 50 en 50 y las repartía en páginas; ahora pide hasta 1000
  de una vez y salen todas en una sola lista (ajuste `tareasPorPagina`; 0 = como Octo). Se deshace al quitar o desinstalar.
- Con programadores marcados se ven todas sus tareas, sea cual sea la App (el filtro de App se queda atenuado y no se aplica).
- Desplegable «Programador»: al marcar a alguien la lista ya no vuelve arriba; se cierra al pulsar fuera (también fuera
  del panel de Octo) o con Escape.

## 1.2.0
- Lista de tareas: filtro por programador en un desplegable con casillas (✓) y buscador, hasta 5 a la vez
  (ajuste `maxProgramadores`). La lista sale del filtro *Current* de Octo y de las tareas visibles.
- «Agrupar por» en la lista de tareas: App, Programador, App y programador, Programador y app.
- `tareasAgruparPorDefecto` se sustituye por `tareasAgrupacionPorDefecto`.

## 1.1.1
- Arreglo: la lista de tareas no mostraba la barra tras instalar o actualizar. La extensión se activa
  ahora al abrir el panel Work Management (antes de que Octo lo pinte) y, si el script cambia,
  ofrece «Recargar ventana» para que lo cojan las vistas que ya estaban abiertas.
- Colores de App más visibles: ENTCF turquesa, ENTSF rosa.

## 1.1.0
- Lista de tareas (Work Management): ordenar por aplicación (ENTCF, ENTSF, resto), filtro por App con
  selección múltiple, casilla «Agrupar» con cabeceras plegables y casilla general para dejarla como en Octo.
- Nuevos ajustes: `apps`, `tareasOrdenarPorDefecto`, `tareasAgruparPorDefecto`.

## 1.0.0
- Nuevo nombre: **Octo-Filters** (`diegoorta.octo-filters`). Sustituye a «Octo Entornos» (`diegoorta.octo-entornos`): desinstala la antigua.
- Los ajustes pasan a llamarse `octoFilters.*` (antes `octoEntornos.*`).
- Nuevos marcadores del parche (`OCTO-FILTERS`); al aplicarse quita también los de versiones anteriores.

## 0.4.0
- Texto de la barra y de las cabeceras legible con cualquier tema: negro con fondo claro, blanco con fondo oscuro.
  Se detecta por el fondo real de Octo (con el tema de VS Code como respaldo) y se adapta al cambiar de tema.
- Texto de los botones activos en negro o blanco según el color del botón.
- `colorTexto` pasa a valer `auto` por defecto (admite un color fijo).

## 0.3.0
- Filtro por tipo (Pantallas, Programas, Ficheros, Impresos, Otros), con selección múltiple. Se combina con el de entorno.
- «Agrupar por»: Entorno, Tipo, Entorno y tipo, Tipo y entorno, o Sin agrupar (los grupos anidados también se pliegan).
- Casilla general «Filtros y agrupación»: desmarcada, la lista se ve tal cual la muestra Octo.
- Nuevos ajustes: `tipos`, `colorear`, `filtrosActivosPorDefecto`, `agrupacionPorDefecto` (sustituye a `agruparPorDefecto`).

## 0.2.0
- Filtro con selección múltiple: se pueden mostrar varios entornos a la vez (p. ej. PRG y TESTC).
- TESTC se muestra como «Clon».
- Nuevo entorno TEST («Pruebas», morado), entre PRG y TESTC.

## 0.1.0
- Primera versión: color, filtro y agrupación por entorno en la pestaña Solutions y en las tablas de Octo.
- Entornos, colores y color de texto configurables.
- Se vuelve a aplicar sola al arrancar VS Code y cuando se actualiza Octo; se quita al desinstalar.
