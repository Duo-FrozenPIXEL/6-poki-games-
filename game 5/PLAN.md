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

## Runde 2 (Leons Feedback: zu eintönig)

**Mini-Aufgaben an Stationen** (Leertaste, E oder der orange Knopf auf dem Handy):
- Eis wird von Hand gekugelt: 3× tippen = 1 Eis
- Torte muss verziert werden: 3× tippen, wenn der Strich im grünen Feld ist
- Die Kakaomaschine klemmt ab und zu: 5× tippen zum Reparieren
- Kuchen verbrennt, wenn er zu lange im Ofen bleibt: 4× tippen zum Putzen
- Tee wird bitter, wenn er länger als 12 s wartet

**Spielerprofil** (wie Brawl Stars): Rang-Abzeichen, Outfit-Vorschau und Online-Name. Der Name wird aus zwei Listen zusammengesetzt
(zum Beispiel „Honighase“), so gibt es keine Schimpfwörter und keinen Chat (Poki-Regel). 11 Namenseffekte von 50 bis 5.000 Münzen:
Farben, Regenbogen, Welle, Glitzer, Feuer, Neon, Galaxie.

**Backwettbewerb** (echtes 1 gegen 1):
- Turnierbaum mit 16 Bäckern: Achtelfinale, Viertelfinale, Halbfinale, Finale. Der Baum wird vor und nach jedem Duell gezeigt, im Spiel stehen Runde und Zähler oben.
- Wer zuerst 50 Gäste bedient, kommt weiter. Zähler für dich und den Gegner: wie viele Gäste noch fehlen.
- Keine Upgrades: keine Level-ups, keine Shop-Boni, keine Bienen. Alle Stationen offen, 3 Sachen tragen, Superkräfte ja.
- Jede Runde ein anderer Hintergrund: Morgenwiese, Kirschblütenhain, Abendrot-Bucht, Sternennacht-Finale.
- Finale mit Hindernissen: Pfützen bremsen, eine Katze liegt im Weg, Windböen schieben dich.
- Sabotagen mit Trinkgeld: Geist 40 (schmeißt 5 s das Getragene runter), Rattenplage 60 (Ratten blockieren Stationen, drüberlaufen verjagt sie),
  Gäste-Flucht 90 (10 s keine Gäste), Lähmung 70 (15 s halb so schnell). Je 20 s Abklingzeit.
- 1. Platz: 1.000 Münzen, 10 Sammler-Pass-Stufen, Rang +1. Trostpreise 40/100/200/400 Münzen je nach Runde.
- Technik: Poki netlib (WebRTC peer to peer, Signaling kostenlos von Poki). Findet sich in 20 s kein Spieler, springt ein als „Bot“ markierter Gegner ein.

**Party-Modus**: 2 bis 4 Freunde über einen Raumcode in einem gemeinsamen Café. Geteilte Herzen und geteiltes Trinkgeld, alle Stationen offen,
keine Upgrades. Der Host rechnet das Café und schickt es an alle. Am Ende bekommt jeder die vollen Münzen.

- [x] Mini-Aufgaben an Stationen
- [x] Spielerprofil mit Rang-Abzeichen, Outfit, Name, Namenseffekten
- [x] Backwettbewerb mit Turnierbaum, Zählern, Hintergründen, Finale-Hindernissen, Sabotagen, Preisen
- [x] Party-Modus mit Raumcode
- [x] Zwei Spieler gleichzeitig getestet (zwei Browser-Tabs)
- [ ] Nach dem Upload: Poki-Spiel-ID in `NET_GAME_ID` eintragen und mit zwei Geräten über das Internet testen

## Runde 3: Café, Orte, Album, Kombis

- **Café einrichten** (Kachel „Einrichten“): 11 Möbel und Deko-Stücke (60 bis 1500 Münzen), 7 Bodenfarben, 8 Wandfarben. Gekaufte Stücke stehen im Café, mit Vorschau im Menü. Antippen stellt auf oder räumt weg. Jedes aufgestellte Stück gibt +2 bis 3 % Trinkgeld, zusammen höchstens +20 %. Gilt nur in normalen Schichten, nicht im Backwettbewerb und in der Party. Wird gespeichert (`save.deco`).
- **Orte**: Wolkeninsel, Strand-Café (1200 Münzen, +10 % Trinkgeld) und Winter-Hütte (3000 Münzen, +15 % Geduld, +5 % Trinkgeld). Auswahl im Hauptmenü über „Schicht starten“. Jeder Ort hat eigenen Hintergrund (Meer und Palmen, Schnee und Tannen), eigene Farben und eigene Speisen mit eigener Zeichnung (Smoothie, Waffel, Softeis, Eistee, Kokostorte bzw. Heiße Schoko, Lebkuchen, Bratapfel, Punsch, Sternentorte).
- **Gäste-Album** (Kachel „Gäste-Album“): 8 Tiere (Hase, Bär, Katze, Frosch, Fuchs, Panda, Pinguin, Eule) und 3 seltene Gäste (Einhorn, Mini-Drache, Axolotl, funkeln). Ein Gast wird entdeckt, sobald man ihn bedient. Sterne bei 10, 50 und 200 bedienten Gästen, die Münzen holt man im Album ab. Unentdeckte Gäste sind Silhouetten. Jeder Ort hat Lieblingsgäste, die öfter kommen.
- **Rezept-Kombis** (Kachel „Rezepte“): 5 Rezepte pro Ort. Bestellt ein Gast genau die zwei Sachen eines Rezepts, gibt es ×1,5 Trinkgeld und einen bunten „Kombi!“-Effekt. Das Rezeptbuch zeigt gefundene Rezepte, der Rest bleibt „???“.
- Bunter: farbige Menü-Kacheln, Café-Wand mit Markise und Fenstern, bunte Theke und Blumen.
- Poki: `gameLoadingFinished` genau einmal, kein Werbeblock mehr beim Weiterspielen nach der Pause (nur zwischen Schichten), Ton aus während Werbung.

## Risiken

- **Zu hektisch für Anfänger:** erste Minute mit wenigen Gästen und viel Geduld.
- **Zu wenig Abwechslung:** neue Stationen per Level-Up und spezielle Gäste halten jede Schicht frisch.
