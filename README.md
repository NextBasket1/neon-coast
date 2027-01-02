# Neon Coast

**GTA auf Wish bestellt** ist ein 3D-Browserspiel von Enno und Maxim für Handy und PC. Erkunde die Küstenstadt zu Fuß, im Auto oder mit dem Helikopter, schwimme im Meer und besuche Freunde in einer gemeinsamen Lobby.

[Neon Coast spielen](https://enno-neon-coast.daintyladle8.chatgpt.site/) · [Hinweise für die Entwicklung](CLAUDE.md)

## Lokal starten

Du brauchst Node.js 24. Das Projekt verwendet nur mitgelieferte Node-Module. Führe diese Befehle im Projektordner aus.

```sh
npm run build
npm test
npm run dev
```

Öffne anschließend [die lokale Vorschau](http://127.0.0.1:8025/). Sie verwendet eine leere SQLite-Datenbank im Arbeitsspeicher. Beim Neustart verschwinden lokale Lobbys und Nachrichten. Der persönliche Spielfortschritt bleibt im jeweiligen Browser gespeichert.

Nach Änderungen zuerst den Build wiederholen und dann die Vorschau neu starten. Die HTML-Datei allein enthält keinen Multiplayer-Server.

`node scripts/build-pages.mjs` erzeugt unter `dist/pages/` eine Fassung für einfache Webseiten ohne Server. Sie läuft ohne Anmeldung. Der Multiplayer verbindet dort die Browser direkt: Die Lobby läuft bei der Person, die sie erstellt hat, und endet mit deren Seite. Der freie Dienst PeerJS Cloud stellt nur den ersten Kontakt her, ein STUN-Server von Cloudflare ermittelt die Adressen. Mitspieler können gegenseitig ihre IP-Adresse sehen. Manche Netze lassen keine direkte Verbindung zu.

## Spielen

| Aktion | Tastatur | Handy | Controller |
| --- | --- | --- | --- |
| Bewegen und Lenken | WASD | Linker Stick | Linker Stick |
| Gas und Bremse | W und S | Gas und Bremse | RT und LT |
| Umsehen und Zielen | Maus ziehen | Über das Bild wischen | Rechter Stick |
| Ein- und aussteigen | E | Fahrzeugtaste | Y |
| Springen oder Nitro | Leertaste | Springen oder Nitro | A |
| Tür benutzen | R | Menü → Gebäude | X |
| Schwimmen | WASD im Wasser | Stick im Wasser | Linker Stick |
| Ansicht wechseln | V | Menü → Ansicht | Ansicht-Taste |
| Feuern | F | Feuer | RT zu Fuß |
| Karte, Jobs, Fahrzeuge, Heilen | Menü | Menü | Steuerkreuz |

Am Computer startet B das Vollbild mit fester Maus. Tab gibt die Maus frei, Esc beendet das Vollbild.

Ein Controller wird beim Verbinden automatisch erkannt. Manche Browser melden ihn erst nach dem ersten Tastendruck.

## Projekt

Dieses Repository beginnt mit dem Spielstand v47. Die erste Fassung enthält die überarbeiteten Gebäude, Schwimmen, Tag und Nacht, Jobs, Immobilien, Skin-Editor, Multiplayer sowie Text- und Sprachchat.

v48 vergrößert die Karte um Bay City, den Hafen, eine Brücke und Neon Island. Dazu kommen neue Figuren- und Automodelle, flüssigere Mitspieler, Controller-Unterstützung und eine sparsamere Darstellung.

v49 macht die Stadt natürlicher: neue Figuren, Waffen, Palmen und Laternen, Zimmer hinter den Fenstern, weiche Sonnenschatten, eine neue Bank und eine Ufermauer an der Stadtgrenze.

v50 macht Menschen und Autos lebendiger und füllt die Stadt: Blinzeln, Mimik und natürlicher Gang, sichtbare Fahrer, neuer Hubschrauber, Landeplätze auf Dächern, Regen mit nassen Straßen, Krankenwagen, acht Arten von Innenräumen, vier neue Aufträge, mehr Geräusche und ein Spielstand zum Mitnehmen.

v51 bringt echte Größenverhältnisse: Menschen, Hubschrauber, Motorräder, Fahrräder, Palmen, Laternen und alle Zimmer haben denselben Maßstab. Die Innenräume sind neu eingerichtet, Menschen sitzen, telefonieren und kaufen ein, Fahrer sind auch am Handy zu sehen, und die öffentliche Seite hat Multiplayer.

v52 macht die Stadt weniger eckig: rissige und geflickte Straßen, runde Bordsteine, Gras mit Halmen, abgerundete Häuser, Schilder, Markisen und Geländer. Menschen haben neue Gesichter und weitere Kleidung, Krankenwagen, Fahrrad, Skateboard und Ampeln sind neu. Schritte, Leute und Autos sind zu hören, die Kamera steht gerade hinter dem Auto, und das Zeitschloss der Bank öffnet sich immer.

v53 pflanzt alle Palmen auf Gras und Sand statt auf den Gehweg, mit einer Palmenreihe am Strand. Menschen haben durchgehend geformte Arme und Beine, neue Schuhe, Frisuren aus einzelnen Strähnen, Hautporen, echte Lider und Kleidung mit Falten.

v54 zeigt Autos leer, sobald jemand ausgestiegen ist. Polizisten gehen zu ihrem Wagen zurück, und der Fahrer eines übernommenen Autos steht daneben. Passanten laufen in Kurven statt mit Ecken, bremsen und starten weich und haben jeweils einen eigenen Gang.

v55 zeigt echte Menschen: 14 Passanten, Polizei, Ärztin und Sanitäter als fotografierte 3D-Modelle aus Microsoft Rocketbox, mit vielen Kleidungs-, Haut- und Haarfarben. Sie gehen, rennen, sitzen, telefonieren, kämpfen, schwimmen und fahren Rad. Auch die eigene Figur sieht so aus und behält die Farben aus dem Skin-Editor.

v56 gibt jedem Gebäude genau einen Laden: Auf allen Seiten hängt dasselbe Schild, und drinnen passt die Einrichtung dazu. Neu sind Restaurant, Hotellobby, Club, Buch- und Plattenladen, Optiker und Eisdiele.

v57 gibt Autos eine echte Federung an jedem Rad, sichtbare Unfallschäden und Partikel: Die Karosserie neigt sich in Kurven und beim Bremsen, Blech verbeult an der getroffenen Stelle, Scheiben reißen, Lampen gehen aus. Dazu kommen Rauch, Funken, Splitter, Staub, Spritzwasser und Flammen. Die Werkstatt Torque repariert das Auto.

v58 hat neue Laufgeräusche: Straße, Gehweg, Gras, Sand, Holz, Teppich und Wasser klingen verschieden, der Takt beim Rennen ist gleichmäßig, und auch in Gebäuden hört man die eigenen Schritte.

v59 macht die Laufgeräusche leise und kurz. Jeder Untergrund klingt mit jeder Schuhart anders: Turnschuhe, Lederschuhe, Stiefel, Absätze, Ballerinas, Sandalen und barfuß. Die eigene Schuhart wählt man in der Pause beim Aussehen, Passanten klingen nach den Schuhen, die sie tragen.

v60 gestaltet die Hauptinsel nach Kölner Vorbild: Dom, Hauptbahnhof mit Gleisen und Zügen, Musical Dome, Fernsehturm, Groß St. Martin, Altstadthäuser mit Schieferdächern und eine grüne Bogenbrücke über den Fluss. Beide Inseln haben geschwungene Küsten mit Buchten, Stränden, Grüngürtel und Kaimauer.

v61 ersetzt die zweite Insel durch das Zentrum von Bad Lippspringe im echten Maßstab: 700 m rund um die Ortsmitte, mit echtem Straßenverlauf, Häusern nach Lage, Höhe und Dachform, Burgruine, Kirchen, Rathaus, Kongresshaus, Kurpark und Gewässern. Verkehr, Passanten, Polizei, Navi und Karte kennen den Ort. Farben, Fenster, Läden, Innenräume und die Küste sind erfunden.

v62 gibt Bad Lippspringe echte Farben: Dächer, Gärten, Einfahrten und fast 5000 Bäume stammen aus freien Luftbildern, bekannte Wandfarben aus OpenStreetMap. An den Kreuzungen stehen Straßenschilder, die Karte zeigt Straßennamen und hat eine Nahansicht. Autos im Ort fahren runder und stehen nur noch halb so oft, Passanten drehen sich weicher.

v63 gibt den Leuten in Bad Lippspringe verschiedene Gesichter und Kleidung und jedem Gebäude andere Gäste. In Gebäuden lassen sich jetzt auch Gäste und Personal treffen: Getroffene bleiben liegen, die anderen laufen weg, und die Fahndung steigt.

Der veröffentlichte Spielserver läuft separat. Ein Commit auf GitHub ändert das Live-Spiel nicht automatisch. Die Konfiguration des produktiven Hostings, Zugangsdaten und Datenbankinhalte sind hier nicht enthalten.

## Fremde Inhalte

Die Menschen in `dist/people/` stammen aus [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) und stehen unter der MIT-Lizenz, siehe `dist/people/LICENSE.txt`. Sie wurden für das Spiel verkleinert, das Abzeichen der Polizei ist ersetzt.

Bad Lippspringe in `dist/lippspringe-data.js` ist aus zwei offenen Quellen verkleinert:

- Straßen, Wege, Flächen und Namen: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Open Database License (ODbL) 1.0. Diese abgeleiteten Daten stehen ebenfalls unter der ODbL.
- Dachfarben, Bäume und Boden (`dist/lippspringe-colors.js`, `dist/town/ground.jpg`): Digitale Orthophotos von Geobasis NRW, dl-de/zero-2-0. Wandfarben: OpenStreetMap, ODbL.
- Häuser mit Höhe und Dachform: 3D-Gebäudemodell LoD2 von Geobasis NRW, Datenlizenz Deutschland Zero 2.0 (dl-de/zero-2-0).

Hausnummern und Namen von Bewohnern sind nicht enthalten.
