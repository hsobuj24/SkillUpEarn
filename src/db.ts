import Database from 'better-sqlite3';

const db = new Database('database.sqlite');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fingerprint TEXT UNIQUE,
    points INTEGER DEFAULT 100,
    reputation REAL DEFAULT 1.0,
    rank INTEGER DEFAULT 0,
    is_shadow_banned INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    fb_url TEXT NOT NULL,
    title TEXT,
    image TEXT,
    status TEXT DEFAULT 'pending', -- pending, active, cooldown, completed
    current_batch_clicks INTEGER DEFAULT 0,
    total_clicks INTEGER DEFAULT 0,
    max_clicks INTEGER DEFAULT 1000,
    cooldown_until DATETIME,
    expires_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    link_id INTEGER,
    started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    status TEXT DEFAULT 'pending', -- pending, verified, rejected
    fingerprint TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(link_id) REFERENCES links(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  INSERT OR IGNORE INTO settings (key, value) VALUES ('batch_limit', '200');
  INSERT OR IGNORE INTO settings (key, value) VALUES ('cooldown_minutes', '20');
  INSERT OR IGNORE INTO settings (key, value) VALUES ('verify_seconds', '35');
`);

export default db;
