# CrazyGames und GameDistribution: Anleitung für Leon

Für jedes Spiel gibt es zwei fertige Pakete: eins für CrazyGames, eins für GameDistribution.
Beide sind auf **Englisch** (CrazyGames verlangt Englisch). Bei Poki bleibt alles auf Deutsch.

| Spiel | CrazyGames | GameDistribution |
|---|---|---|
| Glowkeeper | `crazygames/glowkeeper.zip` | `gamedistribution/glowkeeper.zip` |
| Sky Café | `crazygames/sky-cafe.zip` | `gamedistribution/sky-cafe.zip` |
| Pogo Post | `crazygames/pogo-post.zip` | `gamedistribution/pogo-post.zip` |

Bilder liegen in `crazygames/covers/` und `gamedistribution/covers/`. Titel, Beschreibung, Steuerung und Tags
zum Kopieren stehen in `METADATA.md`.

## Was in diesen Versionen anders ist als bei Poki
- Werbung läuft über das SDK der jeweiligen Seite (CrazyGames SDK v3 oder GameDistribution SDK). Werbung kommt wie bei Poki nur zwischen den Läufen und bei freiwilligen Belohnungs-Videos. Der Ton ist während der Werbung aus.
- CrazyGames: Der Spielstand wird über CrazyGames gespeichert. Eingeloggte Spieler haben ihn dann auf allen Geräten.
- Der Online-Modus nutzt die Server von Poki und ist deshalb hier ausgeschaltet. Im Backwettbewerb und im Paket-Pokal spielt man gegen einen Bot, der als "Bot" angezeigt wird und sofort kommt. Der Party-Knopf ist ausgeblendet.

## CrazyGames (developer.crazygames.com)
1. Auf **developer.crazygames.com** mit Google oder E-Mail ein Entwickler-Konto anlegen. Name, Land und Auszahlungsdaten trägst du selbst ein.
2. **Submit game** wählen. Engine: "HTML5". Die ZIP aus `crazygames/` hochladen.
3. Titel, Beschreibung, Steuerung, Kategorie und Tags aus `METADATA.md` kopieren. Ausrichtung und Geräte wie dort angegeben.
4. Die drei Cover hochladen: `_landscape_1920x1080`, `_portrait_800x1200`, `_square_800x800`.
5. Im **QA Tool** (Vorschau im Dashboard) testen: Laden, ein Lauf, Werbung zwischen zwei Läufen, ein Belohnungs-Video (zum Beispiel "Free (video)" bei den Kisten).
6. Einreichen. CrazyGames startet neue Spiele oft erst als "Basic Launch" (ohne Werbung, mit wenigen Spielern). Wenn das Spiel dort gut läuft, kommt "Full Launch" mit Werbung und Einnahmen.

## GameDistribution (developer.gamedistribution.com)
1. Auf **developer.gamedistribution.com** ein Entwickler-Konto anlegen und die Auszahlungsdaten eintragen.
2. **Add game** wählen, Titel eintragen. Danach zeigt dir GameDistribution die **Game ID** des Spiels (lange Buchstaben-Zahlen-Kette).
3. **Schick mir die drei Game IDs.** Ich trage sie ein und baue die ZIPs neu. Ohne die richtige ID gibt es keine Werbung und keine Einnahmen. (Wer es selbst machen will: in `deploy/platforms/ids.json` eintragen und `python3 deploy/platforms/build_platforms.py` laufen lassen.)
4. Die neue ZIP hochladen, Beschreibung, Steuerung und Tags aus `METADATA.md` kopieren und die 5 Bilder aus `gamedistribution/covers/` hochladen.
5. In den Einstellungen des Spiels **Rewarded Ads** einschalten, sonst gehen die Belohnungs-Videos nicht.
6. Das Spiel im Vorschau-Fenster des Dashboards öffnen und **eine Werbung ganz ansehen** (Adblocker aus). Erst dann schaltet GameDistribution das SDK für das Spiel frei.
7. **Request publication** klicken. Die Prüfung dauert laut GameDistribution bis zu 2 Tage. Ausgezahlt wird monatlich ab 50 €.

## Wenn ein Spiel geändert wird
Alle Pakete neu bauen: `python3 deploy/platforms/build_platforms.py` im Repo-Hauptordner. Neue deutsche Texte im Spiel
brauchen eine englische Übersetzung in `deploy/platforms/i18n/<spiel>.en.json`, sonst bleiben sie deutsch.
