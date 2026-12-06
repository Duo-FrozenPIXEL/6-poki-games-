# UI-Überarbeitung – Analyse & Bild-Assets

Stand: 2026-12-05 – **alle Assets eingebaut** (`public/ui`, Pfade zentral in `src/ui/assets.ts`).
Freisteller per ImageMagick: Magenta mit 30 % Fuzz entfernt, Alpha 1 px erodiert und leicht weichgezeichnet.

## Ist-Zustand (kurz)

| Screen | Beobachtung |
|---|---|
| Titel | Nur Text-Logo „RASENFUCHS“, dunkler leerer Showroom hinter dem Mäher, kein Markengefühl. |
| Laden | Spinner auf Verlauf – kein Bild, keine Tipps. |
| Briefing | Sauber, aber reiner Text: kein Kundengesicht, keine Vorschau des Grundstücks. Viel Text, Steuerung doppelt (Briefing + HUD). |
| HUD | Funktional. Tastenhinweise unten links sind kontrastschwach und dauerhaft sichtbar (Clutter). Fortschrittsbalken oben klein, 90-%-Marke unbeschriftet. |
| Werkstatt | Generische dünne Linien-Icons, kein Mäher-Bild. |
| Ergebnis | Kein Belohnungsmoment (kein Stempel, keine Animation). |
| Allgemein | Einheitlicher „Glas-Panel“-Look ohne Identität; Systemschrift. |

## Stil-Richtung: „Gartenbetrieb Rasenfuchs“
Warm, freundlich, leicht illustrativ – Auftragszettel/Klemmbrett-Anmutung statt Tech-Glas.

- Farben: Fuchs-Orange `#E8762B`, Rasengrün `#5FBF3A`, Sonnengelb `#F2B632`, Creme `#F6F0E1`, Waldgrün dunkel `#142219`
- Schrift: rundliche Display-Schrift für Überschriften (z. B. *Baloo 2* oder *Nunito Black*, lokal eingebunden), *Inter* für Fließtext
- Code-Änderungen (ohne Bilder): Tastenhinweise einklappbar (H) / nach 10 s ausblenden, größerer Fortschrittsbalken mit „90 %“-Label, Briefing als Auftragszettel, Ergebnis mit Stempel-Animation + hochzählendem Betrag

## Technische Vorgaben für alle Bilder

- Ablage: `public/ui/…` (wird von Vite 1:1 ausgeliefert)
- Fotos/Hintergründe → **WebP**, Qualität 80–85
- Freisteller (Logo, Icons, Stempel) → **PNG-24 mit Alpha**
- Immer ~2× der Anzeigegröße liefern (Retina)
- Freisteller: Wenn das Tool keine Transparenz kann, auf **flachem Magenta `#FF00FF`** erzeugen und danach freistellen (Magenta kommt in der Palette nicht vor, Grün schon)
- Kein Text im Bild, außer wo angegeben – Schrift kommt aus HTML/CSS

### Stil-Anker (vor jeden Prompt setzen)
```
Stylized semi-realistic game UI illustration, soft painterly shading, clean readable shapes, warm late-afternoon sunlight, cozy suburban garden mood. Color palette: fox orange #E8762B, lawn green #5FBF3A, sunflower yellow #F2B632, cream #F6F0E1, deep forest green #142219. No text, no letters, no watermark, no logos.
```

## Asset-Liste

| # | Asset | Generieren (Seitenverh. / Pixel) | Liefern als | Anzeige |
|---|---|---|---|---|
| 1 | Fuchs-Emblem (Logo) | 1:1 · 1024×1024 | `public/ui/logo-fox.png` 512×512 PNG Alpha | Titel neben Schriftzug ~140 px, Favicon/App-Icon |
| 2 | Titel-/Lade-Hintergrund | 16:9 · ≥ 1920×1080 | `public/ui/title-bg.webp` 1920×1080, < 400 KB | Vollbild hinter Titel & Ladebildschirm |
| 3a–c | Kunden-Porträts | 1:1 · 1024×1024 | `public/ui/clients/huber.webp`, `albers.webp`, `weidenfeld.webp` je 512×512 | Briefing, rund 72–96 px |
| 4a–c | Grundstücks-Postkarten | 3:2 · 1536×1024 | `public/ui/lots/sonnenweg.webp`, `lindenstrasse.webp`, `seeblick.webp` je 960×640 | Briefing-Kopfbild ~520 px breit |
| 5 | Stempel „ERLEDIGT“ | 1:1 · 1024×1024 | `public/ui/stamp-done.png` 512×512 PNG Alpha | Ergebnis-Screen, schräg ~180 px |
| 6a–d | Upgrade-Icons | 1:1 · 1024×1024 | `public/ui/icons/deck.png`, `drive.png`, `engine.png`, `catcher.png` je 256×256 PNG Alpha | Werkstatt 40–48 px |
| 7 | Münze (Geld-Icon) | 1:1 · 1024×1024 | `public/ui/icons/coin.png` 128×128 PNG Alpha ✅ eingebaut | HUD-Kontostand & Werkstatt-Pill, 24 px |

Mäher-Bilder werden **nicht** generiert – die rendern wir direkt aus dem 3D-Showroom, damit sie zum Modell passen.

## Prompts (jeweils Stil-Anker davor)

### 1 – Fuchs-Emblem
```
Mascot emblem of a friendly, clever red fox wearing a small green work cap, head and shoulders, confident grin, slightly turned three-quarter view, bold clean silhouette with a thick cream outline, simple soft shading, centered, readable at small sizes like an app icon, isolated on a flat solid magenta #FF00FF background.
```

### 2 – Titel-/Lade-Hintergrund (Backdrop hinter dem 3D-Mäher)
```
Wide establishing shot of a sunny suburban backyard at golden hour, freshly mowed lawn with crisp light and dark mowing stripes leading into the distance, white picket fence, apple tree, colorful flower beds, a modest house edge on the far right, soft bokeh depth of field. Composition: the left third is calm, darker and low-detail (deep green shadow of a hedge) to hold menu text; the center-right foreground is an empty, evenly lit lawn area where a lawnmower will be placed later. No people, no lawnmower, no vehicles. 16:9 widescreen.
```

### 3a – Kundin Familie Huber (Vorgarten Sonnenweg 3)
```
Portrait avatar of a cheerful woman in her late 30s, Mrs. Huber, messy bun, gardening gloves on her shoulder, friendly wave, warm smile, standing in front of a small front garden with an apple tree, head and shoulders, centered, soft blurred background, square crop, game character portrait style.
```

### 3b – Kunde Herr Albers (Garten Lindenstraße 12)
```
Portrait avatar of a slightly grumpy but likable man in his 50s, Mr. Albers, short gray beard, checkered flannel shirt, arms crossed, raised eyebrow, family garden with a trampoline and a wooden shed blurred behind him, head and shoulders, centered, square crop, game character portrait style.
```

### 3c – Kundin Dr. Weidenfeld (Villa Seeblick)
```
Portrait avatar of an elegant older woman in her 60s, Dr. Weidenfeld, silver bob haircut, pearl earrings, cream blazer, polite reserved smile, large villa garden with a pond and old trees blurred behind her, head and shoulders, centered, square crop, game character portrait style.
```

### 4a – Postkarte Vorgarten Sonnenweg 3
```
Isometric three-quarter bird's-eye view of a small German front garden: tall overgrown lawn, one apple tree, a garden gnome, a grey paved path to a white house door, low white picket fence, flower bed along the house. Charming diorama look, sunny afternoon, soft shadows, 3:2 landscape.
```

### 4b – Postkarte Garten Lindenstraße 12
```
Isometric three-quarter bird's-eye view of a medium family backyard: tall overgrown lawn, a round trampoline, a small wooden garden shed, stepping stones crossing the grass, several flower beds, wooden fence, a car trailer parked at the edge. Charming diorama look, sunny afternoon, soft shadows, 3:2 landscape.
```

### 4c – Postkarte Villa Seeblick
```
Isometric three-quarter bird's-eye view of a large luxurious villa garden: wide overgrown lawn, an oval pond with reeds, a light gravel path, several big old trees, two green waste containers, elegant white villa in the background, glimpse of a lake beyond. Charming diorama look, sunny afternoon, soft shadows, 3:2 landscape.
```

### 5 – Stempel „ERLEDIGT“
```
Rubber ink stamp imprint, circular badge with a double ring border, a small lawnmower silhouette and grass blades in the center, the word "ERLEDIGT" arched along the top, slightly rough distressed ink texture, single color fox orange #E8762B, flat, no shading, slight rotation, isolated on a flat solid magenta #FF00FF background.
```
> Falls das Tool Text schlecht rendert: `the word "ERLEDIGT" …` entfernen – der Schriftzug kommt dann per CSS drauf.

### 6 – Upgrade-Icons (gleiche Session/Seed für alle vier, damit der Stil gleich bleibt)
Gemeinsamer Icon-Zusatz:
```
Game UI icon, chunky rounded shapes, thick dark forest green #142219 outline, two-tone flat fill with one soft highlight, slight 3/4 view, centered with generous padding, readable at 40 pixels, isolated on a flat solid magenta #FF00FF background.
```
- **6a Mähdeck** (`deck.png`): `A round lawnmower cutting deck seen from below with a shiny steel blade, lawn green and steel grey.`
- **6b Radantrieb** (`drive.png`): `A rubber lawnmower wheel with a small gear and speed lines, fox orange hub.`
- **6c Motor** (`engine.png`): `A small single-cylinder lawnmower petrol engine with a pull-start handle, fox orange casing.`
- **6d Fangkorb** (`catcher.png`): `A grass catcher bag basket overflowing with fresh green grass clippings, dark fabric with lawn green clippings.`

### 7 – Münze (Stil-Anker + gemeinsamer Icon-Zusatz aus 6 davor)
```
A single shiny gold coin, front view tilted very slightly, thick raised rim, an embossed simple fox head silhouette in the center (pointed ears, narrow snout), sunflower yellow #F2B632 face with warm darker gold #C98A1E relief and one bright highlight on the upper left rim, no numbers, no letters, no euro sign.
```
> Wichtig ist, dass man die Münze bei 20 px noch erkennt: ein großer, klarer Fuchskopf und keine Feinheiten. Wird der Fuchs matschig, schreib statt `fox head silhouette` lieber `a single bold grass blade`.

## Nachbearbeitung (Checkliste)
1. Freisteller: Magenta entfernen (z. B. remove.bg, Photoshop „Farbbereich“, oder `rembg`), Rand 1 px entsäumen.
2. Auf Zielgröße skalieren (Lanczos), dann exportieren:
   - WebP: `cwebp -q 82 in.png -o out.webp`
   - PNG: mit `pngquant --quality 80-95` verkleinern
3. Dateien unter den Pfaden oben ablegen – nach dem UI-Umbau lädt der Code sie dort und fällt auf CSS-Platzhalter zurück, solange sie fehlen.
