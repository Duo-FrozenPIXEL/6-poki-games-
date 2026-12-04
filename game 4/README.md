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
- Hauptmenü: Garderobe (19 Outfits in 5 Seltenheiten), Kisten und Upgrades, dazu Rekorde und Rang
- Kisten öffnen sich mit einem horizontalen Glücksrad: Münzen (grau bis grün) und mit kleiner Chance Outfits. Mythische Kisten haben die doppelte Outfit-Chance.
- Kisten gibt es gratis alle 5 Minuten (Video), von Elite-Schatten, vom Schattenritter (mythisch), für den Sieg über die Große Motte (mythisch) und zum Kaufen
- Neue Gegner: Spucker, Teiler, Sprinter, Schattenritter (Mini-Boss bei 2:30)
- Pause: P, Escape oder der Knopf oben rechts
- Nach 5 Minuten erscheint der Boss "Die Große Motte"

Ohne Poki SDK (lokal oder mit Adblocker) läuft das Spiel normal weiter. Rewarded Ads werden dann durch einen
kurzen schwarzen Test-Bildschirm ersetzt, damit man den Ablauf ausprobieren kann.

Mit `#debug` am Ende der URL ist der Spielzustand für Tests unter `window.__gk` erreichbar.
