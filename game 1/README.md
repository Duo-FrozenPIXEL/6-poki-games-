# Game 1: Lawnmower Simulator

3D-Rasenmäher-Simulator (three.js + Rapier Physik, Vite + TypeScript). Version 1.6.1.

## Starten

```bash
npm install
npm run dev      # Entwicklung
npm run build    # Typecheck + Produktions-Build nach dist/
npm run build:single   # alles in EINE HTML-Datei: dist-single/lawnmower-simulator.html
```

**Einzeldatei:** `lawnmower-simulator.html` enthält Code, Styles, alle Modelle und Bilder (ca. 22 MB). Einfach im Browser öffnen oder irgendwo hochladen, kein Server und keine weiteren Dateien nötig.

Der normale Build liegt in `dist/`. Das Upload-Paket ist `deploy/lawnmower-simulator.zip` (Inhalt von `dist/`, `index.html` im Hauptordner).

## Struktur

| Pfad | Inhalt |
|---|---|
| `src/` | Spielcode (TypeScript) |
| `public/` | Modelle (`.glb`), Texturen, Audio |
| `lawnmower-simulator.html` | Alles in einer HTML-Datei |
| `dist/` | Fertiger Build |
| `assets-src/` | Roh-Modelle und Blender-Quellen, aus denen `tools/optimize_assets.py` die Modelle in `public/models/` erzeugt |
| `tools/`, `design/` | Hilfsskripte und Designnotizen |
| `DESIGN.md`, `UI_ASSETS.md` | Design- und UI-Dokumentation |

Nicht im Repo: `_rohassets/` (ungenutzte Originaldownloads) und `node_modules/`.
