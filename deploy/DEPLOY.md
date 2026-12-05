# Poki-Upload: Glowkeeper, Sky Café, Pogo Post

## Pakete
| Spiel | ZIP | Vorschaubild (quadratisch) |
|---|---|---|
| Glowkeeper (game 4) | `glowkeeper.zip` | `thumbnails/game4_628.png` |
| Sky Café (game 5) | `sky-cafe.zip` | `thumbnails/game5_628.png` |
| Pogo Post (game 6) | `pogo-post.zip` | `thumbnails/game6_628.png` |

Jede ZIP enthält nur `index.html` im Hauptordner. Das Spiel lädt nichts von außen außer dem Poki-SDK (`game-cdn.poki.com/scripts/v2/poki-sdk.js`).
ZIPs neu bauen, nachdem ein Spiel geändert wurde: in `game N/` die `index.html` einzeln zippen.

## Schritte in Poki for Developers (developers.poki.com)
1. Neues Spiel anlegen und die ZIP hochladen.
2. Im Inspector testen: Laden, ein Lauf, Werbung zwischen den Läufen, Belohnungs-Video.
3. Vorschaubild hochladen. Poki will ein randloses Quadrat ab 628×628 px ohne Text. Die Bilder hier haben keinen Text. Die 1280×720-Bilder sind nur für eigene Zwecke.
4. Animiertes Vorschaubild (kurzes Video) wird erst beim Soft Release gebraucht.
5. **Nur Sky Café und Pogo Post:** Nach dem Anlegen die Poki-Spiel-ID in `NET_GAME_ID` eintragen (in `index.html` nach `NET_GAME_ID` suchen). Dann neu zippen und hochladen. Erst danach funktioniert der echte Online-Modus (1v1 und Party). Ohne Gegner kommt nach 20 s ein Bot.

## SDK-Check (geprüft mit Mock-SDK und gesperrtem SDK)
- `gameLoadingFinished` wird genau einmal aufgerufen, auch wenn das SDK spät lädt.
- `gameplayStart` / `gameplayStop` nur um echtes Spielen. Menüs, Level-ups, Pause und Werbung stoppen das Gameplay.
- `commercialBreak` nur zwischen Läufen, nie mitten im Lauf. Pause und Weiter zeigen keine Werbung.
- `rewardedBreak` nur bei freiwilligen Belohnungen (Wiederbeleben, Neu würfeln, Bonus).
- Der Ton ist während jeder Werbung stumm.
- Ohne SDK (Adblocker) läuft das Spiel normal weiter.
- Speichern über `localStorage` in try/catch. Kein freier Text oder Chat; Online-Namen kommen aus Wortlisten.

## Offen
- Echter Spielertest über Poki (Playtest-Link im Dashboard).
- Echten Poki-Multiplayer mit eingetragener Spiel-ID einmal mit zwei Geräten testen.
