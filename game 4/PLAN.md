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

### Vertical Slice (M2)
- [x] Boss "Die Große Motte" (einfache Version im Prototyp)
- [ ] 12 Verbesserungen, Evolutionen bei Kombinationen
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

## Risiken

- **Viele ähnliche Spiele:** Das Licht-Thema muss im Thumbnail und in den ersten 10 Sekunden sichtbar sein.
- **Leistung auf alten Handys:** Gegner-Limit und Partikel-Qualität automatisch drosseln.
- **Zu schwer oder zu leicht:** Mit Poki-Testvideos die ersten 3 Minuten balancieren.
