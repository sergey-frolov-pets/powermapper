!! Das Löschen der Website-Daten löscht die Bibliothek: bewahren Sie JSON oder ZIP außerhalb des Browsers auf.

# PowerMap Studio — Anleitung

Ein Editor für Einflusskarten im Browser: [powermap.code2graph.ru](https://powermap.code2graph.ru).
Karten und Verbindungen werden mit der Maus bewegt. Das Dokument bleibt im Browser und geht nicht an einen Server.

Diese Seite öffnet das «?» neben der Versionsnummer.

Die Bilder zeigen die Oberfläche auf Englisch.

![Seitenleiste auf Englisch](/guide/sidebar.png)

---

## Karte

Schaltflächen im Block Karte.

- ![Neue Karte](/guide/btn-new.png) **Neue Karte.** Ein leeres Dokument. Ist die Bibliothek leer, bietet die Fläche dieselben Aktionen und «Beispiel öffnen».
- ![Import](/guide/btn-import.png) **Import.** Mermaid (Text `.mmd`), Excel oder CSV, Fotordner, JSON (`.powermap.json`), ZIP-Sicherung der Bibliothek.

![Importmenü](/guide/menu-import.png)

- ![Export](/guide/btn-export.png) **Export.** Bildgröße (automatisch oder Breite/Höhe und transparenter Hintergrund; die andere Seite folgt dem Seitenverhältnis), SVG, PNG, `.mmd`, JSON, ZIP der ganzen Bibliothek mit Fotos.

![Exportmenü](/guide/menu-export.png)

- ![Eigenschaften](/guide/btn-props.png) **Karteneigenschaften.** Name, Firma, Version, Thema und weitere Felder. Die Einstellungen lassen sich als eigenes JSON speichern.
- ![Mermaid-Text](/guide/btn-mermaid.png) **Mermaid-Text.** Der Quelltext in einem Fenster.
- ![Rückgängig](/guide/btn-undo.png) ![Wiederholen](/guide/btn-redo.png) **Rückgängig und Wiederholen.** In der Seitenleiste und auf einem breiten Bildschirm als halbtransparente Schaltflächen oben rechts auf der Fläche. Der Hinweis nennt die letzte Aktion.
- ![SVG](/guide/btn-svg.png) ![PNG](/guide/btn-png.png) ![PNG kopieren](/guide/btn-copy.png) ![Größe](/guide/btn-size.png) **Bild neben Rückgängig.** SVG laden, PNG laden, PNG kopieren, Größe und Transparenz öffnen.

Die Karte schreibt sich selbst in die IndexedDB dieses Browsers. Das Löschen der Website-Daten löscht die Bibliothek: bewahren Sie JSON oder ZIP außerhalb auf.

---

## Bibliothek

Gespeicherte Karten unter dem Block Karte. Im Bild ist das der Block Library.

- Ordner: anlegen, umbenennen, verschachteln, löschen. Ein Ordner kann ein Passwort haben: zum Aufklappen und Sehen der Karten muss es eingegeben werden. Nach dem Zuklappen wird das Passwort erneut verlangt.
- Eine Karte wird in einen Ordner gezogen. Mehrere Karten lassen sich gemeinsam verschieben oder löschen.
- Der Name wird an Ort und Stelle geändert. Öffnen setzt die Karte auf die Fläche.

---

## Fläche

![Fläche auf Englisch](/guide/canvas.png)

- Karte oder Gruppe ziehen. Beim Verschieben kann sie an Nachbarn einrasten; eine Hilfslinie erscheint.
- Ein Pin hält die Karte: Auto-Layout mit Pins verschiebt sie nicht.
- Ein Klick wählt aus. Ein zusätzlicher Klick (oder Mehrfachauswahl unten rechts) bildet eine Gruppe.
- Ein Rahmen wählt mehrere Karten.
- Doppelklick oder der Inspektor öffnet das Eigenschaftenfeld: Person, Foto, Verbindung, Punkt auf der Linie.
- Schaltflächenleiste: Rechtsklick auf eine Karte, eine Verbindung oder die leere Fläche. Auf dem Touchscreen langes Drücken. Ein kurzes Tippen wählt nur aus. Die sechs Punkte oben sind der Griff, daran zieht man die Leiste. Darin: neue Karte, Gruppe, Einfügen, Verbindung und Eigenschaften der Auswahl.
- Eine Verbindung wird von Karte zu Karte gezogen. Die Linie lässt sich biegen, die Beschriftung verschieben, Punkte setzen und entfernen. Der Linientyp steht unter Werkzeuge.
- Das Rad zoomt. Leertaste und linke Taste oder die mittlere Taste verschieben die Ansicht. Pfeile rücken um 8 px, mit Shift um 40 px.
- Leiste unten rechts: Sperre, Mehrfachauswahl, Karte einpassen, Zoom in Prozent, Minikarte. Die Übersicht öffnet eine kleine Karte; die Beschriftung folgt der Sprache der Oberfläche.

![Zoomleiste](/guide/canvas-tools.png)
- Entf oder Rücktaste löscht die Auswahl nach einer Bestätigung. Enter bestätigt, Esc bricht ab.

Eine leere Fläche bietet eine neue Karte, die Bibliothek oder ein Beispiel und den Import.

---

## Ansicht und Werkzeuge

- ![Volle Karten](/guide/btn-full.png) ![Kompakt](/guide/btn-compact.png) **Karten.** Voll (Foto, Rolle, Streifen) oder kompakte Zeilen.
- ![Legende](/guide/btn-legend.png) **Legende.** In der vollen Kartenansicht.
- ![Tabelle](/guide/btn-comms.png) **Kommunikationstabelle.** Eine eigene Tabelle der Personen auf der Fläche.
- ![Ausrichten](/guide/btn-align.png) **Ausrichten.** Layout straffen, ohne Pins zu lösen.
- ![Auto-Layout](/guide/btn-layout.png) **Auto-Layout** (`L`). Neu anordnen; eine zweite Schaltfläche kann die Pins lösen.
- ![Streifen](/guide/btn-chips.png) **Streifen.** Baukasten für Chips (Einfluss, Aktion, Haltung und eigene).
- **Verbindungstypen.** Name, Farbe, Linie, Pfeil. Neu, ändern, löschen.

---

## Excel und Fotos

1. Import → Excel. Arbeitsmappe oder CSV. Mindestens die Spalte **name** (oder **id** und **name**).
2. Überschriften zuordnen. Namen wie «ФИО» und «влияние» werden selbst eingesetzt. Eine Eigenschaftsspalte heißt wie die **id** des Abschnitts oder wie ihre Beschriftung (`role` oder `Роль`, `budget` oder `Бюджет`).
3. Strategie: Karte ersetzen, nach id zusammenführen oder nach Name zusammenführen.
4. Import → Fotos. Ordner oder ZIP. JPG, PNG, WebP, HEIC (HEIC wird umgewandelt). Der Dateiname sollte zur Spalte `photo` oder zum Namen passen (`ivanov.jpg`). Übrige Fotos werden von Hand zugeordnet.

| Spalte | Bedeutung |
|---|---|
| `id`, `name`, `title` | Kennung, Name, Rolle |
| `role`, `influence`, `action`, `attitude` | Rollen- und Streifencodes |
| `team`, `reports_to` | Team und Berichtslinie |
| `link_to`, `link_type`, `link_label` | Einflussverbindung |
| `photo` | Dateiname des Fotos |
| `notes`, `counterpart`, `gender` | Notizen, Gegenüber, Geschlecht |

---

## Präsentation

Block Präsentation in der Seitenleiste, wenn eine Karte offen ist.

- ![Start](/guide/btn-present.png) **Start** (`P`) baut Szenen: Überblick, Teams, Personen, Verbindungen. Nochmal drücken schließt den Player.
- ![Bearbeiten](/guide/btn-present-edit.png) **Bearbeiten** öffnet die Szenen zum Ändern, nicht nur zur Wiedergabe.
- ![Neu aufbauen](/guide/btn-rebuild.png) **Szenen neu** baut die Spur neu. Dieselbe Schaltfläche liegt während der Wiedergabe auf der Fläche.
- ![GIF](/guide/btn-gif.png) ![HTML](/guide/btn-html.png) **GIF** und **HTML** gibt es, sobald eine Spur existiert. HTML ist ein eigener Player mit Stickern und Notizen.
- Auf der Fläche: Leertaste startet und pausiert, Pfeile links und rechts wechseln das Bild, `F` ist Vollbild. Sticker, Pfeile und Beschriftungen bewegen sich im Bearbeiten.
- Szenen liegen im Dokument und reisen mit `.powermap.json`.

---

## Dateien

- **JSON** — das volle Dokument `.powermap.json`.
- **.mmd** — ein Mermaid-Diagramm. Profil code2graph ohne Koordinaten oder powermap mit `x`, `y` und Pin.
- **ZIP** — die ganze Bibliothek und die Fotos. Wiederherstellen ersetzt die lokale Bibliothek durch das Archiv.
- **SVG und PNG** — ein Bild zum Drucken und Einfügen. Transparenter Hintergrund und Größe stehen im Export.

Kopieren: Strg+C legt die gewählten Karten (und die Verbindungen dazwischen) in die Zwischenablage. Strg+V fügt ein. Ein Tippen auf leere Fläche bietet Einfügen, eine neue Karte, eine Gruppe oder `.mmd`.

---

## Tasten

| Kombination | Aktion |
|---|---|
| Strg+Z / Strg+Umschalt+Z oder Strg+Y | rückgängig / wiederholen |
| Entf / Rücktaste | Auswahl löschen |
| Enter / Esc | Löschen bestätigen / abbrechen |
| Strg+C / Strg+V | kopieren / einfügen |
| `L` | Auto-Layout mit Pins |
| `P` | Präsentation |
| Esc | Auswahl aufheben, Fenster schließen oder Wiedergabe verlassen |
| Pfeile / Umschalt+Pfeile | 8 px / 40 px |
| Leertaste + linke Taste, mittlere Taste | verschieben |
| Rad | Zoom |
| in der Wiedergabe: Leertaste, ←/→, `F` | Pause, Bild, Vollbild |

Dieselbe Liste steht unten in der Seitenleiste unter Tastenkürzel. Auf einem schmalen Bildschirm stehen die Beschriftungen im Tooltip bei langem Drücken.

![Tasten auf Englisch](/guide/shortcuts.png)
