import { DatabaseSync } from 'node:sqlite';

// One service instance owns this ledger. Only keys, timestamps and delivery states persist.
export function openTelegramGuard(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, at INTEGER NOT NULL, status TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS attempts_time ON attempts(at);
    CREATE TABLE IF NOT EXISTS cooldown (id INTEGER PRIMARY KEY, until INTEGER NOT NULL);
  `);
  const find = db.prepare('SELECT status FROM attempts WHERE id = ?');
  const cleanup = db.prepare('DELETE FROM attempts WHERE at <= ?');
  const counts = db.prepare('SELECT max(at) AS latest, count(*) AS hour, count(CASE WHEN at > ? THEN 1 END) AS minute FROM attempts WHERE at > ?');
  const paused = db.prepare('SELECT 1 FROM cooldown WHERE until > ?');
  const insert = db.prepare("INSERT INTO attempts VALUES (?, ?, 'delivery_unknown')");
  const finish = db.prepare('UPDATE attempts SET status = ? WHERE id = ?');
  const pause = db.prepare('INSERT INTO cooldown VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET until = max(until, excluded.until)');
  return {
    reserve(key, now = Date.now()) {
      db.exec('BEGIN IMMEDIATE');
      try {
        cleanup.run(now - 86_400_000);
        const prior = find.get(key);
        if (prior) return prior.status;
        const count = counts.get(now - 60_000, now - 3_600_000);
        if ((count.latest !== null && count.latest > now - 1000) || count.minute >= 10 || count.hour >= 60 || paused.get(now)) return 'rate_limited';
        insert.run(key, now);
        return 'reserved';
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      } finally {
        if (db.isTransaction) db.exec('COMMIT');
      }
    },
    finish(key, status) { finish.run(status, key); },
    pause(seconds) { pause.run(Date.now() + seconds * 1000); },
    close() { db.close(); },
  };
}
