# Game 5: Sky Café Tycoon (Arbeitstitel)

## Idee

Du eröffnest ein winziges Café auf einer schwebenden Wolkeninsel. Gäste kommen mit Heißluftballons angeflogen.
Du läufst mit deiner Figur zwischen den Stationen hin und her: Kakao aus der Maschine holen, Wolkenkuchen aus dem Ofen,
an der Theke bedienen, Münzen einsammeln. Mit dem Geld kaufst du neue Stationen, baust Brücken zu neuen Inseln
(Eisdiele, Teegarten, Sternen-Bäckerei) und stellst Helfer ein, die Wege für dich übernehmen.
Später läuft das Café auch, wenn du weg bist (Offline-Einnahmen).

Genre: Idle-/Management-Tycoon mit aktiver Lauf-Steuerung. Dieses Genre hat auf Poki die längsten Sessions
und Spieler kommen mehrmals am Tag zurück, weil Geld weiterläuft.

## Ziel

- **Umsatz:** 10.000 € pro Monat nach dem Global Release.
- **Poki-Kennzahlen:** durchschnittliche Spielzeit über 18 Minuten, Wiederkehr am nächsten Tag über 20 %,
  mindestens 2 Werbeanzeigen pro täglichem Spieler.
- **Warum das klappen kann:** Tycoon-Spiele sind auf Poki dauerhaft unter den Top-Spielen. Jedes Upgrade ist ein
  natürlicher Moment für eine Rewarded Ad ("Doppeltes Tempo für 3 Minuten"), ohne dass Werbung stört.

## Core Loop

1. Gäste landen und stellen sich an.
2. Du holst Produkte an Stationen und bringst sie zur Theke (gehen = automatisch aufnehmen und abgeben).
3. Gäste zahlen, Münzen stapeln sich an der Kasse, du sammelst sie ein.
4. Auf goldenen Bauflächen Münzen ausgeben: neue Station, Upgrade, Helfer.
5. Neue Insel freischalten, neue Produkte, mehr Gäste.
6. Nach 5 Inseln: "Neue Wolke" (Prestige) mit dauerhaftem Bonus.

## Monetarisierung (Poki SDK)

| Moment | SDK-Aufruf |
|---|---|
| Spiel geladen | `gameLoadingFinished()` |
| Insel freigeschaltet, Rückkehr aus Menü | `commercialBreak()` vor `gameplayStart()` |
| Shop, Menü, Insel-Karte offen | `gameplayStop()` |
| "Doppeltes Tempo für 3 Minuten" | `rewardedBreak({size:'medium'})` |
| VIP-Gast mit 5-fachem Trinkgeld | `rewardedBreak({size:'small'})` |
| Offline-Einnahmen verdoppeln | `rewardedBreak({size:'medium'})` |
| Gratis-Helfer für 5 Minuten | `rewardedBreak({size:'small'})` |

Kein Fortschritt hinter Werbung versteckt: alles ist auch ohne Werbung erreichbar, Werbung beschleunigt nur.

## Steuerung

- **Desktop:** WASD oder Pfeiltasten, alternativ Klicken und Halten in Laufrichtung.
- **Handy/Tablet:** Schwebender Joystick mit dem Daumen.
- Sammeln, Abgeben und Kaufen passieren automatisch beim Darüberlaufen: keine weiteren Knöpfe nötig.
- Portrait zuerst (Kamera von schräg oben folgt der Figur).

## Technik

- HTML5 Canvas 2D mit isometrischer Darstellung, keine Engine.
- Grafik als kleine, selbst gezeichnete Sprite-Sheets oder prozedural. Ziel: Build unter 3 MB.
- Speicherstand in `localStorage` (try/catch), Offline-Einnahmen per Zeitstempel. Poki synchronisiert Cloud-Saves für eingeloggte Spieler.
- Wirtschaft in einer Tabelle (JSON), damit Balancing ohne Code-Änderung geht.

## Meilensteine

| # | Meilenstein | Inhalt |
|---|---|---|
| M1 | Prototyp | 1 Insel, 2 Produkte, Gäste, Theke, Kasse, Bauflächen, Speichern |
| M2 | Vertical Slice | 2 Inseln, Helfer, Upgrades, Sound, Rewarded Ads |
| M3 | Poki Player Fit Test | Upload, ersten 3 Minuten optimieren |
| M4 | Content | 5 Inseln, Prestige, Offline-Einnahmen, Deko |
| M5 | Soft Release | Wirtschaft balancieren anhand Spielzeit-Daten |
| M6 | Global Release + Updates | Saison-Inseln (Winter, Sommer), neue Produkte |

## Checkliste

### Planung
- [x] Genre und Idee festlegen
- [x] Core Loop und Monetarisierung planen
- [x] Steuerung Desktop und Mobile planen

### Prototyp (M1)
- [ ] Isometrische Insel, Kamera folgt der Figur
- [ ] Bewegung Tastatur + Touch-Joystick
- [ ] Stationen: Produkte stapeln, aufnehmen, abgeben
- [ ] Gäste-Warteschlange und Bezahlung
- [ ] Bauflächen mit Münz-Countdown
- [ ] Speichern mit try/catch
- [ ] Poki-SDK-Wrapper

### Vertical Slice (M2)
- [ ] Helfer-KI (laufen feste Wege)
- [ ] Zweite Insel mit Brücke
- [ ] Rewarded Ads: Tempo, VIP-Gast, Gratis-Helfer
- [ ] Sound und Musik
- [ ] Wirtschafts-Tabelle und Balancing-Tool

### Poki-Release
- [ ] Testen auf iOS Safari, Android Chrome, Desktop
- [ ] Build-Größe unter 3 MB prüfen
- [ ] Spiel mit Adblocker testen
- [ ] Upload, Player Fit Test, Soft Release, Global Release
- [ ] Update-Plan für die ersten 3 Monate

## Risiken

- **Langsamer Start:** In den ersten 60 Sekunden muss der Spieler schon 2 Dinge kaufen können.
- **Wirtschaft kippt:** Zu schnelle Inflation macht das Spiel langweilig. Kurven früh testen.
- **Genre ist voll:** Das Wolken-Thema und fliegende Gäste müssen im Thumbnail sofort auffallen.
