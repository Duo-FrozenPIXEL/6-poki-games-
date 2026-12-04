# Marktrecherche Poki (Stand: Dezember 2026)

Grundlage für die Spiele in den Ordnern `game 4` bis `game 6`.

## 1. Wie Poki Geld auszahlt

- Nur Werbung, keine In-App-Käufe. Werbung läuft ausschließlich über das Poki SDK.
- **50 %** der Werbeeinnahmen von Spielern, die über Poki.com kommen.
- **100 %** der Einnahmen von Spielern, die direkt kommen (eigene Community, Social, Bookmarks).
- Exklusiv-Deals mit Vorauszahlung gibt es für Spiele, die Poki stark featuren will.
- Realistische Erwartung für ein erstes Web-Spiel laut Branchenquellen: **ca. 500 bis 3.000 $ pro Monat**.

### Was heißt das für unser Ziel von 10.000 € pro Spiel und Monat?

Das Ziel ist ambitioniert, aber für ein Top-Spiel auf Poki erreichbar. Einnahmen hängen direkt an **Spielzeit × Spieler**:
Poki bezahlt pro Werbeanzeige, und Werbung wird pro Spielminute ausgeliefert. Deshalb zahlt sich aus:

1. Hohe Wiederspielrate (Spieler kommen mehrmals am Tag zurück, 37 % der Web-Gamer tun das).
2. Lange Sessions (typisch sind 11 bis 20 Minuten).
3. Viele natürliche Pausen für `commercialBreak` und freiwillige Rewarded Ads mit echtem Nutzen.
4. Updates nach dem Launch (neue Level, Events), damit Poki das Spiel weiter empfiehlt.

Um 10.000 € zu erreichen, braucht ein Spiel grob geschätzt mehrere Millionen Plays pro Monat. Das schaffen nur Spiele, die den Poki-Test bestehen und in die Empfehlungen kommen. Deshalb planen wir alle drei Spiele auf die Poki-Kennzahlen hin (siehe Abschnitt 4) und nicht auf Umfang.

## 2. Was auf Poki gut läuft

Aus den Poki-Kategorien, Top-Listen und dem Poki-Blog:

| Genre | Warum es funktioniert | Beispiele für das Genre |
|---|---|---|
| Idle / Management-Tycoon | Sehr lange Sessions, Spieler kommen wieder, Upgrades passen perfekt zu Rewarded Ads | Shop- und Farm-Manager, Merge-Tycoons |
| Survivor-like Arena (Auto-Attack) | Poki empfiehlt diesen Einstieg selbst ("10 Sekunden starke Fähigkeiten"), Runs von 3 bis 8 Minuten, Revive als Rewarded Ad | Horde-Survival-Spiele |
| One-Tap-Skill und Physik-Level | Sofort verständlich, Neustart in 1 Sekunde, viele Level = viele Pausen | Schwing-, Spring- und Ragdoll-Spiele |
| .io-Multiplayer | Sehr hohe Spielzeit, braucht aber Server und Privacy Statement | Arena-Battles |
| Dress-Up / Gestalten | Großes jüngeres Publikum, 2025 unter den meistgespielten Spielen | Styling-Spiele |

Wir wählen die drei Genres, die (a) am besten monetarisieren, (b) ohne eigene Server auskommen und (c) als kleines HTML5-Spiel gut machbar sind:
**Survivor-like, Idle-Tycoon und One-Tap-Skill-Level.**

## 3. Technische Anforderungen von Poki

- Muss auf **Handy und Tablet** spielbar sein, Poki empfiehlt **Portrait zuerst**. QA testet das.
- Canvas skaliert sauber, Referenzgrößen 16:9 (640×360, 836×470, 1031×580).
- **Kleiner Erstdownload**: Ziel unter 8 MB, besser unter 3 MB. Jedes zusätzliche MB kostet ein paar Prozent Spieler.
- **Keine externen Requests** (keine Google Fonts, keine CDNs). Alles mitliefern.
- `localStorage` immer in `try/catch` (Inkognito-Modus).
- Muss mit Adblocker spielbar bleiben, keine Adblock-Hinweise.
- Keine eigenen Splash-Screens, keine Links nach außen, keine fremde Werbung.
- Die ersten Sekunden müssen packen: kein Text-Tutorial, Mechanik durch Spielen zeigen.
- Steuerung für Maus/Tastatur **und** Touch.

## 4. Der Poki-Weg zum Release

1. **Player Fit Test**: Poki zeigt das Spiel echten Testern. Richtwert: mindestens ca. 25 % spielen 3 Minuten oder länger.
2. **Web Fit Test**: 3 bis 5 Tage.
3. **Soft Release**: 2 bis 3 Wochen, Ziel mindestens 1 Werbeanzeige pro täglichem Spieler.
4. **Global Release**: ca. zwei Wochen Promotion.

Häufigste Ablehnungsgründe: schwache Bindung in den ersten 3 Minuten, zu großer Build, schlechte Mobile-Unterstützung, wenig Politur.

## 5. Poki SDK (HTML5)

```html
<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>
```

| Aufruf | Wann |
|---|---|
| `PokiSDK.init()` | Einmal beim Start. Spiel immer laden, auch wenn init fehlschlägt. |
| `PokiSDK.gameLoadingFinished()` | Einmal, wenn alles geladen ist. |
| `PokiSDK.gameplayStart()` | Bei der ersten Eingabe des Spielers bzw. Level-Start und Pause-Ende. |
| `PokiSDK.gameplayStop()` | Pause, Menü, Level-Ende, Game Over. |
| `PokiSDK.commercialBreak(onStart)` | Vor jedem `gameplayStart()`, wenn der Spieler weiterspielen will. Poki entscheidet, ob wirklich ein Spot läuft. Audio im Callback stummschalten. |
| `PokiSDK.rewardedBreak({size, onStart})` | Nur nach klarer Ankündigung ("Video ansehen für …"). Belohnung nur bei `success === true`. |

Alle drei Spiele nutzen denselben kleinen SDK-Wrapper, der ohne SDK (lokal, Adblocker) sauber weiterläuft.

## Quellen

- [Poki SDK: Anforderungen](https://sdk.poki.com/requirements)
- [Poki SDK: HTML5-Integration](https://sdk.poki.com/html5/)
- [Poki Blog: Building web browser games in 2026](https://poki.com/blog/building-web-browser-games-2026)
- [Poki Blog: State of Web Gaming Report 2026](https://poki.com/blog/state-of-web-gaming-report-2026)
- [Poki Blog: 2025 at Poki, a year in review](https://poki.com/blog/2025-at-poki-a-year-in-review)
- [Cinevva: How to get your game on Poki (2026)](https://app.cinevva.com/guides/publish-game-poki)
- [Poki Idle-Kategorie](https://poki.com/en/idle)
