# Game 4: Glowkeeper

Survivor-like für Poki: Du bist ein Laternengeist und hältst die Schatten mit deinem Licht fern.
Der Plan mit Idee, Ziel und Checkliste steht in [PLAN.md](PLAN.md).

## Prototyp spielen

`index.html` im Browser öffnen. Keine Installation, keine externen Dateien.

- **Handy:** linke Bildschirmhälfte = laufen, rechte Hälfte ziehen und loslassen = zielen und schießen, rechts nur tippen = Auto-Aim
- **PC:** WASD oder Pfeiltasten laufen, Mausklick schießt Richtung Mauszeiger, Leertaste = Auto-Aim
- Über dem Kopf sind 3 Schuss-Balken, die sich nacheinander wieder aufladen
- Superkräfte unten (Tasten 1, 2, 3): Sonnenstoß ab Level 10, Lichtschild ab Level 15, Sternenregen ab Level 25. Sie kosten Wachs aus dem aktuellen Lauf.
- Wachs sammelst du von besiegten Schatten (Zähler oben links). Am Ende wird es umgerechnet: 10 Wachs = 1 Münze.
- Münzen gibst du im Laternen-Shop für dauerhafte Upgrades aus. Alle 5 Minuten gibt es eine Gratis-Kiste.
- Elite-Schatten (alle 45 Sekunden) lassen eine Kiste mit einem Gratis-Upgrade fallen
- Pause: P, Escape oder der Knopf oben rechts
- Nach 5 Minuten erscheint der Boss "Die Große Motte"

Ohne Poki SDK (lokal oder mit Adblocker) läuft das Spiel normal weiter. Rewarded Ads werden dann durch einen
kurzen schwarzen Test-Bildschirm ersetzt, damit man den Ablauf ausprobieren kann.

Mit `#debug` am Ende der URL ist der Spielzustand für Tests unter `window.__gk` erreichbar.
