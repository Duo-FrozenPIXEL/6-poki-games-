# Lawnmower Simulator – Design-Dokument

Stand: 2026-12-04 (aus dem Interview)

## Vision
Ein **First-Person Rasenmäher-Tycoon** im Browser. Der Spieler mäht Grundstücke für Kunden, verdient Geld und rüstet seine Mäher auf. Semi-realistische Optik mit echtem, instanziertem 3D-Gras.

## Eckdaten
| Bereich | Entscheidung |
|---|---|
| Genre | Tycoon / Karriere |
| Perspektive | First Person |
| Mäher | Mehrere (Schiebemäher, später Aufsitzmäher, …) |
| Welt | Einzelne Grundstücke als separate Levels |
| Kernsystem | Mäher-Upgrades |
| Gras | Echte 3D-Halme (InstancedMesh / Shader), werden beim Mähen gekürzt, sichtbare Schnittstreifen |
| Grafik | Semi-realistisch (PBR, Schatten, Licht) |
| Plattformen | Desktop (Maus + Tastatur) **und** Mobile (Touch) |
| Assets | Erst prozedurale Platzhalter, später austauschbar |
| Audio | Prozedural (Web Audio), später echte Samples + Musik |
| Tech | Vite, TypeScript (strict), Three.js, Rapier |

## MVP – Vertical Slice
- 1 Mäher (Schiebemäher), Ego-Steuerung Desktop + Touch
- 2–3 Grundstücke mit steigender Größe/Schwierigkeit
- Auftrag: Fortschritt in % gemäht → Bezahlung bei Abschluss
- Shop mit 3–4 Upgrades (z. B. Schnittbreite, Geschwindigkeit, Motor, Fangkorb)
- Speichern/Laden (localStorage)
- Prozeduraler Motorsound (drehzahlabhängig)

## Technische Leitlinien
- **Gras:** Grundstück in Zellen aufteilen; pro Zelle Grashöhe in einer Data-Texture. Halme per GPU-Instancing, Höhe im Vertex-Shader aus der Textur. Mähen = Textur in Mäherradius beschreiben. Daraus auch der %-Fortschritt.
- **Mobile:** Gras-Dichte, Schattenauflösung und Pixel Ratio über Qualitätsstufen skalieren. Virtueller Joystick links, Kamera-Drag rechts.
- **Assets austauschbar:** Jedes Modell über eine Factory/Registry laden (`createMower()`, `createHouse()`), damit Platzhalter später durch GLTF ersetzt werden können.
- **Audio-Architektur:** Zentraler `AudioManager` mit getrennten Bussen **sfx**, **engine**, **music**, **ambience** (je eigener GainNode + Lautstärkeregler). Prozedurale Quellen hinter einem Interface, damit später Samples einfach eingehängt werden. Der Musik-Bus ist von Anfang an vorhanden (Playlist-Slot, Crossfade), bleibt aber zunächst leer.
- **Spielzustand** (Geld, Upgrades, freigeschaltete Grundstücke) als serialisierbares Objekt, getrennt von der Rendering-Logik.

## Grobe Struktur
```
src/
  main.ts
  core/        Game loop, Input (Keyboard/Mouse/Touch/Gamepad-Ready), Settings
  render/      Renderer, Licht, Qualitätsstufen
  grass/       Gras-System (Instancing, Shader, Mow-Mask)
  player/      FPS-Controller, Mäher-Ansicht
  mowers/      Mäher-Definitionen + Upgrades
  levels/      Grundstücks-Definitionen
  economy/     Aufträge, Geld, Shop
  audio/       AudioManager, Busse, prozedurale Quellen
  ui/          HUD, Menüs, Touch-Controls
  save/        Persistenz
```

## Später (nach MVP)
- Aufsitzmäher, weitere Mähertypen
- Wartung/Verschleiß, Kundenbewertung, Mitarbeiter (vorerst bewusst nicht im Fokus)
- Echte Modelle (GLTF), Sound-Samples, Musik
- Gamepad-Support
