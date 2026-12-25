import { getDatabase, closeDatabase } from './connection.js';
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

export const initializeDatabase = () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Production startup is blocked: this build still uses synchronous SQLite queries and does not yet have a PostgreSQL runtime adapter. Do not deploy with ephemeral function storage.'
    );
  }
  const db = getDatabase();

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

export { getDatabase, closeDatabase };
