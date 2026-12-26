import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const migrationDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'postgresMigrations');

export async function applyPostgresMigrations(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  const files = (await fs.readdir(migrationDirectory))
    .filter((file) => /^\d{3,}_.*\.sql$/.test(file))
    .sort();

  for (const file of files) {
    const version = file.split('_', 1)[0];
    const present = await db.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
    if (present.rowCount) continue;
    const sql = await fs.readFile(path.join(migrationDirectory, file), 'utf8');
    await db.transaction(async () => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('thulir:schema-migrations'))");
      // Recheck after acquiring the migration transaction to make concurrent
      // cold starts safe. PostgreSQL serializes DDL locks for this schema.
      const applied = await db.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
      if (applied.rowCount) return;
      await db.query(sql);
      await db.query('INSERT INTO schema_migrations(version, name) VALUES ($1, $2)', [version, file]);
    });
  }
  return files.length;
}
