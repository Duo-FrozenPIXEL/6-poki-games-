# Game 1: Lawnmower Simulator

3D-Rasenmäher-Simulator (three.js + Rapier Physik, Vite + TypeScript). Version 1.6.1.

## Starten

```bash
npm install
npm run dev      # Entwicklung
npm run build    # Typecheck + Produktions-Build nach dist/
```

Der fertige Build liegt bereits in `dist/`. Das Upload-Paket ist `deploy/lawnmower-simulator.zip` (Inhalt von `dist/`, `index.html` im Hauptordner).

## Struktur

| Pfad | Inhalt |
|---|---|
| `src/` | Spielcode (TypeScript) |
| `public/` | Modelle (`.glb`), Texturen, Audio |
| `dist/` | Fertiger Build |
| `assets-src/` | Roh-Modelle und Blender-Quellen, aus denen `tools/optimize_assets.py` die Modelle in `public/models/` erzeugt |
| `tools/`, `design/` | Hilfsskripte und Designnotizen |
| `DESIGN.md`, `UI_ASSETS.md` | Design- und UI-Dokumentation |

Nicht im Repo: `_rohassets/` (ungenutzte Originaldownloads) und `node_modules/`.
