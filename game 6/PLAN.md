# Game 6: Pogo Post (Arbeitstitel)

## Idee

Du bist ein Postbote auf einem Pogo-Stick und hüpfst über die Dächer einer verwinkelten Stadt.
Halten = Sprung aufladen, Loslassen = springen. Während des Flugs kippt der Stab langsam nach vorne,
landest du schief, fliegst du kopfüber in den Briefkasten. Ziel jedes Levels: in den richtigen Schornstein
oder Briefkasten treffen und dabei Briefmarken einsammeln. Kurze Level (15 bis 40 Sekunden),
Neustart in unter 1 Sekunde, lustige Wackel-Physik beim Scheitern.

Genre: One-Tap-Skill-Plattformer mit Physik. Solche Spiele sind auf Poki sehr beliebt, weil man sie
sofort versteht, sie auf dem Handy mit einem Finger funktionieren und das Scheitern selbst Spaß macht.

## Ziel

- **Umsatz:** 10.000 € pro Monat nach dem Global Release.
- **Poki-Kennzahlen:** mehr als 30 % der Tester spielen länger als 3 Minuten, durchschnittliche Spielzeit über 10 Minuten,
  mindestens 1,5 Werbeanzeigen pro täglichem Spieler.
- **Warum das klappen kann:** Jedes Levelende ist eine natürliche Pause für `commercialBreak`.
  Lustige Fehlschläge machen das Spiel gut für Clips (TikTok, YouTube Shorts), was direkte Spieler bringt (100 % Umsatzanteil).

## Core Loop

1. Level startet sofort.
2. Halten zum Aufladen, Loslassen zum Springen, in der Luft durch kurzes Tippen das Gleichgewicht halten.
3. Ziel treffen: 1 bis 3 Sterne (Zeit, Briefmarken, keine Stürze).
4. Briefmarken schalten Kostüme und Pogo-Sticks frei (rein optisch, aber sehr gefragt).
5. Alle 10 Level ein neues Viertel (Altstadt, Hafen, Hochhäuser, Schneedorf, Wolkenstadt).

## Monetarisierung (Poki SDK)

| Moment | SDK-Aufruf |
|---|---|
| Spiel geladen | `gameLoadingFinished()` |
| "Nächstes Level" oder "Nochmal" | `commercialBreak()` vor `gameplayStart()` |
| Level geschafft, Menü, Pause | `gameplayStop()` |
| "Level überspringen" (nach 3 Fehlversuchen) | `rewardedBreak({size:'medium'})` |
| "Briefmarken verdreifachen" | `rewardedBreak({size:'small'})` |
| Kostüm sofort freischalten | `rewardedBreak({size:'large'})` |
| "Checkpoint-Flagge" in langen Leveln | `rewardedBreak({size:'small'})` |

## Steuerung

- **Desktop:** Leertaste oder Maustaste halten und loslassen. Pfeiltasten links/rechts zum Ausbalancieren.
- **Handy/Tablet:** Bildschirm halten und loslassen. Linke/rechte Bildschirmhälfte antippen zum Ausbalancieren.
- Portrait und Landscape, die Kamera zoomt so, dass Start und Ziel sichtbar bleiben.
- Erklärung nur durch eine animierte Hand beim ersten Level, kein Text.

## Technik

- HTML5 Canvas + eigene kleine 2D-Physik (ein Stab mit zwei Punkten, Federkraft, Winkel), keine Engine.
- Level als JSON (Rechtecke, Schrägen, Ziele), eigener kleiner Level-Editor im Browser.
- Grafik prozedural oder kleine Sprites, Ziel: Build unter 2 MB.
- Speichern in `localStorage` (try/catch).

## Meilensteine

| # | Meilenstein | Inhalt |
|---|---|---|
| M1 | Prototyp | Pogo-Physik, 5 Testlevel, Sterne, Neustart |
| M2 | Vertical Slice | Level-Editor, 20 Level, Kostüme, Sound, Ragdoll-Sturz |
| M3 | Poki Player Fit Test | Upload, Schwierigkeitskurve anhand Videos anpassen |
| M4 | Content | 50 Level in 5 Vierteln, tägliches Level |
| M5 | Soft Release | Skip-Rate und Abbruch pro Level auswerten |
| M6 | Global Release + Updates | Alle 2 Wochen 10 neue Level |

## Checkliste

### Planung
- [x] Genre und Idee festlegen
- [x] Core Loop und Monetarisierung planen
- [x] Steuerung Desktop und Mobile planen

### Prototyp (M1)
- [ ] Pogo-Physik (Aufladen, Sprung, Kippen, Landung)
- [ ] Kollision mit Dächern und Schrägen
- [ ] Ziel, Sterne, Briefmarken
- [ ] Sofort-Neustart
- [ ] Steuerung Tastatur, Maus und Touch
- [ ] Poki-SDK-Wrapper

### Vertical Slice (M2)
- [ ] Level-Editor (JSON Export)
- [ ] 20 Level mit steigender Schwierigkeit
- [ ] Kostüm-Shop
- [ ] Sound, Wackel- und Sturz-Animation
- [ ] Rewarded Ads: Überspringen, Verdreifachen

### Poki-Release
- [ ] Testen auf iOS Safari, Android Chrome, Desktop
- [ ] Build-Größe unter 2 MB prüfen
- [ ] Spiel mit Adblocker testen
- [ ] Upload, Player Fit Test, Soft Release, Global Release
- [ ] Level-Update-Plan

## Risiken

- **Zu frustrierend:** Die ersten 5 Level müssen fast unmöglich zu verlieren sein. Skip-Option ab 3 Fehlversuchen.
- **Physik fühlt sich falsch an:** Viel Zeit für das Sprung-Gefühl im Prototyp einplanen.
- **Levelnachschub:** Ohne Editor dauert jedes Level zu lange, deshalb Editor schon in M2.
