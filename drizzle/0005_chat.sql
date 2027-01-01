ALTER TABLE lobby_players ADD COLUMN voice TEXT NOT NULL DEFAULT '';
CREATE TABLE lobby_events (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, sender TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, target TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX events_room ON lobby_events(room,id);
CREATE INDEX events_time ON lobby_events(created);
