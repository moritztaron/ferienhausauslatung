-- Familienmitglieder (Namensliste)
CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX members_name_unique ON members (name COLLATE NOCASE);

-- Aufenthalte im Haus. Belegt sind die Nächte start_date <= Nacht < end_date (end_date = Abreisetag).
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members (id),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('tentative', 'confirmed')),
  persons INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES members (id),
  updated_by INTEGER REFERENCES members (id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (end_date > start_date)
);
CREATE INDEX bookings_range ON bookings (start_date, end_date);

-- Gäste-Umfragen
CREATE TABLE polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  range_start TEXT NOT NULL,
  range_end TEXT NOT NULL,
  desired_nights INTEGER NOT NULL DEFAULT 3,
  password TEXT NOT NULL,
  password_version INTEGER NOT NULL DEFAULT 1,
  closed INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES members (id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (range_end >= range_start)
);

CREATE TABLE poll_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX poll_participants_name_unique ON poll_participants (poll_id, name COLLATE NOCASE);

-- level: 0 = auf keinen Fall, 1 = vielleicht, 2 = wahrscheinlich, 3 = auf jeden Fall
CREATE TABLE poll_answers (
  participant_id INTEGER NOT NULL REFERENCES poll_participants (id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  level INTEGER NOT NULL CHECK (level BETWEEN 0 AND 3),
  PRIMARY KEY (participant_id, date)
);

-- Zwischenspeicher für Schulferien NRW (Quelle: OpenHolidays API)
CREATE TABLE school_holidays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

-- Schutz gegen das Durchprobieren von Passwörtern
CREATE TABLE login_attempts (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
