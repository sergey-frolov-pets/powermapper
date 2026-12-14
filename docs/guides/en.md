!! Clearing site data erases the library: keep a JSON or ZIP outside the browser.

# PowerMap Studio — guide

A stakeholder power-map editor in the browser: [powermap.code2graph.ru](https://powermap.code2graph.ru).
Cards and links move with the mouse. The document stays in the browser and is not sent to a server.

This page opens from the «?» icon next to the version.

Screenshots below use the English shell.

![Sidebar in English](/guide/sidebar.png)

---

## Map

Buttons in the Map block of the sidebar.

- ![New map](/guide/btn-new.png) **New map.** An empty document. If the library is empty, the canvas offers the same actions plus “Open sample”.
- ![Import](/guide/btn-import.png) **Import.** Mermaid (`.mmd` text), Excel or CSV, a photo folder, JSON (`.powermap.json`), a ZIP backup of the library.

![Import menu](/guide/menu-import.png)

- ![Export](/guide/btn-export.png) **Export.** Image size (auto, or width/height and a transparent background; the other side follows the aspect ratio), SVG, PNG, `.mmd`, JSON, a ZIP of the whole library with photos.

![Export menu](/guide/menu-export.png)

- ![Map properties](/guide/btn-props.png) **Map properties.** Name, company, version, theme, and other document fields. Settings can be saved as a separate JSON.
- ![Mermaid text](/guide/btn-mermaid.png) **Mermaid text.** The diagram source in a window.
- ![Undo](/guide/btn-undo.png) ![Redo](/guide/btn-redo.png) **Undo and redo.** In the sidebar, and on a wide screen as translucent buttons in the top-right corner of the canvas. The tooltip names the last action.
- ![SVG](/guide/btn-svg.png) ![PNG](/guide/btn-png.png) ![Copy PNG](/guide/btn-copy.png) ![Size](/guide/btn-size.png) **Picture next to undo.** Download SVG, download PNG, copy PNG, open size and transparency.

The map is written to this browser’s IndexedDB on its own. Clearing site data erases the library: keep a JSON or ZIP outside.

---

## Library

Saved maps under the Map block. On the sidebar screenshot this is the Library block.

- Folders: create, rename, nest, delete. A folder can be locked with a password: enter it to expand and see the maps. After you collapse the folder, the password is required again.
- Drag a map into a folder. Select several maps to move or delete them together.
- Rename a map in place. Opening a map puts it on the canvas.

---

## Canvas

![Canvas in English](/guide/canvas.png)

- Drag a card or a group. A card can snap to its neighbours; a guide appears on the canvas.
- A pin locks a card: auto-layout that keeps pins does not move it.
- A click selects. A click that adds (or multi-select on the bottom-right bar) builds a group.
- A mouse frame selects several cards.
- Double-click or the inspector command opens the property panel: person fields, photo, link, a point on the line.
- Button panel: right-click a card, a link, or empty canvas. On a touch screen, use a long press. A short tap only selects. The six dots on top are the handle: drag the panel by them. The panel offers a new card, a group, paste, a link, and properties of the selection.
- A link is dragged from card to card. Bend the line, move the label, add and remove points. The line type is set in Tools.
- Wheel zooms. Space and the left button, or the middle button, pans. Arrows nudge selected cards by 8 px, with Shift by 40 px.
- The bottom-right bar: a lock against accidental moves, multi-select, fit the map, zoom percent, minimap. The overview button opens a small map; its label follows the shell language.

![Zoom bar](/guide/canvas-tools.png)
- Delete or Backspace removes the selection after confirmation. Enter confirms, Esc cancels.

An empty canvas offers a new map, the library or a sample, and import.

---

## View and tools

- ![Full cards](/guide/btn-full.png) ![Compact](/guide/btn-compact.png) **Cards.** Full (photo, role, strips) or compact rows.
- ![Legend](/guide/btn-legend.png) **Legend.** Available in the full card view.
- ![Comms table](/guide/btn-comms.png) **Communications table.** A separate table of the people on the canvas.
- ![Align](/guide/btn-align.png) **Align.** Tighten the layout without clearing pins.
- ![Auto-layout](/guide/btn-layout.png) **Auto-layout** (`L`). Lay out again; a second button can drop pins.
- ![Strips](/guide/btn-chips.png) **Strips.** Builder for chips on a card (influence, action, attitude, and your own).
- **Link types.** Name, colour, line, arrow. Add, edit, delete.

---

## Excel and photos

1. Import → Excel. A workbook or CSV. At least a **name** column (or **id** and **name**).
2. Match the headers. Names such as «ФИО» and «влияние» are filled in automatically. A property column is named as the section **id** or as its caption (`role` or `Роль`, `budget` or `Бюджет`).
3. Strategy: replace the map, merge by id, or merge by name.
4. Import → Photos. A folder or ZIP. JPG, PNG, WebP, HEIC (HEIC is converted). The file name should match the `photo` column or the name stem (`ivanov.jpg`). Extra photos are attached by hand.

| Column | Meaning |
|---|---|
| `id`, `name`, `title` | identifier, name, role |
| `role`, `influence`, `action`, `attitude` | role and strip codes, as in powermap |
| `team`, `reports_to` | team and reporting line |
| `link_to`, `link_type`, `link_label` | an influence link |
| `photo` | photo file name |
| `notes`, `counterpart`, `gender` | notes, counterpart, gender |

---

## Presentation

The Presentation block in the sidebar, when a map is open.

- ![Start](/guide/btn-present.png) **Start** (`P`) builds scenes: overview, teams, people, links. Press again to close the player.
- ![Edit](/guide/btn-present-edit.png) **Edit** opens scenes for editing, not only playback.
- ![Rebuild](/guide/btn-rebuild.png) **Rebuild scenes** rebuilds the track. The same button is on the canvas during playback.
- ![GIF](/guide/btn-gif.png) ![HTML](/guide/btn-html.png) **GIF** and **HTML** are available once a track exists. HTML is a standalone player with stickers and notes.
- On the canvas: space starts and pauses, left and right arrows step a frame, `F` is fullscreen. Stickers, arrows, and labels move in edit mode.
- Scenes live in the document and travel with `.powermap.json`.

---

## Files

- **JSON** — the full document `.powermap.json`.
- **.mmd** — a Mermaid diagram. A code2graph profile without coordinates, or powermap with `x`, `y`, and a pin.
- **ZIP** — the whole library and photos. Restore replaces the local library with the archive.
- **SVG and PNG** — a picture for print and paste. Transparent background and size are set in export.

Copy: Ctrl+C puts the selected cards (and the links between them) on the clipboard. Ctrl+V pastes. A tap on empty space offers paste, a new card, a group, or a `.mmd` insert.

---

## Shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y | undo / redo |
| Delete / Backspace | delete the selection |
| Enter / Esc | confirm / cancel a delete |
| Ctrl+C / Ctrl+V | copy / paste |
| `L` | auto-layout keeping pins |
| `P` | presentation |
| Esc | clear the selection, close a window, or leave playback |
| arrows / Shift+arrows | nudge 8 px / 40 px |
| space + left button, middle button | pan |
| wheel | zoom |
| during playback: space, ←/→, `F` | pause, frame, fullscreen |

The same list opens at the bottom of the sidebar, under Shortcuts. On a narrow screen, button labels are in the long-press tooltip.

![Shortcuts in English](/guide/shortcuts.png)
