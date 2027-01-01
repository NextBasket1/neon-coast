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

## Spielen

| Aktion | Tastatur | Handy |
| --- | --- | --- |
| Bewegen und Lenken | WASD | Linker Stick |
| Ein- und aussteigen | E | Fahrzeugtaste |
| Springen oder Nitro | Leertaste | Springen oder Nitro |
| Schwimmen | WASD im Wasser | Stick im Wasser |
| Ansicht wechseln | V | Menü → Ansicht |
| Feuern | F | Feuer |

## Projekt

Dieses Repository beginnt mit dem Spielstand v47. Die erste Fassung enthält die überarbeiteten Gebäude, Schwimmen, Tag und Nacht, Jobs, Immobilien, Skin-Editor, Multiplayer sowie Text- und Sprachchat.

Der veröffentlichte Spielserver läuft separat. Ein Commit auf GitHub ändert das Live-Spiel nicht automatisch. Die Konfiguration des produktiven Hostings, Zugangsdaten und Datenbankinhalte sind hier nicht enthalten.
