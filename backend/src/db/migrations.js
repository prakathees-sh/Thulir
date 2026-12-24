import crypto from 'node:crypto';
import { calculatePriority } from '../utils/priorityEngine.js';

const addColumnIfMissing = (db, tableName, existingCols, colName, colDef) => {
  if (!existingCols.has(colName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef};`);
    existingCols.add(colName);
  }
};

export const migrateM4Columns = (db) => {
  // Extend waste_reports with M4 collection & resolution columns
  const reportInfo = db.prepare('PRAGMA table_info(waste_reports)').all();
  if (reportInfo.length > 0) {
    const reportCols = new Set(reportInfo.map((c) => c.name));
    addColumnIfMissing(db, 'waste_reports', reportCols, 'collection_started_at', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'proof_image_path', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'collection_notes', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'collected_at', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'resolved_at', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'resolved_by', 'INTEGER');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'resolution_notes', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'recollection_reason', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'district', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'ward', 'TEXT');
    addColumnIfMissing(db, 'waste_reports', reportCols, 'reported_severity', "TEXT NOT NULL DEFAULT 'unassessed'");
    addColumnIfMissing(db, 'waste_reports', reportCols, 'is_demo', 'INTEGER NOT NULL DEFAULT 0');
  }

  // Extend report_assignments with M4 QR verification, collection proof & resolution columns
  const assignInfo = db.prepare('PRAGMA table_info(report_assignments)').all();
  if (assignInfo.length > 0) {
    const assignCols = new Set(assignInfo.map((c) => c.name));
    addColumnIfMissing(db, 'report_assignments', assignCols, 'verification_code', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'verified_by_collector_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'collection_started_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'proof_image_path', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'collection_notes', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'collected_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'resolution_decision', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'resolution_reason', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'resolved_by', 'INTEGER');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'resolved_at', 'TEXT');

    // Backfill unique verification_code for any existing assignments missing one
    const missingCodes = db
      .prepare(
        `SELECT id, report_id FROM report_assignments WHERE verification_code IS NULL OR verification_code = ''`
      )
      .all();

    if (missingCodes.length > 0) {
      const updateCode = db.prepare(
        `UPDATE report_assignments SET verification_code = ? WHERE id = ?`
      );
      const backfill = db.transaction(() => {
        for (const row of missingCodes) {
          const code = `ECO-${row.report_id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          updateCode.run(code, row.id);
        }
      });
      backfill();
    }
  }
};

export const migrateFacilitiesColumns = (db) => {
  const tableInfo = db.prepare('PRAGMA table_info(facilities)').all();
  if (tableInfo.length === 0) return;

  const cols = new Set(tableInfo.map((c) => c.name));
  addColumnIfMissing(db, 'facilities', cols, 'accepted_materials', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'opening_hours', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'contact_info', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'approval_status', "TEXT NOT NULL DEFAULT 'approved'");
  addColumnIfMissing(db, 'facilities', cols, 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing(db, 'facilities', cols, 'is_demo', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'facilities', cols, 'state', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'district', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'city', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'region_zone', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'facility_type', "TEXT NOT NULL DEFAULT 'recycling_centre'");
  addColumnIfMissing(db, 'facilities', cols, 'public_dropoff', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'facilities', cols, 'verification_status', "TEXT NOT NULL DEFAULT 'unverified'");
  addColumnIfMissing(db, 'facilities', cols, 'source_url', 'TEXT');
  addColumnIfMissing(db, 'facilities', cols, 'last_verified_at', 'TEXT');
};

export const migrateOrganizationRegistryColumns = (db) => {
  const tableInfo = db.prepare('PRAGMA table_info(organizations)').all();
  if (tableInfo.length === 0) return;
  const cols = new Set(tableInfo.map((c) => c.name));
  addColumnIfMissing(db, 'organizations', cols, 'district', 'TEXT');
  addColumnIfMissing(db, 'organizations', cols, 'wards', "TEXT NOT NULL DEFAULT '[]'");
  addColumnIfMissing(db, 'organizations', cols, 'service_districts', "TEXT NOT NULL DEFAULT '[]'");
  addColumnIfMissing(db, 'organizations', cols, 'operating_hours', 'TEXT');
  addColumnIfMissing(db, 'organizations', cols, 'verification_status', "TEXT NOT NULL DEFAULT 'unverified'");
};

export const migrateM23Tables = (db) => {
  const users = db.prepare("SELECT id, organization_id FROM users WHERE role = 'collector'").all();
  const upsert = db.prepare(`INSERT OR IGNORE INTO worker_profiles(user_id, organization_id) VALUES (?, ?)`);
  for (const user of users) upsert.run(user.id, user.organization_id ?? null);
};

export const migrateM7Columns = (db) => {
  const reportInfo = db.prepare('PRAGMA table_info(waste_reports)').all();
  if (reportInfo.length > 0) {
    addColumnIfMissing(db, 'waste_reports', new Set(reportInfo.map((c) => c.name)), 'image_sha256', 'TEXT');
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_waste_reports_image_sha256
        ON waste_reports(image_sha256) WHERE image_sha256 IS NOT NULL;
      CREATE TABLE IF NOT EXISTS report_image_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        report_id INTEGER NOT NULL UNIQUE,
        analysis_status TEXT NOT NULL DEFAULT 'unavailable'
          CHECK (analysis_status IN ('pending','unavailable','completed','failed')),
        provider_name TEXT,
        ai_generation_likelihood REAL
          CHECK (ai_generation_likelihood IS NULL OR (ai_generation_likelihood >= 0 AND ai_generation_likelihood <= 1)),
        reasons_json TEXT NOT NULL DEFAULT '[]',
        analyzed_at TEXT,
        review_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (review_status IN ('pending','completed')),
        decision TEXT,
        notes TEXT,
        reviewed_by INTEGER,
        reviewed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (report_id) REFERENCES waste_reports(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
      );
    `);
  }

  // Extend report_assignments with expiration & invalidation columns
  const assignInfo = db.prepare('PRAGMA table_info(report_assignments)').all();
  if (assignInfo.length > 0) {
    const assignCols = new Set(assignInfo.map((c) => c.name));
    addColumnIfMissing(db, 'report_assignments', assignCols, 'expires_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'invalidated_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignCols, 'invalidation_reason', 'TEXT');
  }

  // Safely extend users table to support 'organization' role and organization_id
  const userInfo = db.prepare('PRAGMA table_info(users)').all();
  if (userInfo.length === 0) return;

  const userCols = new Set(userInfo.map((c) => c.name));
  const userTableRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`)
    .get();
  const userTableSql = userTableRow?.sql || '';

  const needsOrgRole = !userTableSql.includes("'organization'");
  const needsOrgCol = !userCols.has('organization_id');

  if (needsOrgRole) {
    const foreignKeysWereOn = db.pragma('foreign_keys', { simple: true }) === 1;
    db.pragma('foreign_keys = OFF');
    try {
      const migrateUsers = db.transaction(() => {
        db.exec(`
          CREATE TABLE users_m7 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT,
            role TEXT NOT NULL DEFAULT 'citizen'
              CHECK (role IN ('citizen', 'collector', 'admin', 'organization')),
            organization_id INTEGER,
            phone TEXT,
            status TEXT NOT NULL DEFAULT 'active'
              CHECK (status IN ('active', 'inactive', 'suspended')),
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
          );
        `);

        const orgIdExpr = userCols.has('organization_id') ? 'organization_id' : 'NULL';
        db.exec(`
          INSERT INTO users_m7 (
            id, full_name, email, password_hash, role, organization_id, phone, status, created_at, updated_at
          )
          SELECT
            id, full_name, email, password_hash, role, ${orgIdExpr}, phone, status, created_at, updated_at
          FROM users;
        `);

        db.exec('DROP TABLE users;');
        db.exec('ALTER TABLE users_m7 RENAME TO users;');
      });
      migrateUsers();
    } finally {
      if (foreignKeysWereOn) {
        db.pragma('foreign_keys = ON');
      }
    }
  } else if (needsOrgCol) {
    addColumnIfMissing(db, 'users', userCols, 'organization_id', 'INTEGER');
  }
};

export const migrateWorkforceTeamsAndDispatch = (db) => {
  const reports = db.prepare('PRAGMA table_info(waste_reports)').all();
  if (reports.length) addColumnIfMissing(db, 'waste_reports', new Set(reports.map((c) => c.name)), 'issue_category', 'TEXT');
  db.exec(`
    CREATE TABLE IF NOT EXISTS workforce_teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      organization_id INTEGER NOT NULL,
      leader_employee_id INTEGER,
      primary_zone TEXT NOT NULL,
      specialization TEXT NOT NULL,
      availability TEXT NOT NULL DEFAULT 'available' CHECK(availability IN ('available','partially_assigned','busy','off_duty')),
      task_capacity INTEGER NOT NULL DEFAULT 3 CHECK(task_capacity > 0),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
      is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      FOREIGN KEY(organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
      FOREIGN KEY(leader_employee_id) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS team_coverage_zones (
      team_id INTEGER NOT NULL,
      zone_name TEXT NOT NULL,
      PRIMARY KEY(team_id, zone_name),
      FOREIGN KEY(team_id) REFERENCES workforce_teams(id) ON DELETE CASCADE
    );
  `);

  const workerInfo = db.prepare('PRAGMA table_info(worker_profiles)').all();
  if (workerInfo.length) {
    const workerCols = new Set(workerInfo.map((c) => c.name));
    addColumnIfMissing(db, 'worker_profiles', workerCols, 'team_id', 'INTEGER REFERENCES workforce_teams(id) ON DELETE SET NULL');
    addColumnIfMissing(db, 'worker_profiles', workerCols, 'employee_code', 'TEXT');
    addColumnIfMissing(db, 'worker_profiles', workerCols, 'worker_role', "TEXT NOT NULL DEFAULT 'Collection Worker'");
    addColumnIfMissing(db, 'worker_profiles', workerCols, 'specialization', "TEXT NOT NULL DEFAULT 'general_collection'");
  }

  const assignmentInfo = db.prepare('PRAGMA table_info(report_assignments)').all();
  if (assignmentInfo.length) {
    const assignmentCols = new Set(assignmentInfo.map((c) => c.name));
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'team_id', 'INTEGER REFERENCES workforce_teams(id) ON DELETE SET NULL');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'organization_id', 'INTEGER REFERENCES organizations(id) ON DELETE SET NULL');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'dispatch_instructions', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'due_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'acceptance_status', "TEXT NOT NULL DEFAULT 'accepted' CHECK(acceptance_status IN ('pending','accepted','declined'))");
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'accepted_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'declined_at', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'decline_reason', 'TEXT');
    addColumnIfMissing(db, 'report_assignments', assignmentCols, 'dispatched_at', 'TEXT');
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_workforce_teams_organization ON workforce_teams(organization_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_team_coverage_zone ON team_coverage_zones(zone_name);
    CREATE INDEX IF NOT EXISTS idx_report_assignments_team_status ON report_assignments(team_id, acceptance_status, is_active);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_worker_profiles_employee_code ON worker_profiles(employee_code) WHERE employee_code IS NOT NULL AND employee_code<>'';
  `);
};

/**
 * Non-destructive migrations for the Thulir SQLite database.
 * Ensures existing M0/M1/M2 databases gain M2 and M3 waste_reports columns
 * and constraints without losing any existing rows.
 */
export const migrateWasteReportsTable = (db) => {
  const tableInfo = db.prepare('PRAGMA table_info(waste_reports)').all();
  if (tableInfo.length === 0) {
    return;
  }

  const columnNames = new Set(tableInfo.map((col) => col.name));
  const tableRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'waste_reports'`)
    .get();
  const tableSql = tableRow?.sql || '';

  const hasCitizenId = columnNames.has('citizen_id');
  const hasImagePath = columnNames.has('image_path');
  const hasVerificationStatus = columnNames.has('verification_status');
  const hasPriorityScore = columnNames.has('priority_score');
  const hasAssignedCollectorId = columnNames.has('assigned_collector_id');
  const supportsM2Status = tableSql.includes("'submitted'");
  const supportsM2Category = tableSql.includes("'Plastic Waste'");
  const supportsM3Rejected = tableSql.includes("'rejected'");

  if (
    !hasCitizenId ||
    !hasImagePath ||
    !hasVerificationStatus ||
    !hasPriorityScore ||
    !hasAssignedCollectorId ||
    !supportsM2Status ||
    !supportsM2Category ||
    !supportsM3Rejected
  ) {
    const foreignKeysWereOn = db.pragma('foreign_keys', { simple: true }) === 1;
    db.pragma('foreign_keys = OFF');

    try {
      const migrate = db.transaction(() => {
        db.exec(`
          CREATE TABLE waste_reports_m3 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            citizen_id INTEGER NOT NULL,
            reporter_id INTEGER,
            category TEXT NOT NULL
              CHECK (category IN (
                'Plastic Waste',
                'Organic Waste',
                'Electronic Waste',
                'Construction Waste',
                'Hazardous Waste',
                'Mixed Waste',
                'Other',
                'organic',
                'recyclable',
                'hazardous',
                'e_waste',
                'general',
                'bulk'
              )),
            title TEXT,
            description TEXT NOT NULL,
            address TEXT,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            image_path TEXT NOT NULL,
            photo_url TEXT,
            estimated_weight_kg REAL CHECK (estimated_weight_kg IS NULL OR estimated_weight_kg >= 0),
            priority TEXT NOT NULL DEFAULT 'normal'
              CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
            priority_score INTEGER NOT NULL DEFAULT 0,
            priority_level TEXT NOT NULL DEFAULT 'low'
              CHECK (priority_level IN ('low', 'medium', 'high', 'critical')),
            priority_factors TEXT,
            severity_level TEXT NOT NULL DEFAULT 'unassessed'
              CHECK (severity_level IN ('unassessed', 'low', 'moderate', 'high', 'severe')),
            near_sensitive_location INTEGER NOT NULL DEFAULT 0
              CHECK (near_sensitive_location IN (0, 1)),
            priority_override_score INTEGER,
            priority_override_level TEXT
              CHECK (priority_override_level IS NULL OR priority_override_level IN ('low', 'medium', 'high', 'critical')),
            priority_override_reason TEXT,
            priority_override_by INTEGER,
            priority_override_at TEXT,
            verification_status TEXT NOT NULL DEFAULT 'pending'
              CHECK (verification_status IN ('pending', 'verified', 'rejected')),
            verified_by INTEGER,
            verified_at TEXT,
            rejection_reason TEXT,
            rejected_by INTEGER,
            rejected_at TEXT,
            assigned_collector_id INTEGER,
            assigned_by INTEGER,
            assigned_at TEXT,
            status TEXT NOT NULL DEFAULT 'submitted'
              CHECK (status IN (
                'submitted',
                'under_review',
                'assigned',
                'collected',
                'resolved',
                'rejected',
                'pending',
                'in_progress',
                'verified',
                'cancelled'
              )),
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            FOREIGN KEY (citizen_id) REFERENCES users (id) ON DELETE RESTRICT,
            FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE RESTRICT,
            FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
            FOREIGN KEY (rejected_by) REFERENCES users (id) ON DELETE SET NULL,
            FOREIGN KEY (assigned_collector_id) REFERENCES users (id) ON DELETE SET NULL,
            FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL,
            FOREIGN KEY (priority_override_by) REFERENCES users (id) ON DELETE SET NULL
          );
        `);

        const citizenExpr = hasCitizenId ? 'COALESCE(citizen_id, reporter_id)' : 'reporter_id';
        const imageExpr = hasImagePath ? "COALESCE(image_path, photo_url, '')" : "COALESCE(photo_url, '')";
        const colOr = (name, fallback) => (columnNames.has(name) ? name : fallback);

        db.exec(`
          INSERT INTO waste_reports_m3 (
            id, citizen_id, reporter_id, category, title, description, address,
            latitude, longitude, image_path, photo_url, estimated_weight_kg,
            priority, priority_score, priority_level, priority_factors,
            severity_level, near_sensitive_location,
            priority_override_score, priority_override_level, priority_override_reason,
            priority_override_by, priority_override_at,
            verification_status, verified_by, verified_at,
            rejection_reason, rejected_by, rejected_at,
            assigned_collector_id, assigned_by, assigned_at,
            status, created_at, updated_at
          )
          SELECT
            id,
            ${citizenExpr},
            reporter_id,
            category,
            title,
            COALESCE(description, title, ''),
            address,
            COALESCE(latitude, 0),
            COALESCE(longitude, 0),
            ${imageExpr},
            photo_url,
            estimated_weight_kg,
            priority,
            ${colOr('priority_score', '0')},
            ${colOr('priority_level', "'low'")},
            ${colOr('priority_factors', 'NULL')},
            ${colOr('severity_level', "'unassessed'")},
            ${colOr('near_sensitive_location', '0')},
            ${colOr('priority_override_score', 'NULL')},
            ${colOr('priority_override_level', 'NULL')},
            ${colOr('priority_override_reason', 'NULL')},
            ${colOr('priority_override_by', 'NULL')},
            ${colOr('priority_override_at', 'NULL')},
            ${colOr('verification_status', "'pending'")},
            ${colOr('verified_by', 'NULL')},
            ${colOr('verified_at', 'NULL')},
            ${colOr('rejection_reason', 'NULL')},
            ${colOr('rejected_by', 'NULL')},
            ${colOr('rejected_at', 'NULL')},
            ${colOr('assigned_collector_id', 'NULL')},
            ${colOr('assigned_by', 'NULL')},
            ${colOr('assigned_at', 'NULL')},
            CASE WHEN status = 'pending' THEN 'submitted' ELSE status END,
            created_at,
            updated_at
          FROM waste_reports;
        `);

        db.exec('DROP TABLE waste_reports;');
        db.exec('ALTER TABLE waste_reports_m3 RENAME TO waste_reports;');
      });

      migrate();
    } finally {
      if (foreignKeysWereOn) {
        db.pragma('foreign_keys = ON');
      }
    }
  }

  // Backfill rule-based priority scores for any existing rows missing priority_factors
  const rowsNeedingPriority = db
    .prepare(
      `SELECT id, category, created_at, severity_level, near_sensitive_location
       FROM waste_reports
       WHERE priority_factors IS NULL OR priority_factors = ''`
    )
    .all();

  if (rowsNeedingPriority.length > 0) {
    const updatePriority = db.prepare(
      `UPDATE waste_reports
       SET priority_score = ?, priority_level = ?, priority_factors = ?
       WHERE id = ?`
    );

    const backfill = db.transaction(() => {
      for (const row of rowsNeedingPriority) {
        const result = calculatePriority({
          category: row.category,
          createdAt: row.created_at,
          severityLevel: row.severity_level || 'unassessed',
          nearSensitiveLocation: Boolean(row.near_sensitive_location),
        });
        updatePriority.run(result.score, result.level, JSON.stringify(result.factors), row.id);
      }
    });

    backfill();
  }

  // Backfill initial 'submitted' status history entries for any existing reports lacking history
  const hasHistoryTable = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'report_status_history'`)
    .get();

  if (hasHistoryTable) {
    const rowsWithoutHistory = db
      .prepare(
        `SELECT r.id, r.citizen_id, r.status, r.created_at
         FROM waste_reports r
         WHERE NOT EXISTS (
           SELECT 1 FROM report_status_history h WHERE h.report_id = r.id
         )`
      )
      .all();

    if (rowsWithoutHistory.length > 0) {
      const insertHistory = db.prepare(
        `INSERT INTO report_status_history (report_id, from_status, to_status, action, note, performed_by, created_at)
         VALUES (?, NULL, ?, 'submitted', 'Initial report submission recorded.', ?, ?)`
      );

      const backfillHistory = db.transaction(() => {
        for (const row of rowsWithoutHistory) {
          insertHistory.run(row.id, row.status || 'submitted', row.citizen_id, row.created_at);
        }
      });

      backfillHistory();
    }
  }
};
