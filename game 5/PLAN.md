# Game 5: Sky Café (Arbeitstitel, vorher "Sky Café Tycoon")

## Idee

Du bist **Wölkchen**, ein flauschiger Wolken-Barista, und führst ein kleines Café auf einer schwebenden Insel im Abendhimmel.
Gäste (Hasen, Bären, Katzen, Frösche) landen mit bunten Heißluftballons und bestellen Kakao, Kuchen, Eis, Tee oder Torte.
Du läufst zwischen den Stationen und der Theke hin und her, nimmst fertige Sachen auf und bringst sie zu den Gästen,
bevor ihre Geduld ausläuft. Eine Schicht dauert 4 Minuten, am Ende kommt der große Ansturm mit der Gourmet-Kritikerin.

Genre: Arcade-Management (Laufen, Aufnehmen, Ausliefern) mit Roguelite-Level-Ups. Dieselbe Grundstruktur wie Glowkeeper,
aber hell, bunt und gemütlich (Pastell-Himmel, Holz, Markisen, Ballons).

## Ziel

- **Umsatz:** 10.000 € pro Monat nach dem Global Release.
- **Poki-Kennzahlen:** durchschnittliche Spielzeit über 15 Minuten, Wiederkehr am nächsten Tag über 20 %, mindestens 2 Werbeanzeigen pro täglichem Spieler.
- **Warum das klappen kann:** Management- und Café-Spiele sind auf Poki dauerhaft beliebt und sprechen ein breites, auch jüngeres Publikum an. Kurze Schichten, viele Pausen für Werbung, starkes Sammel- und Pass-System für Wiederkehr.

## Grundstruktur (wie Glowkeeper)

| Baustein | In Sky Café |
|---|---|
| Lauf-Währung | Trinkgeld (Zähler oben links) |
| Münzen | Am Ende: 10 Trinkgeld = 1 Münze, plus Rang-Bonus |
| Level-Ups im Lauf | XP pro Gast, 3 Karten zur Wahl, volle Upgrades kommen nicht mehr, sonst Belohnungskiste |
| Superkräfte (mit Trinkgeld) | Espresso-Rausch ab Lv 5, Geduldswolke ab Lv 10, Goldene Stunde ab Lv 15 |
| Kisten | Horizontales Glücksrad, normal und mythisch (2× Outfit-Chance), keine doppelten Outfits |
| Kosmetik | Garderobe für Wölkchen: Farben, Hüte, Effekte in 6 Seltenheiten bis Exotisch (5.000 bis 30.000) |
| Hauptmenü | Vorschau, Rekorde, Rang, Garderobe, Kisten, Upgrades, Sammler-Pass |
| Late Game | Sammler-Pass (100 Stufen, +5 bei Level 50), Ränge mit Boni, Überstunden (Endlos), tägliche Belohnung |

## Core Loop

1. Schicht startet, Gäste landen per Ballon und stellen sich an die Theke.
2. Stationen produzieren automatisch, du läufst hin und nimmst auf (nur was gebraucht wird).
3. Zum Gast laufen = ausliefern. Schnell sein gibt mehr Trinkgeld.
4. Verärgerte Gäste kosten ein Herz. Keine Herzen mehr = Schicht vorbei.
5. Level-Ups: schneller laufen, größeres Tablett, schnellere Maschinen, Helferbienen, neue Stationen.
6. Nach 4 Minuten Schicht geschafft: mythische Kiste, optional Überstunden.

## Gäste

| Gast | Ab | Besonderheit |
|---|---|---|
| Normal (Hase, Bär, Katze, Frosch) | Start | 1 Bestellung |
| Doppelbestellung | 1:30 | 2 Sachen |
| VIP | 1:00 | Krone, 3× Trinkgeld, etwas ungeduldiger |
| Kritiker | 2:00 | Monokel, sehr ungeduldig, 3× XP |
| Gourmet-Kritikerin | 3:20 | Boss: 3 Sachen, riesiges Trinkgeld, mythische Kiste |

## Monetarisierung (Poki SDK)

| Moment | SDK-Aufruf |
|---|---|
| Schicht startet / Pause endet | `commercialBreak()` vor `gameplayStart()` |
| Level-Up, Pause, Schichtende | `gameplayStop()` |
| "Weitermachen mit 3 Herzen" | `rewardedBreak({size:'medium'})` |
| "Münzen verdoppeln" | `rewardedBreak({size:'small'})` |
| "Neu würfeln" beim Level-Up | `rewardedBreak({size:'small'})` |
| Gratis-Kiste alle 5 Minuten | `rewardedBreak({size:'medium'})` |

## Steuerung

- **PC:** WASD oder Pfeiltasten, 1 2 3 für Superkräfte, P für Pause.
- **Handy:** Daumen irgendwo hinlegen und ziehen (schwebender Joystick), Superkräfte unten antippen.
- Aufnehmen und Ausliefern passiert automatisch beim Hinlaufen.

## Technik

HTML5 Canvas, eine Datei, keine externen Dateien, gleicher Poki-SDK-Wrapper wie Glowkeeper. Grafik prozedural in Pastellfarben, Sound mit WebAudio.

## Meilensteine

| # | Meilenstein | Inhalt |
|---|---|---|
| M1 | Prototyp | Komplette Grundstruktur spielbar (dieser Stand) |
| M2 | Vertical Slice | Mehr Inseln (Strand, Schnee), Sounds und Musik, Balancing |
| M3 | Poki Player Fit Test | Upload, ersten 60 Sekunden optimieren |
| M4 | Content | Neue Gäste, saisonale Events, mehr Outfits |
| M5 | Soft Release | Werbe-Momente und Wirtschaft nach Daten |
| M6 | Global Release + Updates | Alle 3 bis 4 Wochen neue Insel oder Event |

## Checkliste

### Planung
- [x] Idee auf Glowkeeper-Grundstruktur angepasst
- [x] Core Loop, Gäste, Monetarisierung, Steuerung

### Prototyp (M1)
- [x] Insel, Stationen, Theke, Ballon-Gäste mit Geduld
- [x] Laufen mit Tastatur und Touch-Joystick, automatisches Aufnehmen und Ausliefern
- [x] Herzen, Trinkgeld-Zähler, Level-Ups mit 12 Verbesserungen inkl. neuer Stationen und Helferbienen
- [x] 3 Superkräfte
- [x] Gourmet-Kritikerin als Schicht-Boss, Überstunden
- [x] Abrechnung mit Zähl-Animation, Münzen
- [x] Hauptmenü, Garderobe, Kisten mit Glücksrad, Upgrades, Sammler-Pass, Ränge, tägliche Belohnung

### Danach
- [ ] Zweite Insel und Musik
- [ ] Testen auf iOS Safari, Android Chrome, Desktop
- [ ] Upload, Player Fit Test, Soft Release, Global Release

## Risiken

- **Zu hektisch für Anfänger:** erste Minute mit wenigen Gästen und viel Geduld.
- **Zu wenig Abwechslung:** neue Stationen per Level-Up und spezielle Gäste halten jede Schicht frisch.
