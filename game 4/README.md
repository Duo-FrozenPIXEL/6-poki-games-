# Game 4: Glowkeeper

Survivor-like für Poki: Du bist ein Laternengeist und hältst die Schatten mit deinem Licht fern.
Der Plan mit Idee, Ziel und Checkliste steht in [PLAN.md](PLAN.md).

## Prototyp spielen

`index.html` im Browser öffnen. Keine Installation, keine externen Dateien.

- Bewegen: WASD, Pfeiltasten oder Daumen ziehen (Handy)
- Pause: Leertaste, P oder der Knopf oben rechts
- Angriff läuft automatisch, bei jedem Level-Up eine von drei Verbesserungen wählen
- Nach 5 Minuten erscheint der Boss "Die Große Motte"

Ohne Poki SDK (lokal oder mit Adblocker) läuft das Spiel normal weiter. Rewarded Ads werden dann durch einen
kurzen schwarzen Test-Bildschirm ersetzt, damit man den Ablauf ausprobieren kann.

Mit `#debug` am Ende der URL ist der Spielzustand für Tests unter `window.__gk` erreichbar.
