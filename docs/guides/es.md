!! Borrar los datos del sitio borra la biblioteca: guarda un JSON o un ZIP fuera del navegador.

# PowerMap Studio — guía

Editor de mapas de influencia en el navegador: [powermap.code2graph.ru](https://powermap.code2graph.ru).
Las tarjetas y los vínculos se mueven con el ratón. El documento se queda en el navegador y no se envía a un servidor.

Esta página se abre con el icono «?» junto al número de versión.

Las capturas usan la interfaz en inglés.

![Barra lateral en inglés](/guide/sidebar.png)

---

## Mapa

Botones del bloque Mapa en la barra lateral.

- ![Mapa nuevo](/guide/btn-new.png) **Mapa nuevo.** Un documento vacío. Si la biblioteca está vacía, el lienzo ofrece las mismas acciones y «Abrir ejemplo».
- ![Importar](/guide/btn-import.png) **Importar.** Mermaid (texto `.mmd`), Excel o CSV, carpeta de fotos, JSON (`.powermap.json`), copia ZIP de la biblioteca.

![Menú de importación](/guide/menu-import.png)

- ![Exportar](/guide/btn-export.png) **Exportar.** Tamaño de imagen (automático, o ancho/alto y fondo transparente; el otro lado sigue la proporción), SVG, PNG, `.mmd`, JSON, ZIP de toda la biblioteca con fotos.

![Menú de exportación](/guide/menu-export.png)

- ![Propiedades](/guide/btn-props.png) **Propiedades del mapa.** Nombre, empresa, versión, tema y otros campos. Los ajustes se pueden guardar en un JSON aparte.
- ![Texto Mermaid](/guide/btn-mermaid.png) **Texto Mermaid.** El fuente del diagrama en una ventana.
- ![Deshacer](/guide/btn-undo.png) ![Rehacer](/guide/btn-redo.png) **Deshacer y rehacer.** En la barra lateral y, en pantalla ancha, botones semitransparentes en la esquina superior derecha del lienzo. La ayuda nombra la última acción.
- ![SVG](/guide/btn-svg.png) ![PNG](/guide/btn-png.png) ![Copiar PNG](/guide/btn-copy.png) ![Tamaño](/guide/btn-size.png) **Imagen junto a deshacer.** Descargar SVG, descargar PNG, copiar PNG, abrir tamaño y transparencia.

El mapa se escribe solo en el IndexedDB de este navegador. Borrar los datos del sitio borra la biblioteca: guarda un JSON o un ZIP fuera.

---

## Biblioteca

Mapas guardados bajo el bloque Mapa. En la captura es el bloque Library.

- Carpetas: crear, renombrar, anidar, borrar. Una carpeta puede tener contraseña: hay que escribirla para desplegar y ver los mapas. Al plegarla, la contraseña se pide otra vez.
- Arrastra un mapa a una carpeta. Varios mapas se seleccionan para moverlos o borrarlos juntos.
- El nombre se cambia en el sitio. Abrir un mapa lo pone en el lienzo.

---

## Lienzo

![Lienzo en inglés](/guide/canvas.png)

- Arrastra una tarjeta o un grupo. Al moverla puede pegarse a las vecinas: aparece una guía.
- Un pin fija la tarjeta: la auto-colocación que conserva pines no la mueve.
- Un clic selecciona. Un clic que añade (o el modo varios abajo a la derecha) forma un grupo.
- Un marco del ratón selecciona varias tarjetas.
- Doble clic o el inspector abre el panel de propiedades: persona, foto, vínculo, punto de la línea.
- Panel de botones: clic derecho en una tarjeta, un vínculo o el lienzo vacío. En pantalla táctil, pulsación larga. Un toque corto solo selecciona. Los seis puntos de arriba son el asa: por ellos se arrastra el panel. Ofrece tarjeta nueva, grupo, pegar, vínculo y propiedades de lo seleccionado.
- El vínculo se arrastra de tarjeta a tarjeta. Se puede curvar, mover la etiqueta y añadir o quitar puntos. El tipo de línea está en Herramientas.
- La rueda hace zoom. Espacio y el botón izquierdo, o el botón central, desplazan. Las flechas mueven 8 px; con Shift, 40 px.
- Barra inferior derecha: candado, selección múltiple, encajar el mapa, zoom en porcentaje, minimapa. El botón de vista abre un mapa pequeño; el texto sigue el idioma de la interfaz.

![Barra de zoom](/guide/canvas-tools.png)
- Delete o Retroceso borra lo seleccionado tras confirmar. Enter confirma, Esc cancela.

Un lienzo vacío ofrece un mapa nuevo, la biblioteca o un ejemplo, e importar.

---

## Vista y herramientas

- ![Tarjetas completas](/guide/btn-full.png) ![Compactas](/guide/btn-compact.png) **Tarjetas.** Completas (foto, cargo, franjas) o filas compactas.
- ![Leyenda](/guide/btn-legend.png) **Leyenda.** En la vista completa.
- ![Tabla](/guide/btn-comms.png) **Tabla de comunicaciones.** Tabla aparte de las personas del lienzo.
- ![Alinear](/guide/btn-align.png) **Alinear.** Ajusta la disposición sin quitar pines.
- ![Auto](/guide/btn-layout.png) **Auto-colocación** (`L`). Vuelve a colocar; un segundo botón puede quitar los pines.
- ![Franjas](/guide/btn-chips.png) **Franjas.** Constructor de chips (influencia, acción, actitud y propios).
- **Tipos de vínculo.** Nombre, color, línea, flecha. Crear, editar, borrar.

---

## Excel y fotos

1. Importar → Excel. Libro o CSV. Como mínimo la columna **name** (o **id** y **name**).
2. Empareja los encabezados. Nombres como «ФИО» y «влияние» se rellenan solos. La columna de una propiedad se llama como el **id** de la sección o como su título (`role` o `Роль`, `budget` o `Бюджет`).
3. Estrategia: sustituir el mapa, fusionar por id o fusionar por nombre.
4. Importar → Fotos. Carpeta o ZIP. JPG, PNG, WebP, HEIC (HEIC se convierte). El archivo debe coincidir con `photo` o con el nombre (`ivanov.jpg`). Las fotos de más se asignan a mano.

| Columna | Sentido |
|---|---|
| `id`, `name`, `title` | identificador, nombre, cargo |
| `role`, `influence`, `action`, `attitude` | códigos de rol y franjas |
| `team`, `reports_to` | equipo y jerarquía |
| `link_to`, `link_type`, `link_label` | vínculo de influencia |
| `photo` | nombre del archivo de foto |
| `notes`, `counterpart`, `gender` | notas, contraparte, sexo |

---

## Presentación

Bloque Presentación en la barra lateral, con un mapa abierto.

- ![Inicio](/guide/btn-present.png) **Inicio** (`P`) arma escenas: vista general, equipos, personas, vínculos. Otra pulsación cierra el reproductor.
- ![Editar](/guide/btn-present-edit.png) **Editar** abre las escenas para cambiarlas, no solo verlas.
- ![Rehacer escenas](/guide/btn-rebuild.png) **Rehacer escenas** reconstruye la pista. El mismo botón está en el lienzo durante la reproducción.
- ![GIF](/guide/btn-gif.png) ![HTML](/guide/btn-html.png) **GIF** y **HTML** aparecen cuando ya hay pista. HTML es un reproductor autónomo con pegatinas y notas.
- En el lienzo: espacio inicia y pausa, flechas izquierda y derecha cambian de fotograma, `F` es pantalla completa. Pegatinas, flechas y etiquetas se mueven al editar.
- Las escenas van en el documento y viajan con `.powermap.json`.

---

## Archivos

- **JSON** — el documento completo `.powermap.json`.
- **.mmd** — diagrama Mermaid. Perfil code2graph sin coordenadas, o powermap con `x`, `y` y pin.
- **ZIP** — toda la biblioteca y las fotos. Restaurar sustituye la biblioteca local por el archivo.
- **SVG y PNG** — imagen para imprimir y pegar. Fondo transparente y tamaño se eligen al exportar.

Copiar: Ctrl+C pone las tarjetas seleccionadas (y los vínculos entre ellas) en el portapapeles. Ctrl+V pega. Un toque en vacío ofrece pegar, una tarjeta nueva, un grupo o insertar `.mmd`.

---

## Atajos

| Atajo | Acción |
|---|---|
| Ctrl+Z / Ctrl+Shift+Z o Ctrl+Y | deshacer / rehacer |
| Delete / Retroceso | borrar lo seleccionado |
| Enter / Esc | confirmar / cancelar un borrado |
| Ctrl+C / Ctrl+V | copiar / pegar |
| `L` | auto-colocación conservando pines |
| `P` | presentación |
| Esc | quitar la selección, cerrar una ventana o salir de la reproducción |
| flechas / Shift+flechas | mover 8 px / 40 px |
| espacio + botón izquierdo, botón central | desplazar |
| rueda | zoom |
| en reproducción: espacio, ←/→, `F` | pausa, fotograma, pantalla completa |

La misma lista está al final de la barra lateral, en Atajos. En pantalla estrecha las etiquetas de los botones salen al mantener pulsado.

![Atajos en inglés](/guide/shortcuts.png)
