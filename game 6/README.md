# Game 6: Pogo Post

Weihnachtliches Hüpf- und Lieferspiel für Poki: Du bist der Pogo-Postbote einer verschneiten Stadt und lieferst Pakete
direkt durch den Schornstein. Der Plan mit Idee, Ziel und Checkliste steht in [PLAN.md](PLAN.md).

## Prototyp spielen

`index.html` im Browser öffnen. Keine Installation, keine externen Dateien.

- **Hüpfen** passiert von allein
- **Handy:** Daumen ziehen = links und rechts, blauer Knopf halten = großer Sprung, oranger Knopf = Aufgabe
- **PC:** A / D oder Pfeiltasten, Leertaste oder W halten = großer Sprung, E oder Enter = Aufgabe
- Pakete holst du, indem du auf dem gelben Dach der Post landest. Geliefert wird per Landung auf dem Dach mit der Sprechblase.
- Spezial-Aufträge: ❄ Schnee wegspringen, 🎁 Goldpaket nur mit großem Sprung, 🔔 an der Haustür klingeln, 🧊 eingefrorenen Schornstein auftauen, ⭐ Stammkunden, 👑 Bürgermeister bei 3:20 (5 Pakete, mythische Kiste)
- An der Post kann man Pakete einpacken (3× tippen = +1 Paket). Pfeile am Bildschirmrand zeigen Aufträge außerhalb des Bildes.
- Superkräfte (Tasten 1, 2, 3), bezahlt mit Briefmarken: Turbo-Feder ab Level 5, Zeit-Schneekugel ab Level 10, Weihnachtsmann ab Level 15
- Eine Tour dauert 4:00, danach geht es in die Nachtschicht (Endlos-Modus). Am Ende: 10 Briefmarken = 1 Münze (plus Rang-Bonus).
- Hauptmenü: Garderobe mit 31 Outfits, Kisten mit Glücksrad (keine doppelten Outfits), 10 dauerhafte Upgrades, Sammler-Pass mit 100 Stufen, Ränge mit Boni, tägliche Belohnung, Profil mit Name und Namenseffekten
- **Paket-Pokal:** echtes 1 gegen 1 mit Turnierbaum. Wer zuerst 30 Lieferungen schafft, gewinnt. Sabotagen mit Briefmarken (Tasten 4 bis 7). Sieger: 1.000 Münzen, 10 Pass-Stufen, Rang +1.
- **Party:** Code erstellen oder eingeben, 2 bis 4 Spieler in derselben Stadt
- Pause: P, Escape oder der Knopf oben rechts (im Multiplayer läuft das Spiel weiter)

Ohne Poki SDK (lokal oder mit Adblocker) läuft das Spiel normal weiter. Rewarded Ads werden dann durch einen
kurzen Test-Bildschirm ersetzt.

Multiplayer läuft über die Poki-Bibliothek netlib (WebRTC, direkt zwischen den Spielern). Ohne Verbindung finden sich zwei Tabs
im selben Browser trotzdem, so kann man Pokal und Party lokal ausprobieren. Nach dem Upload bei Poki muss die Spiel-ID in
`NET_GAME_ID` eingetragen werden.

Mit `#debug` am Ende der URL ist der Spielzustand für Tests unter `window.__pp` erreichbar.

## Neu in Update 2
- 🔥 **Kombis** ×2 bis ×6 für Lieferungen ohne Bodenkontakt
- 🤸 **Saltos** mit E / F oder dem lila Knopf (Bonus-Briefmarken, aber nicht mitten im Salto landen!)
- 🏘 **Jede Tour eine neue Stadt** aus Altstadt, Hafen und Bergdorf (Pokal und Party: alle sehen dieselbe Stadt)
- 📱 **Handy-Zoom** und großzügigerer großer Sprung (Puffer + Coyote-Zeit)
- ☀ **Jahreszeiten:** Winter (15.11. bis 6.1.) mit Weihnachtsmann, sonst Sommer mit goldenem Express-Boten; im Menü umschaltbar
- 📋 **Tagesaufträge:** 3 neue Aufgaben pro Tag für Münzen und Sammler-Pass-XP
