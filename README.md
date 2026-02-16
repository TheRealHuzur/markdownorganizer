# Markdown Combiner (Atomic Content)

Einfache, rein clientseitige Webanwendung zum Zusammenführen vieler Markdown-Dateien (`.md`, `.markdown`) in eine einzige große Markdown-Datei mit klaren, maschinenlesbaren Trennmarkern.

## Privacy

Die App läuft komplett lokal im Browser. Es gibt keine Uploads und kein Backend.

## Lokal öffnen

1. Repository lokal öffnen.
2. `index.html` per Doppelklick im Browser starten.

## GitHub Pages aktivieren

1. In GitHub: `Settings` -> `Pages`.
2. Bei Source: `Deploy from branch`.
3. Branch auswählen und Ordner `/(root)` setzen.
4. Speichern, dann ist die App ohne weitere Konfiguration erreichbar.

## Marker-Format und LLM-Freundlichkeit

Die kombinierte Datei enthält pro Ursprungsdatei exakt folgende Marker:

```md
<!-- ⟦ACFILE_START name="<FILENAME>" size="<BYTES>" modified="<YYYY-MM-DDTHH:mm:ss.sssZ>"⟧ -->

<DATEIINHALT UNVERÄNDERT>

<!-- ⟦ACFILE_END name="<FILENAME>"⟧ -->
```

Warum das LLM-freundlich ist:

- Jeder Abschnitt ist eindeutig begrenzt (`START`/`END`).
- Metadaten (`name`, `size`, `modified`) bleiben je Abschnitt verfügbar.
- Der originale Markdown-Inhalt bleibt unverändert, inklusive Frontmatter, Überschriften und Struktur.
- Eine Mini-TOC am Anfang listet die Reihenfolge der Dateien für schnelle Orientierung.
