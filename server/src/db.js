
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dbPath = process.env.DB_PATH || './data/krikbuzz.sqlite';
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'fan'
);
CREATE TABLE IF NOT EXISTS matches (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'live',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS balls (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id TEXT NOT NULL, seq INTEGER NOT NULL,
 innings INTEGER NOT NULL, over_number INTEGER NOT NULL, ball_in_over INTEGER NOT NULL,
 batter TEXT NOT NULL, bowler TEXT NOT NULL, runs INTEGER NOT NULL, extras INTEGER NOT NULL DEFAULT 0,
 wickets INTEGER NOT NULL DEFAULT 0, legal INTEGER NOT NULL DEFAULT 1, commentary TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(match_id, seq), FOREIGN KEY(match_id) REFERENCES matches(id)
);
CREATE TABLE IF NOT EXISTS predictions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id TEXT NOT NULL, user_id INTEGER NOT NULL,
 innings INTEGER NOT NULL, over_number INTEGER NOT NULL, bucket TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0,
 UNIQUE(match_id,user_id,innings,over_number)
);
CREATE TABLE IF NOT EXISTS innings_summaries (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id TEXT NOT NULL, innings INTEGER NOT NULL,
 summary_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(match_id, innings)
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
 subscription_json TEXT NOT NULL, UNIQUE(user_id, subscription_json)
);
CREATE TABLE IF NOT EXISTS chat (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id TEXT NOT NULL, user_id INTEGER NOT NULL,
 name TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);
db.prepare(`INSERT OR IGNORE INTO matches(id,title,status) VALUES('demo','India vs Australia · Live Demo','live')`).run();

export function seedAdmin(hash) {
 const existing = db.prepare('SELECT id FROM users WHERE email=?').get('admin@krikbuzz.local');
 if (!existing) db.prepare('INSERT INTO users(email,password_hash,name,role) VALUES(?,?,?,?)')
   .run('admin@krikbuzz.local', hash, 'Krikbuzz Admin', 'admin');
}
