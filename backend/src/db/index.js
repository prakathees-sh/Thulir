import { getDatabase as getSQLiteDatabase, closeDatabase as closeSQLiteDatabase } from './connection.js';
import {
  migrateFacilitiesColumns,
  migrateM4Columns,
  migrateL1ReportLifecycle,
  migrateM7Columns,
  migrateWasteReportsTable,
  migrateOrganizationRegistryColumns,
  migrateM23Tables,
  migrateWorkforceTeamsAndDispatch,
  migrateL3FacilityOperations,
  migrateL5Rewards,
  migrateL6ReportSubmissionId,
  migrateL7OperationalAnalytics,
} from './migrations.js';
import { SCHEMA_STATEMENTS, EXPECTED_TABLES } from './schema.js';
import { PostgresDatabase } from './postgres.js';
import { applyPostgresMigrations } from './postgresMigrations.js';
import { env } from '../config/env.js';

let postgresInstance = null;
let activeDatabase = null;

export const initializePostgresDatabase = async (connectionString = env.databaseUrl, options = {}) => {
  if (!connectionString) throw new Error('DATABASE_URL is required for PostgreSQL initialization.');
  let parsedConnectionString;
  try {
    parsedConnectionString = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(parsedConnectionString.protocol)
    || (!parsedConnectionString.hostname && !parsedConnectionString.searchParams.has('host'))
    || !parsedConnectionString.pathname || parsedConnectionString.pathname === '/') {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (postgresInstance) return postgresInstance;
  const candidate = new PostgresDatabase(connectionString, options);
  try {
    await candidate.query('SELECT 1');
    await applyPostgresMigrations(candidate);
    postgresInstance = candidate;
    activeDatabase = candidate;
    return postgresInstance;
  } catch (error) {
    await candidate.close();
    throw error;
  }
};

export const initializeDatabase = () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SQLite initialization is disabled in production. Configure DATABASE_URL to use PostgreSQL.'
    );
  }
  const db = getDatabase();
  activeDatabase = db;

  const isIndexStatement = (stmt) => /^CREATE\s+(UNIQUE\s+)?INDEX/i.test(stmt.trimStart());
  const tableStatements = SCHEMA_STATEMENTS.filter((stmt) => !isIndexStatement(stmt));
  const indexStatements = SCHEMA_STATEMENTS.filter((stmt) => isIndexStatement(stmt));

  const applyTables = db.transaction(() => {
    for (const statement of tableStatements) {
      db.exec(statement);
    }
  });

  applyTables();
  migrateWasteReportsTable(db);
  migrateM4Columns(db);
  migrateL1ReportLifecycle(db);
  migrateFacilitiesColumns(db);
  migrateL3FacilityOperations(db);
  migrateL5Rewards(db);
  migrateL6ReportSubmissionId(db);
  migrateL7OperationalAnalytics(db);
  migrateM7Columns(db);
  migrateOrganizationRegistryColumns(db);
  migrateM23Tables(db);
  migrateWorkforceTeamsAndDispatch(db);

  const applyIndexes = db.transaction(() => {
    for (const statement of indexStatements) {
      db.exec(statement);
    }
  });

  applyIndexes();
  return db;
};

export async function initializeApplicationDatabase() {
  if (env.isProduction && !env.databaseUrl) {
    throw new Error('DATABASE_URL is required in production; PostgreSQL is required and SQLite fallback is disabled.');
  }
  if (env.databaseUrl) {
    const schema = process.env.NODE_ENV === 'test' ? process.env.THULIR_PG_TEST_SCHEMA : undefined;
    return initializePostgresDatabase(env.databaseUrl, schema ? { schema } : {});
  }
  if (env.isProduction) {
    throw new Error('Production startup is blocked because PostgreSQL is not configured.');
  }
  return initializeDatabase();
}

export const checkDatabaseHealth = () => {
  try {
    const db = getDatabase();
    const probe = db.prepare('SELECT 1 AS ok').get();
    const journalMode = db.pragma('journal_mode', { simple: true });
    const foreignKeys = db.pragma('foreign_keys', { simple: true });
    const tables = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
      )
      .all()
      .map((row) => row.name);

    const schemaReady = EXPECTED_TABLES.every((table) => tables.includes(table));

    return {
      status: probe?.ok === 1 ? 'connected' : 'disconnected',
      engine: 'sqlite',
      journalMode: String(journalMode).toUpperCase(),
      foreignKeys: foreignKeys === 1,
      schemaReady,
      tables,
    };
  } catch (error) {
    return {
      status: 'disconnected',
      engine: 'sqlite',
      error: error.message,
    };
  }
};

export const checkPostgresDatabaseHealth = async (db = postgresInstance) => {
  if (!db) return { status: 'disconnected', engine: 'postgres', schemaReady: false };
  try {
    const [probe, tables] = await Promise.all([
      db.query('SELECT 1 AS ok'),
      db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY table_name"),
    ]);
    const names = tables.rows.map((row) => row.table_name);
    return {
      status: probe.rows[0]?.ok === 1 ? 'connected' : 'disconnected',
      engine: 'postgres',
      schemaReady: EXPECTED_TABLES.every((table) => names.includes(table)),
      tables: names,
    };
  } catch (error) {
    return { status: 'disconnected', engine: 'postgres', error: error.message };
  }
};

export const getDatabase = () => activeDatabase || getSQLiteDatabase();
export const closeDatabase = async () => {
  if (postgresInstance) {
    const instance = postgresInstance;
    postgresInstance = null;
    await instance.close();
  }
  activeDatabase = null;
  closeSQLiteDatabase();
};
