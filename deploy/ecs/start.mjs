import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const db = new DatabaseSync(process.env.SURVEY_DB_PATH);
const migrations = fileURLToPath(new URL('./drizzle/', import.meta.url));
try {
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('BEGIN IMMEDIATE');
  db.exec('CREATE TABLE IF NOT EXISTS survey_migrations (name TEXT PRIMARY KEY)');
  const applied = db.prepare('SELECT 1 FROM survey_migrations WHERE name = ?');
  const record = db.prepare('INSERT INTO survey_migrations (name) VALUES (?)');
  for (const filename of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    if (!applied.get(filename)) {
      db.exec(readFileSync(migrations + filename, 'utf8'));
      record.run(filename);
    }
  }
  db.exec('COMMIT');
} finally {
  db.close();
}

await import('./server.js');
