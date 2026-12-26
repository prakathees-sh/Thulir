import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from '../config/env.js';
import { initializePostgresDatabase } from './index.js';

const argValue = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const sqlitePath = path.resolve(argValue('sqlite') || env.dbPath);
const mappingPath = argValue('mapping') ? path.resolve(argValue('mapping')) : null;
const IMAGE_COLUMNS = new Set([
  'waste_reports.image_path', 'waste_reports.photo_url', 'waste_reports.proof_image_path',
  'report_assignments.proof_image_path', 'organization_requests.completion_proof_path',
]);

if (!env.databaseUrl) throw new Error('Set DATABASE_URL to the PostgreSQL destination. No source database is changed.');
if (sqlitePath === path.resolve(env.dbPath) && process.argv.includes('--confirm-default-source') === false) {
  console.warn(`Import source is the configured SQLite database (${sqlitePath}); it will be opened read-only.`);
}

let mapping = {};
if (mappingPath) {
  const parsed = JSON.parse(await (await import('node:fs/promises')).readFile(mappingPath, 'utf8'));
  mapping = parsed?.mappings || {};
}
for (const [source, destination] of Object.entries(mapping)) {
  let valid = false;
  try {
    const url = new URL(destination);
    valid = url.protocol === 'https:' && /\.private\.blob\.vercel-storage\.com$/i.test(url.hostname);
  } catch { /* report below */ }
  if (!source.startsWith('/uploads/') || !valid) throw new Error('Upload mapping must contain local /uploads references and private Vercel Blob URLs.');
}

const source = new Database(sqlitePath, { readonly: true, fileMustExist: true });
let destination;
try {
  destination = await initializePostgresDatabase();
  const tables = source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name);
  const available = new Set(tables);
  const dependencies = new Map(tables.map((table) => [table, source.pragma(`foreign_key_list(${table})`).map((key) => key.table).filter((tableName) => available.has(tableName))]));
  const ordered = [];
  const state = new Set();
  const complete = new Set();
  const visit = (table) => {
    if (complete.has(table) || state.has(table)) return;
    state.add(table);
    for (const dependency of dependencies.get(table)) visit(dependency);
    state.delete(table); complete.add(table); ordered.push(table);
  };
  for (const table of tables) visit(table);

  await destination.transaction(async () => {
    for (const table of ordered) {
      const columns = source.pragma(`table_info(${table})`).map((column) => column.name);
      if (!columns.length) continue;
      const rows = source.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
      if (!rows.length) continue;
      const names = columns.map((name) => `"${name}"`).join(', ');
      const placeholders = columns.map((_name, index) => `$${index + 1}`).join(', ');
      const insert = `INSERT INTO "${table}" (${names}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
      for (const row of rows) {
        const values = columns.map((column) => {
          const key = `${table}.${column}`;
          const value = row[column];
          if (IMAGE_COLUMNS.has(key) && typeof value === 'string' && value.startsWith('/uploads/')) {
            if (!mapping[value]) throw new Error(`Missing private Blob mapping for ${key}; import rolled back without modifying the SQLite source.`);
            return mapping[value];
          }
          return value;
        });
        await destination.query(insert, values);
      }
    }

    // Preserve ids and advance generated identity sequences for subsequent inserts.
    for (const table of ordered) {
      const id = source.pragma(`table_info(${table})`).find((column) => column.name === 'id' && column.pk);
      if (!id) continue;
      await destination.query(`SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 1), EXISTS(SELECT 1 FROM "${table}"))`, [table]);
    }

    for (const table of ordered) {
      const sourceCount = source.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get().count;
      const result = await destination.query(`SELECT COUNT(*)::integer AS count FROM "${table}"`);
      if (Number(result.rows[0].count) !== Number(sourceCount)) {
        throw new Error(`Row-count verification failed for ${table}; transaction rolled back.`);
      }
    }
  });

  console.log(`Imported and verified ${ordered.length} SQLite tables into PostgreSQL. The source was read-only.`);
} finally {
  source.close();
  if (destination) await destination.close();
}
