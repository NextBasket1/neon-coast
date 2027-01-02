# Neon Coast weiterentwickeln

Arbeite im bestehenden Repository `NextBasket1/neon-coast`. Der erste öffentliche Stand ist v47. Lies vor jeder Änderung den aktuellen Stand des Standardbranches und diese Datei. Antworte Enno auf Deutsch.

## Wo Änderungen hingehören

- `dist/` enthält die bearbeitbaren Quelldateien. Bewahre diesen Ordner beim Aufräumen und beim Bauen.
- `dist/game.js` verwaltet Spielschleife, Eingaben, Welt, Schwimmen und Verkehr. `dist/experience.js` steuert Kameras und Innenräume. `dist/life.js` enthält Wetter, Krankenwagen, Umgebungsgeräusche, das Gehen auf Landeplätzen und den Spielstand-Export. Der Spectator-Code darf dort nie exportiert werden.
- `dist/gpu3d.js` rendert die WebGL-Szene. `dist/view3d.js` enthält Figuren, Fahrzeuge und die Canvas-Ersatzdarstellung. Grafikoptionen stehen in `dist/graphics.js`.
- `dist/physics.js` und `dist/mobility.js` behandeln Kollisionen und Fahrzeuge. `dist/jobs.js` und `dist/police.js` steuern Aufträge und Polizei.
- `dist/features.js`, `dist/chat.js` und `worker.mjs` gehören zu Multiplayer, Lobby und Chat. Die SQL-Dateien unter `drizzle/` beschreiben die Datenbankstruktur. `dist/p2p.js` enthält dieselben Lobbyregeln für direkte Verbindungen. Ändere beide gemeinsam, `tests/p2p.test.mjs` vergleicht ihre Antworten.
- Bänke, Mülleimer, Briefkästen und Schilder verteilt `streetPlan` in `dist/view3d.js`. Darstellung und Spiel nutzen denselben Plan, `tests/life.test.cjs` prüft Abstand zu Häusern und Türen.
- Schritte, Stimmen und Verkehrsgeräusche stehen in `dist/life.js` (`step`, `talk`, `around`).
- Palmen stehen nur auf Gras und Sand: `softGround` und `placePalms` in `dist/features.js`.
- Arme und Beine zeichnet `tube` in `dist/view3d.js`. `f.rest` merkt sich die Lage auf dem Körper, damit Falten, Haare und Poren im Shader nicht verrutschen.
- `c.empty` heißt: Der Fahrer von Polizei- oder Krankenwagen ist draußen. `splitScene` in `dist/gpu3d.js` entscheidet, ob jemand am Steuer sitzt.
- Schrittlänge und Standzeit stehen in `gait` in `dist/view3d.js`. `stepPose` rechnet damit den zurückgelegten Weg in Schritte um, damit Füße nicht rutschen. Passanten drehen nur über `p.goalA`, nie sprunghaft über `p.a`.
- Die Menschen zeichnet `dist/people3d.js` mit Modellen aus `dist/people/` (Microsoft Rocketbox, MIT-Lizenz, `LICENSE.txt` muss dabei bleiben). `pose` setzt für jede Haltung die 26 Knochen in Zentimetern, `dye` die Farben, `kindOf` wählt das Modell. Die Figuren aus `dist/view3d.js` erscheinen nur, bis die Dateien geladen sind oder wenn sie fehlen. `photoLayers` in `dist/gpu3d.js` muss zur Zahl der Modelle in `NAMES` passen, `tests/people.test.cjs` prüft das.
- Welcher Laden in einem Gebäude ist, entscheidet nur `shopOf` in `dist/view3d.js` (Liste `shops`). Schilder in `dist/gpu3d.js`, Türname und Zimmer (`insideOf`) benutzen dieselbe Antwort. Ein neuer Laden braucht dort eine Zeile und eine Zimmernummer aus `furnishRoom`. Das Schilderbild hat 32 Zeilen, alle bis auf eine sind belegt.
- `dist/rig.js` rechnet Federung (`step`) und Unfallschäden (`hit`, `repair`) für Autos im Umkreis. `c.rig` ist die Lage der Karosserie, `c.dents` sind sechs Beulen von 0 bis 1. Beides verformt das Auto erst im Vertex-Shader (`crush` in `dist/gpu3d.js`), `row` liefert die Werte dafür. Räder sind im Modell mit `f.wheel` markiert.
- `dist/effects.js` enthält alle Partikel. Es benutzt `Math.random` statt `rand`, damit die Stadt gleich bleibt. `trails` und `crash` in `dist/game.js` lösen sie aus.
- `dist/shore.js` ist die einzige Quelle für die Küste beider Inseln (`sea`: Abstand zum Ufer, im Wasser positiv; `sand`, `ground`) und für den Plan des Domviertels (Häuser, Bäume, Laternen, Fußwege). Physik, Shader, Karten und Klänge fragen dort nach.
- Die zweite Insel ist Bad Lippspringe. `scripts/build-lippspringe.mjs` verkleinert die Rohdaten (OpenStreetMap, LoD2 von Geobasis NRW) zu `dist/lippspringe-data.js`. Die Rohdaten bleiben außerhalb des Repositorys. Keine Hausnummern und keine Personennamen übernehmen, Quellenangabe in Karte und README behalten.
- `scripts/aerial-to-raw.py` (mit Blender) und `scripts/color-lippspringe.mjs` gewinnen aus den Luftbildern Dachfarben, Bäume und den Boden `dist/town/ground.jpg`. Nach jeder Änderung an `dist/lippspringe-data.js` neu ausführen, weil die Farben nach der Reihenfolge der Häuser abgelegt sind. Keine Adressen hineinschreiben. Google-Karten dürfen nicht als Vorlage dienen.
- Straßenschilder: `posts` und `streetNames` in `dist/lippe.js`, gezeichnet von `post` in `dist/lippe3d.js`. Die Namen stehen in der rechten Hälfte des Schilderbilds (höchstens 85).
- Jede Figur braucht eine Zahl `look`, sonst sehen alle gleich aus. `CityPeople.lookFor(zahl, vergeben)` liefert eine, deren Figur noch nicht in der Nähe ist. Gäste in Räumen: `seatGuests`, `hitGuest` und `scareGuests` in `dist/experience.js`; sie stehen nicht in `people`.
- `dist/lippe.js` ist die einzige Quelle für Straßen, Häuser, Wände (`solid`, `ray`), Dächer, Türen und Gewässer des Orts. `dist/lippe3d.js` zeichnet ihn in kleinen Schritten rund um die Kamera. `dist/town.js` steuert Verkehr und Passanten; sie leben nur, wenn jemand in der Nähe ist. `tests/town.test.cjs` prüft das.
- `dist/cologne.js` zeichnet Dom, Bahnhof, Musical Dome, Fernsehturm, Brücke, Groß St. Martin, Altstadthäuser und Laubbäume; `tiers` liefert ihre Höhen für Hubschrauber.
- `dist/steps.js` berechnet die Laufgeräusche (`render`, acht Varianten je Boden und Schuhart; `blend` mischt `grounds` und `shoes`) und erkennt am Laufzyklus, wann ein Fuß aufsetzt (`landing`). `ground` und `step` in `dist/life.js` wählen Boden und Lautstärke.
- Maßstab: 12,3 Einheiten sind ein Meter. Zimmergrößen und Möbel stehen in `furnishRoom` in `dist/experience.js`, gezeichnet werden sie von `furniturePart` und `roomDecor` in `dist/gpu3d.js`.
- `dist/index.html`, `dist/style.css` und `dist/coast.js` enthalten Oberfläche, Startansicht und Tageszeit.
- `scripts/build-worker.mjs` legt die Reihenfolge der Skripte und die eingebetteten Dateien fest. Es erzeugt `dist/bundle.js` und `dist/server/index.js`. Ändere die Quellen und generiere beide Dateien neu. Beide Ausgaben werden von Git ignoriert.

- `dist/gamepad.js` liest Controller und schreibt in dieselben Eingaben wie die Touch-Tasten. `dist/spectator.js` enthält die freie Kamera. Im Repository steht nur der Hash des Codes, niemals der Code selbst. `dist/mouse.js` steuert Vollbild und feste Maus.
- Die Brücke steht als `BRIDGE` in `dist/game.js` und als `MAP` in `dist/gpu3d.js`. Ändere beide gemeinsam, `tests/world.test.cjs` vergleicht die Werte. Neue Gebäude müssen vor `function onRoad` entstehen, damit der Worker sie als Deckung kennt.
- `EDGE` in `dist/game.js` ist die Stadtgrenze. Die sichtbare Mauer zeichnet `cityEdge` in `dist/gpu3d.js`. Flughöhe und Dachhöhen stehen in `dist/mobility.js`.
- `scripts/build-pages.mjs` baut eine statische Fassung ohne Server. Sie setzt `data-online="direct"`, dann übernimmt `dist/p2p.js` die Lobby. Die Ausgabe `dist/pages/` wird von Git ignoriert.

## Ablauf

1. Starte für jede Aufgabe einen eigenen Branch vom aktuellen Standardbranch. Bewahre bestehende Funktionen und fremde Änderungen.
2. Führe unter Node.js 24 im Projektordner `node scripts/build-worker.mjs` und danach `npm test` aus. Bei Änderungen an Spielmechanik oder Multiplayer ergänze passende Tests unter `tests/`.
3. Prüfe sichtbare Änderungen mit `npm run dev` unter http://127.0.0.1:8025/ auf dem Desktop und im Handy-Querformat. Teste bei Steuerungsänderungen auch gleichzeitige Eingaben. Die Vorschau verwendet eine flüchtige lokale SQLite-Datenbank.
4. Bei einem neuen Release aktualisiere die sichtbaren Versionsangaben und Asset-Parameter in `dist/index.html`, den Header in `worker.mjs` und die zugehörigen Tests gemeinsam.
5. Lade den Branch hoch und eröffne einen Pull Request. Berichte, was geändert und getestet wurde, nenne offene Punkte und verlinke den Pull Request. Melde fehlende Schreibrechte ausdrücklich.

## Veröffentlichung

Das Live-Spiel läuft unter https://enno-neon-coast.daintyladle8.chatgpt.site/. Die Übernahme in das bestehende Sites-Projekt erfolgt getrennt. Behalte Hosting und produktive Datenbank unverändert, sofern der Eigentümer keine Änderung beauftragt. Verwende für Tests ausschließlich lokale Daten. Stelle keine Zugangsdaten, echten Chatverläufe oder Spielerinformationen ins Repository.
