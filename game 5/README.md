# Game 5: Sky Café

Gemütliches Walk-and-Serve-Spiel für Poki: Du bist Wölkchen, die Wolken-Barista eines kleinen Cafés auf einer
schwebenden Insel. Tiergäste kommen mit dem Ballon an, und du bringst ihnen Kakao, Kuchen, Eis, Tee und Torte,
bevor ihre Geduld ausgeht. Der Plan mit Idee, Ziel und Checkliste steht in [PLAN.md](PLAN.md).

## Prototyp spielen

`index.html` im Browser öffnen. Keine Installation, keine externen Dateien.

- **Handy:** Daumen irgendwo hinlegen und ziehen = laufen
- **PC:** WASD oder Pfeiltasten
- Aufnehmen und Ausliefern passiert automatisch: Geh an eine Station, Wölkchen nimmt nur, was Gäste gerade bestellt haben. Geh zum Gast an der Theke, und die Bestellung wird übergeben.
- Jeder Gast hat einen Geduldsbalken. Läuft er leer, geht ein Herz verloren. Ohne Herzen ist Feierabend (einmal Weitermachen per Video).
- Gäste: normale Tiere, VIPs mit Krone (3× Trinkgeld), Kritiker (wenig Geduld, viel XP) und bei 3:20 die Gourmet-Kritikerin (3 Bestellungen, mythische Kiste)
- Level-ups mitten in der Schicht: 13 Upgrades, darunter neue Stationen (Eis, Tee, Torte), Helferbienen, größeres Tablett und mehr Plätze an der Theke. Ausgemaxte Upgrades werden nicht mehr angeboten; ist alles voll, gibt es eine Kiste.
- Superkräfte unten (Tasten 1, 2, 3), bezahlt mit Trinkgeld aus der Schicht: Espresso-Rausch ab Level 5, Geduldswolke ab Level 10, Goldene Stunde ab Level 15
- Eine Schicht dauert 4:00. Danach kann man in den Endlos-Modus "Überstunden" gehen.
- Am Ende zählt der Abrechnungsbildschirm hoch: 10 Trinkgeld = 1 Münze (plus Rang-Bonus)
- Hauptmenü: Garderobe (31 Outfits in 6 Seltenheiten, inklusive exotischer Sammlerstücke für 5.000 bis 30.000 Münzen), Kisten mit horizontalem Glücksrad (ohne doppelte Outfits), 10 dauerhafte Upgrades, Sammler-Pass mit 100 Stufen, Ränge mit echten Boni und eine tägliche Belohnung
- Level 50 in einer Schicht gibt +5 Stufen im Sammler-Pass
- Mini-Aufgaben an Stationen mit Leertaste oder dem orangen Knopf: Eis kugeln, Torte verzieren, Kakaomaschine reparieren, verbrannten Ofen putzen. Tee wird bitter, wenn er zu lange wartet.
- Profil oben im Menü: Online-Name aus zwei Listen wählen, Namenseffekte kaufen, Rang-Abzeichen und Outfit werden angezeigt
- **Backwettbewerb:** echtes 1 gegen 1 mit Turnierbaum (Achtelfinale bis Finale). Wer zuerst 50 Gäste bedient, gewinnt. Keine Upgrades, Sabotagen mit Trinkgeld (Tasten 4 bis 7). Sieger bekommt 1.000 Münzen, 10 Pass-Stufen und Rang +1.
- **Party:** Code erstellen oder eingeben, 2 bis 4 Spieler in einem gemeinsamen Café
- Pause: P, Escape oder der Knopf oben rechts (im Multiplayer läuft das Spiel weiter)

Ohne Poki SDK (lokal oder mit Adblocker) läuft das Spiel normal weiter. Rewarded Ads werden dann durch einen
kurzen Test-Bildschirm ersetzt, damit man den Ablauf ausprobieren kann.

Multiplayer läuft über die Poki-Bibliothek netlib (WebRTC, direkt zwischen den Spielern). Ohne Internet oder wenn die Verbindung
blockiert ist, finden sich zwei Tabs im selben Browser trotzdem: So kann man Duell und Party lokal ausprobieren.
Nach dem Upload bei Poki muss die Spiel-ID in `NET_GAME_ID` eingetragen werden.

Mit `#debug` am Ende der URL ist der Spielzustand für Tests unter `window.__sc` erreichbar.

## Neu: Café einrichten, Orte, Gäste-Album, Rezepte

- **Einrichten:** Möbel, Deko, Boden- und Wandfarben für Münzen. Jedes aufgestellte Stück gibt +2 bis 3 % Trinkgeld (höchstens +20 %, nur in normalen Schichten).
- **Orte:** Strand-Café und Winter-Hütte mit eigenem Hintergrund und eigenen Speisen. Freischalten und wählen im Hauptmenü.
- **Gäste-Album:** 8 Tiergäste und 3 seltene Gäste entdecken. Sterne bei 10, 50 und 200 bedienten Gästen bringen Münzen.
- **Rezept-Kombis:** Zwei passende Sachen in einer Bestellung geben ×1,5 Trinkgeld. Gefundene Rezepte stehen im Rezeptbuch.
