// Keeps documents and photos in one SQLite file. Launching online swaps this file for the host's own storage.
import { DatabaseSync } from 'node:sqlite';

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS docs (key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS photos (name TEXT PRIMARY KEY, data BLOB NOT NULL)');
  const get = db.prepare('SELECT value, version FROM docs WHERE key = ?');
  const add = db.prepare('INSERT INTO docs (key, value, version) VALUES (?, ?, 1) ON CONFLICT DO NOTHING');
  const change = db.prepare('UPDATE docs SET value = ?, version = version + 1 WHERE key = ? AND version = ?');
  const photo = db.prepare('SELECT data FROM photos WHERE name = ?'), addPhoto = db.prepare('INSERT INTO photos (name, data) VALUES (?, ?)');
  const list = db.prepare('SELECT key, value, version FROM docs WHERE substr(key, 1, ?) = ? ORDER BY key'), drop = db.prepare('DELETE FROM docs WHERE key = ? AND version = ?');
  return {
    async list(prefix) { return list.all(prefix.length, prefix).map((row) => ({ key: row.key, value: JSON.parse(row.value), version: row.version })); },
    async remove(key, version) { return drop.run(key, version).changes > 0; }, // false when someone changed it first
    async get(key) { const row = get.get(key); return row ? { value: JSON.parse(row.value), version: row.version } : null; },
    // Saves only if nobody saved since `version` (0 = nothing there yet). Gives the new version, or null.
    async set(key, value, version) {
      const text = JSON.stringify(value), { changes } = version === 0 ? add.run(key, text) : change.run(text, key, version);
      return changes ? version + 1 : null;
    },
    async getPhoto(name) { return photo.get(name)?.data ?? null; },
    async putPhoto(name, data) { addPhoto.run(name, data); },
  };
}
