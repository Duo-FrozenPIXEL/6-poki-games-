# Game 6: Pogo Post

## Idee

Du bist der Pogo-Postbote einer verschneiten, bunten Kleinstadt. Dein Pogostab hüpft von allein, du steuerst nur nach links
und rechts und hältst die Sprungtaste für einen großen Sprung. Pakete holst du auf dem gelben Dach der Post, und geliefert wird,
indem du auf dem Dach des Kunden landest: Das Paket fällt direkt in den Schornstein.

Genre: Arcade-Lieferspiel mit Hüpf-Physik in der Seitenansicht. Sofort verständlich (zwei Richtungen, ein Knopf), läuft mit
einer Hand auf dem Handy, und die Weihnachtsstimmung passt perfekt zur Saison auf Poki.

Grafik: gemütlich, aber bunter als Glowkeeper. Pastellhäuser mit Schneedächern, Lichterketten, geschmückte Tannen, fallender Schnee.

## Ziel

- **Umsatz:** 10.000 € pro Monat nach dem Global Release.
- **Poki-Kennzahlen:** mehr als 30 % der Tester spielen länger als 3 Minuten, durchschnittliche Spielzeit über 10 Minuten,
  mindestens 1,5 Werbeanzeigen pro täglichem Spieler.
- **Warum das klappen kann:** Jede Tour endet mit einer natürlichen Pause für `commercialBreak`. Rewarded Ads (gratis Kiste,
  Münzen verdoppeln, neu würfeln, Weitermachen) bringen Belohnungen, die man wirklich will. Pokal und Party holen Spieler zurück.

## Core Loop

1. Tour starten (4:00). Pakete auf dem Post-Dach holen.
2. Zu den Häusern mit Sprechblase hüpfen und auf dem Dach landen. Jede Lieferung bringt Briefmarken und XP.
3. Level-ups mitten in der Tour: 1 von 3 Verbesserungen wählen.
4. Briefmarken für Superkräfte ausgeben, am Ende in Münzen tauschen (10 : 1).
5. Münzen für Upgrades, Outfits und Kisten. Danach Nachtschicht (Endlos-Modus) oder nächste Tour.

## Leons Standard-Aufbau (wie bei Game 5)

- Hauptmenü mit Münzen, Rang, Profilkarte und Outfit-Vorschau
- Level-ups in der Tour, ausgemaxte werden nicht mehr angeboten, ist alles voll gibt es eine Kiste
- 3 Superkräfte, bezahlt mit Briefmarken aus der Tour:
  - 🌀 **Turbo-Feder** ab Level 5: höher und schneller hüpfen
  - ❄ **Zeit-Schneekugel** ab Level 10: alle Kunden warten geduldig
  - 🎅 **Weihnachtsmann** ab Level 15 (Leons Idee): Weihnachtsmann-Skin mit rot-grüner Super-Saiyajin-Aura,
    60 % schneller, unbegrenzt Geschenke, die automatisch in alle Schornsteine in der Nähe fliegen (auch durch Schnee und Eis)
- Kisten mit horizontalem Glücksrad im CS-Stil, keine doppelten Outfits
- Garderobe mit 31 Outfits in 6 Seltenheiten (Gewöhnlich grau, Selten blau, Besonders lila, Mythisch rot, Legendär gold, Exotisch 5.000 bis 30.000)
- Sammler-Pass mit 100 Stufen, +5 Stufen bei Level 50 in einer Tour
- Ränge mit echten Boni: Postlehrling, Briefträger, Paketbote, Expressbote, Oberpostmeister, Weihnachtspost-Legende
- Tägliche Belohnung, Endlos-Modus (Nachtschicht), Anleitung im ersten Spiel und im Menü

## Was es sonst noch gibt (aus Leons Wünschen für Game 5)

- **Mini-Aufgaben:** Schnee vom Schornstein springen, Goldpakete nur mit großem Sprung, an der Haustür klingeln,
  eingefrorene Schornsteine auftauen, an der Post Pakete einpacken
- **Profil:** Rang-Abzeichen, Outfit, Online-Name aus zwei Wortlisten (kein freier Text, Poki-Regel), kaufbare Namenseffekte
- **Paket-Pokal:** echtes 1 gegen 1 mit Turnierbaum (Achtelfinale bis Finale), wer zuerst 30 Lieferungen schafft, kommt weiter.
  Keine Upgrades, 3 Pakete tragen, Superkräfte erlaubt. Jede Runde ein anderer Hintergrund, Zähler für beide Spieler.
  Sabotagen mit Briefmarken: Elster (klaut 5 s lang Pakete), Schneemänner (blockieren Dächer), Licht aus (10 s keine Aufträge),
  Glatteis (15 s rutschig und 50 % langsamer). Finale mit Windböen und fallenden Eiszapfen.
  Sieger: 1.000 Münzen, 10 Pass-Stufen, Rang +1. Nach 20 s ohne Gegner springt ein Bot ein (als Bot markiert).
- **Party:** 2 bis 4 Freunde liefern in derselben Stadt (Raum-Code), geteilte Herzen und Briefmarken

## Monetarisierung (Poki SDK)

- `commercialBreak()` vor jeder Tour, vor jeder Pokal-Runde und beim Weiterspielen nach der Pause
- `rewardedBreak()` für: gratis Kiste (alle 5 Minuten), Münzen verdoppeln, Level-up neu würfeln, Weitermachen ohne Herzen
- `gameplayStart()` / `gameplayStop()` bei Tourbeginn, Pause, Level-up und Tourende

## Technik

- Eine Datei `index.html`, HTML5 Canvas und JavaScript, keine externen Dateien
- Multiplayer über Poki netlib (WebRTC, kostenloses Signaling von Poki), lokal über BroadcastChannel testbar
- Vor dem Upload: `NET_GAME_ID` durch die Poki-Spiel-ID ersetzen

## Checkliste

- [x] Hüpf-Physik, Stadt mit 12 Häusern, Post und Rathaus
- [x] Aufträge mit Geduld, Spezial-Aufträge und Mini-Aufgaben, Bürgermeister bei 3:20 (mythische Kiste)
- [x] 13 Level-up-Upgrades, 10 dauerhafte Upgrades, Brieftauben als Helfer
- [x] 3 Superkräfte inklusive Weihnachtsmann mit rot-grüner Aura
- [x] Münzen, Kisten mit Glücksrad, Garderobe, Pass, Ränge, Tagesbonus, Nachtschicht
- [x] Profil mit Namen und Namenseffekten
- [x] Paket-Pokal mit Turnierbaum, Sabotagen und Finale mit Hindernissen
- [x] Party-Modus
- [x] Anleitung im ersten Spiel und Hilfeseiten im Menü
- [ ] Verbindung über den echten Poki-Server testen (ging von hier aus nicht)
- [ ] Poki-Spiel-ID eintragen, Upload bei Poki for Developers

## Neue Features (Update 2)
- **Kombis:** Mehrere Lieferungen hintereinander, ohne die Straße zu berühren, geben ×2, ×3 … bis ×6 auf Briefmarken (und damit Münzen). Lila „KOMBI ×N“-Anzeige unter der HUD-Leiste, Ring und Konfetti am Boten. Landung auf der Straße setzt die Kombi zurück.
- **Saltos:** E / Enter / F oder der lila Salto-Knopf (Handy, erscheint in der Luft). Ein Salto dauert 0,42 s. Saubere Landung gibt Bonus-Briefmarken (mehr bei mehreren Saltos), Landung mitten im Salto: „Wackelig!“ (kurz betäubt, Kombi weg). Steht eine Aufgabe an (Klingeln, Auftauen, Einpacken), hat sie Vorrang.
- **Stadt mit Seed und 3 Stadtteilen:** `buildTown(seed)` baut 12 Häuser in 3 Vierer-Blöcken: Altstadt (Fachwerk, Türme, Blumenkästen), Hafen (bunte Speicher, Meer, Leuchtturm, Kisten), Bergdorf (Holzhütten, Berge, Tannen, Holzstapel). Reihenfolge, Größen, Farben und Abstände kommen aus dem Seed. Solo: neuer Seed pro Tour. Pokal: der Leader schickt den Seed mit `go`, Bot-Duelle nutzen `cupSeed(Runde)`. Party: der Host schickt den Seed mit `start`. Anleitung: fester Seed `TUT_SEED`.
- **Handy-Zoom und großzügiger Sprung:** Auf kleinen Bildschirmen `S ≈ W/330` (Hochformat), HUD und Knöpfe passen. Sprung-Puffer 150 ms vor der Landung und 90 ms Coyote-Zeit danach.
- **Jahreszeiten:** Winter vom 15.11. bis 6.1., sonst Sommer: Laub statt Schnee, Sonne, Gartenzwerge, braune Pakete. Der Weihnachtsmann wird zum goldenen **Express-Boten** (gleiche Mechanik, goldene Aura). Menü-Knopf: Auto / Winter / Sommer (gespeichert).
- **Tagesaufträge:** 3 Aufträge pro Tag, aus dem Datum gewürfelt (z. B. „Liefere 25 Pakete“, „Schaffe eine 4er-Kombi“, „Mache 10 Saltos“). Fortschritt im Menü, Belohnung Münzen + Sammler-Pass-XP, gespeichert in `save.dm`.
- **Poki SDK:** `gameLoadingFinished` genau einmal (auch wenn das SDK spät kommt), keine Werbung mehr beim Fortsetzen nach der Pause (nur zwischen Touren).
