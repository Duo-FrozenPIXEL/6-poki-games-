# Game 4: Glowkeeper (Arbeitstitel)

## Idee

Du bist ein kleiner Laternengeist in einem dunklen Wald. Aus der Finsternis kriechen Schattenwesen auf dich zu.
Dein Licht greift automatisch an: Lichtfunken fliegen zum nächsten Schatten, ein Lichtkreis um dich herum brennt alles,
was zu nahe kommt. Du steuerst nur die Bewegung. Besiegte Schatten lassen Glühsplitter fallen, mit denen du aufsteigst.
Bei jedem Level-Up wählst du eine von drei Verbesserungen. Ein Lauf dauert 5 Minuten, dann kommt der Boss "Die Große Motte".

Genre: Survivor-like (Auto-Attack-Arena). Das Thema Licht gegen Dunkelheit ist zugleich die Spielmechanik:
dein Lichtradius ist dein Sichtfeld und deine Waffe. Je stärker du wirst, desto heller wird der Bildschirm.
Das sieht man sofort, auch auf einem kleinen Handy-Thumbnail.

## Ziel

- **Umsatz:** 10.000 € pro Monat nach dem Global Release.
- **Poki-Kennzahlen:** mehr als 25 % der Tester spielen länger als 3 Minuten, durchschnittliche Spielzeit über 12 Minuten,
  mindestens 1,5 Werbeanzeigen pro täglichem Spieler.
- **Warum das klappen kann:** Poki empfiehlt genau diesen Einstieg selbst (starke Fähigkeiten in den ersten 10 Sekunden).
  Runs sind kurz, das Game Over ist ein natürlicher Werbe-Moment, und "Wiederbeleben" ist eine Rewarded Ad, die Spieler gerne ansehen.

## Core Loop

1. Lauf starten (1 Klick, kein Tutorial-Text).
2. Bewegen, Schatten automatisch besiegen, Splitter einsammeln.
3. Level-Up: 1 von 3 Verbesserungen wählen (alle 20 bis 40 Sekunden).
4. Wellen werden dichter, alle 60 Sekunden ein Elite-Schatten, nach 5 Minuten der Boss.
5. Game Over oder Sieg: Glühsplitter werden zu dauerhaftem "Wachs".
6. Mit Wachs im Laternen-Shop dauerhafte Upgrades kaufen (mehr Leben, mehr Tempo, Startwaffe).
7. Nächster Lauf, etwas stärker. Neue Gebiete (Sumpf, Höhle, Friedhof) werden freigeschaltet.

## Verbesserungen (Auszug)

| Name | Wirkung |
|---|---|
| Funkenflug | Mehr / schnellere Lichtfunken |
| Lichtkreis | Aura, die Schaden in einem Radius macht |
| Prisma | Funken teilen sich beim Treffer |
| Blitzlicht | Alle 6 s ein Lichtblitz über den ganzen Bildschirm |
| Kerzenwachs | Mehr Lebenspunkte und Heilung |
| Leichte Flamme | Schneller bewegen |
| Magnet | Größerer Sammelradius |

## Monetarisierung (Poki SDK)

| Moment | SDK-Aufruf |
|---|---|
| Spiel fertig geladen | `gameLoadingFinished()` |
| Lauf startet / Pause endet | `commercialBreak()` vor `gameplayStart()` |
| Level-Up-Auswahl, Pause, Game Over | `gameplayStop()` |
| Game Over: "Wiederbeleben mit voller Gesundheit" | `rewardedBreak({size:'medium'})`, 1× pro Lauf |
| Ergebnis: "Münzen verdoppeln" | `rewardedBreak({size:'small'})` |
| Level-Up: "Neu würfeln" | `rewardedBreak({size:'small'})` |
| Shop: "Gratis-Kiste" alle 5 Minuten | `rewardedBreak({size:'medium'})` |

Regeln: Rewarded Ads immer klar ankündigen, Belohnung nur bei Erfolg, Spiel bleibt ohne Werbung vollständig spielbar.

## Steuerung

- **Desktop:** WASD oder Pfeiltasten. Leertaste oder P für Pause.
- **Handy/Tablet:** Schwebender Joystick: Daumen irgendwo hinlegen und ziehen. Ein-Daumen-Bedienung.
- Portrait und Landscape. Die Spielwelt passt die sichtbare Fläche an, die Benutzeroberfläche bleibt in den sicheren Ecken.

## Technik

- Reines HTML5 Canvas + JavaScript, keine Engine, keine externen Dateien.
- Grafik prozedural (Formen, Glow, Partikel), Sound mit WebAudio erzeugt. Ziel: Build unter 1 MB.
- Speichern in `localStorage` mit `try/catch`.
- 60 FPS auf Mittelklasse-Handys: Objekt-Pools, einfaches Grid für Kollisionen, maximal ca. 300 Gegner gleichzeitig.

## Meilensteine

| # | Meilenstein | Inhalt |
|---|---|---|
| M1 | Prototyp | Bewegung, 3 Gegnertypen, 6 Verbesserungen, Level-Up, Game Over, Wachs-Shop, SDK-Wrapper |
| M2 | Vertical Slice | Boss, 12 Verbesserungen, Sound, Partikel-Politur, Pause-Menü |
| M3 | Poki Player Fit Test | Upload, Videos der Tester auswerten, ersten 60 Sekunden optimieren |
| M4 | Content | 3 Gebiete, 4 spielbare Laternen, tägliche Herausforderung |
| M5 | Soft Release | Werbe-Momente feinjustieren, Balancing anhand Daten |
| M6 | Global Release + Updates | Alle 3 bis 4 Wochen neues Gebiet oder Event |

## Checkliste

### Planung
- [x] Genre und Idee festlegen
- [x] Core Loop und Monetarisierung planen
- [x] Steuerung Desktop und Mobile planen

### Prototyp (M1)
- [x] Canvas, Skalierung, Portrait und Landscape
- [x] Bewegung Tastatur + Touch-Joystick
- [x] Gegner-Spawns und Wellen
- [x] Auto-Angriff (Funken, Lichtkreis)
- [x] Splitter, XP, Level-Up mit 3 Karten
- [x] Game Over, Wachs, dauerhafter Shop
- [x] Poki-SDK-Wrapper inkl. Rewarded Revive und Verdoppeln
- [x] Speichern mit try/catch

### Feedback Leon (Dezember 2026)
- [x] Zielen mit 3 Schuss-Balken über dem Kopf (links laufen, rechts zielen, Tippen = Auto-Aim)
- [x] Superkräfte 1–3 ab Level 10, 15, 25, bezahlt mit Wachs aus dem Lauf
- [x] Wachszähler oben links
- [x] Abrechnung am Ende mit Zähl-Animation, 10 Wachs = 1 Münze
- [x] Gratis-Kiste mit Öffnungs-Animation, Kisten von Elite-Schatten
- [x] Mehr Upgrade-Stufen im Lauf (12 Verbesserungen) und im Shop (10 Upgrades)

## Meta-Fortschritt und Wettbewerb (Runde 2)

Damit Spieler lange dabei bleiben, gibt es neben den Upgrades drei Gründe zurückzukommen:
**Aussehen sammeln, Kisten öffnen und Rekorde schlagen.**

### Garderobe (Kosmetik für die Laterne)

Im Hauptmenü gibt es eine Garderobe. Outfits ändern Farbe, Kopfbedeckung, Lichtfarbe und bei den besten Stufen auch eine Leuchtspur.
Sie bringen keinen Spielvorteil, das hält das Spiel fair.

| Seltenheit | Farbe | Preise in Münzen |
|---|---|---|
| Gewöhnlich | Grau | 10, 20, 30 |
| Selten | Blau | 40, 50, 75 |
| Besonders | Lila | 100, 120, 150 |
| Mythisch | Rot | 175, 200, 300 |
| Legendär | Gold | 400, 500, 600 |

Dazu 3 Outfits, die es nur aus Kisten gibt (Besonders, Mythisch, Legendär).

### Kisten mit Glücksrad

- Beim Öffnen läuft ein horizontales Band mit Preisen unter einer Markierung durch und wird langsamer. Jedes vorbeilaufende Feld macht ein Klick-Geräusch, am Ende ein Klang passend zur Seltenheit.
- Inhalt: Münzen in verschiedenen Mengen (Farbe von Grau bis Grün nach Menge) und mit geringer Chance Outfits in Seltenheitsfarbe.
- **Normale Kiste:** ca. 8 % Chance auf ein Outfit. **Mythische Kiste:** doppelte Chance (ca. 16 %).
- Doppelte Outfits werden in Münzen umgewandelt.
- Quellen: Gratis-Kiste alle 5 Minuten (Rewarded Ad), Elite-Schatten im Lauf, Belohnung wenn alle Lauf-Upgrades voll sind, Schattenritter und Boss (mythisch), Kauf mit Münzen.

### Wettbewerb

- Rekorde im Hauptmenü: meiste Schatten, längste Zeit, Siege
- Ränge nach Rekord: Funke, Glut, Flamme, Fackel, Leuchtturm, Sonne
- Später: Poki-Bestenliste und tägliche Herausforderung

### Balancing-Regeln

- Superkräfte sind die echten Retter, der Blitz ist nur Unterstützung: kleine Einschläge auf Gruppen (3 bis 10 Schatten), jede Stufe gibt einen Blitz mehr.
- Voll geupgradete Verbesserungen werden im Lauf nicht mehr angeboten.
- Gegner werden mit der Zeit deutlich stärker, neue Gegnertypen kommen dazu.

### Gegner

| Gegner | Ab | Verhalten |
|---|---|---|
| Irrlicht | Start | Schnell, schwach |
| Schatten | 0:20 | Standard |
| Spucker | 0:50 | Hält Abstand, schießt dunkle Kugeln |
| Teiler | 1:10 | Zerfällt beim Tod in 3 Irrlichter |
| Koloss | 1:30 | Langsam, sehr viel Leben |
| Sprinter | 1:50 | Stürmt plötzlich auf dich zu |
| Elite | alle 45 s | Trägt eine Kiste |
| Schattenritter | 2:30 | Mini-Boss mit Sturmangriff, lässt mythische Kiste fallen |
| Große Motte | 5:00 | Boss, schießt Kugelringe, mythische Kiste bei Sieg |

### Feedback Leon, Runde 2
- [x] Kisten im Lauf werden mit dem Glücksrad geöffnet
- [x] Blitz schwächer: kleine Einschläge auf Gruppen, mehr Blitze pro Stufe
- [x] Hauptmenü mit Garderobe, 18 Outfits in 5 Seltenheiten
- [x] Glücksrad mit Münzen und Outfits, mythische Kiste mit doppelter Outfit-Chance
- [x] Voll geupgradete Sachen werden nicht mehr angeboten, sonst Belohnungskiste
- [x] Superkräfte stärker, 4 neue Gegner, stärkere Skalierung
- [x] Rekorde und Ränge

## Late Game (Runde 3)

- **Exotische Sammler-Items** (neue Seltenheit Exotisch, Türkis): Polarlicht 5.000, Kristallherz 8.000, Phönix 12.000, Mondwächter 18.000, Galaxie 24.000, Ewige Flamme 30.000 Münzen. Mit eigenen Effekten (Flügel, Polarlicht, Strahlen, Umlaufbahnen).
- **Ränge mit Bedeutung** nach insgesamt besiegten Schatten: Funke, Glut (+5 % Münzen), Flamme (+10 %), Fackel (+15 %, doppelte tägliche Belohnung), Leuchtturm (+20 %, Superkräfte günstiger), Sonne (+30 % und exotisches Outfit Sonnenkönig).
- **Sammler-Pass** mit 100 Stufen: XP aus jedem Lauf, Belohnungen Münzen, Kisten, mythische Kisten, 5 Pass-Outfits (Stufe 20 bis 100) und 3 Meister-Upgrades (+5 Stufen für die wichtigsten Shop-Upgrades). Level 50 im Lauf = +5 Pass-Stufen.
- **Ewige Nacht**: Nach dem Boss weiterspielen, Gegner skalieren weiter, alle 100 s ein Schattenritter.
- **Tägliche Belohnung** mit 7-Tage-Serie.

### Feedback Leon, Runde 3
- [x] Exotische Items 5.000 bis 30.000 Münzen
- [x] Rang Sonne und alle Ränge mit Belohnungen
- [x] Sammler-Pass mit ca. 100 Stufen, +5 Stufen bei Level 50
- [x] Gründe zum Zurückkommen: tägliche Belohnung, Pass, Ewige Nacht
- [x] Kisten enthalten keine Outfits, die man schon hat

### Vertical Slice (M2)
- [x] Boss "Die Große Motte" (einfache Version im Prototyp)
- [x] 12 Verbesserungen, Evolutionen bei Kombinationen
- [ ] Soundeffekte und Musik (WebAudio)
- [x] Pause-Menü, Ton an/aus
- [ ] Weitere Einstellungen (Grafikqualität)
- [ ] Thumbnail und Titelbild für Poki

### Poki-Release
- [ ] Testen auf iOS Safari, Android Chrome, Desktop
- [ ] Ladezeit prüfen (Ziel unter 2 Sekunden)
- [ ] Spiel mit Adblocker testen
- [ ] Upload im Poki-Developer-Portal, Player Fit Test
- [ ] Soft Release, Kennzahlen auswerten
- [ ] Global Release
- [ ] Update-Plan für die ersten 3 Monate

## Runde 4: Entwicklungen, Gebiete, Tägliche Herausforderung

### Waffen-Entwicklungen
Sind zwei passende Upgrades voll ausgebaut, erscheint beim Level-up eine goldene Karte mit dem Schild **ENTWICKLUNG**.
- **Sonnenfunken** = Funkenflug + Heißes Licht: Funken explodieren beim Treffer.
- **Gewittersturm** = Blitzschlag + Schnelles Laden: doppelt so viele Blitze, dreimal so oft.
- **Heiliger Kreis** = Lichtkreis + Kerzenwachs: Kreis 60 % größer, heilt dich.
- **Regenbogenprisma** = Prisma + Durchschlag: Funken fliegen durch alles und teilen sich dreifach.
- **Kometenschweif** = Leichte Flamme + Magnet: brennende Lichtspur hinter der Laterne.
- Die Belohnungskiste beim Level-up gibt es erst, wenn wirklich nichts mehr zu wählen ist.

### Drei Gebiete
Auswahl im Menü mit ◀ ▶. Jedes Gebiet wird freigeschaltet, wenn man den Boss des vorherigen besiegt.
- **Nachtwald**: Boss Große Motte.
- **Eishöhle** (Schatten +30 % Leben, +30 % Münzen): neuer Gegner Frostschatten (verlangsamt dich), Boss Frostkönigin mit Eis-Spiralen.
- **Ruinen** (Schatten +65 % Leben, +60 % Münzen): neuer Gegner Phantom (teleportiert sich neben dich), Boss Schattenkönig, der sich teleportiert und Ringe schießt.
- Jedes Gebiet hat eigene Farben, eigene Deko und eigene Leuchtfarben.

### Tägliche Herausforderung
- Knopf "Tages-Challenge" im Menü. Zwei Regeln pro Tag, aus dem Datum berechnet (gleich für alle Spieler): Glaskanone, Flinke Schatten, Dunkle Nacht, Schwarm, Ritterjagd, Nur Funken.
- Ziel: 3 Minuten im Nachtwald überleben. Die Leiste im HUD zeigt die Regeln und die Restzeit.
- Der erste Sieg am Tag gibt 300 Münzen und eine mythische Kiste. Danach kann man weiterspielen, aber ohne neue Belohnung.

### Optik
- Schatten, Wachs, Funken und Partikel leuchten farbig (additive Glow-Sprites), die Dunkelheit ist etwas heller und je Gebiet eingefärbt.

### Poki SDK (geprüft)
- gameLoadingFinished genau einmal, gameplayStart/Stop nur um echtes Spielen (Stopp bei Level-up, Kiste, Pause, Tod, Ende).
- commercialBreak nur vor einem Lauf (Spielen, Nochmal), nicht mehr beim Fortsetzen aus der Pause.
- rewardedBreak nur freiwillig: Neu würfeln, Wiederbeleben, Münzen verdoppeln, Gratis-Kiste. Ton ist während Werbung stumm.

## Risiken

- **Viele ähnliche Spiele:** Das Licht-Thema muss im Thumbnail und in den ersten 10 Sekunden sichtbar sein.
- **Leistung auf alten Handys:** Gegner-Limit und Partikel-Qualität automatisch drosseln.
- **Zu schwer oder zu leicht:** Mit Poki-Testvideos die ersten 3 Minuten balancieren.
