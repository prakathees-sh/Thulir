/**
 * SQLite schema foundation for Thulir.
 * Defines core entities, relationships, timestamps, and status constraints.
 * Business logic and workflows are intentionally deferred to later milestones.
 */
export const SCHEMA_STATEMENTS = [
  `
  CREATE TABLE IF NOT EXISTS admin_account_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE,
    password_hash TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    user_id INTEGER,
    decided_by INTEGER,
    requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    decided_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL
  );
  `,
  `CREATE INDEX IF NOT EXISTS idx_admin_account_requests_status ON admin_account_requests(status, requested_at DESC);`,
  `
  CREATE TABLE IF NOT EXISTS users (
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
  `,
  `
  CREATE TABLE IF NOT EXISTS facilities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'recycling_center'
      CHECK (type IN ('recycling_center', 'transfer_station', 'compost_hub', 'drop_off_point', 'landfill')),
    address TEXT,
    latitude REAL,
    longitude REAL,
    capacity_kg REAL CHECK (capacity_kg IS NULL OR capacity_kg >= 0),
    accepted_materials TEXT,
    opening_hours TEXT,
    contact_info TEXT,
    state TEXT,
    district TEXT,
    city TEXT,
    region_zone TEXT,
    facility_type TEXT NOT NULL DEFAULT 'recycling_centre',
    public_dropoff INTEGER NOT NULL DEFAULT 0 CHECK (public_dropoff IN (0, 1)),
    verification_status TEXT NOT NULL DEFAULT 'unverified'
      CHECK (verification_status IN ('unverified', 'directory_listed', 'verified', 'rejected')),
    source_url TEXT,
    last_verified_at TEXT,
    approval_status TEXT NOT NULL DEFAULT 'approved'
      CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
    status TEXT NOT NULL DEFAULT 'operational'
      CHECK (status IN ('operational', 'maintenance', 'closed')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS waste_reports (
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
    district TEXT,
    ward TEXT,
    reported_severity TEXT NOT NULL DEFAULT 'unassessed'
      CHECK (reported_severity IN ('unassessed','low','moderate','high','severe')),
    is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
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
    collection_started_at TEXT,
    proof_image_path TEXT,
    collection_notes TEXT,
    collected_at TEXT,
    resolved_at TEXT,
    resolved_by INTEGER,
    resolution_notes TEXT,
    recollection_reason TEXT,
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
    FOREIGN KEY (priority_override_by) REFERENCES users (id) ON DELETE SET NULL,
    FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS report_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL,
    from_status TEXT,
    to_status TEXT NOT NULL,
    action TEXT NOT NULL,
    note TEXT,
    performed_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (report_id) REFERENCES waste_reports (id) ON DELETE CASCADE,
    FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE RESTRICT
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS report_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL,
    collector_id INTEGER NOT NULL,
    assigned_by INTEGER NOT NULL,
    reason TEXT,
    verification_code TEXT UNIQUE,
    verified_by_collector_at TEXT,
    expires_at TEXT,
    invalidated_at TEXT,
    invalidation_reason TEXT,
    collection_started_at TEXT,
    proof_image_path TEXT,
    collection_notes TEXT,
    collected_at TEXT,
    resolution_decision TEXT
      CHECK (resolution_decision IS NULL OR resolution_decision IN ('approved', 'recollection_requested')),
    resolution_reason TEXT,
    resolved_by INTEGER,
    resolved_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    ended_at TEXT,
    FOREIGN KEY (report_id) REFERENCES waste_reports (id) ON DELETE CASCADE,
    FOREIGN KEY (collector_id) REFERENCES users (id) ON DELETE RESTRICT,
    FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE RESTRICT,
    FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS collection_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL,
    collector_id INTEGER NOT NULL,
    facility_id INTEGER,
    actual_weight_kg REAL CHECK (actual_weight_kg IS NULL OR actual_weight_kg >= 0),
    verification_code TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'scheduled'
      CHECK (status IN ('scheduled', 'picked_up', 'delivered', 'verified', 'disputed')),
    notes TEXT,
    collected_at TEXT,
    verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (report_id) REFERENCES waste_reports (id) ON DELETE CASCADE,
    FOREIGN KEY (collector_id) REFERENCES users (id) ON DELETE RESTRICT,
    FOREIGN KEY (facility_id) REFERENCES facilities (id) ON DELETE SET NULL
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    related_report_id INTEGER,
    type TEXT NOT NULL DEFAULT 'system'
      CHECK (type IN ('report_update', 'assignment', 'collection', 'system')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
    status TEXT NOT NULL DEFAULT 'unread'
      CHECK (status IN ('unread', 'read', 'archived')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY (related_report_id) REFERENCES waste_reports (id) ON DELETE SET NULL
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('municipality', 'ngo')),
    contact_email TEXT,
    contact_phone TEXT,
    address TEXT,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    service_area_name TEXT,
    district TEXT,
    wards TEXT NOT NULL DEFAULT '[]',
    service_districts TEXT NOT NULL DEFAULT '[]',
    operating_hours TEXT,
    service_radius_km REAL NOT NULL DEFAULT 10 CHECK (service_radius_km > 0),
    boundary_geojson TEXT,
    supported_categories TEXT NOT NULL DEFAULT '[]',
    supported_activities TEXT,
    availability TEXT NOT NULL DEFAULT 'available'
      CHECK (availability IN ('available', 'busy', 'unavailable')),
    verification_status TEXT NOT NULL DEFAULT 'unverified'
      CHECK (verification_status IN ('unverified', 'verified', 'rejected', 'demo')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS organization_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL,
    organization_id INTEGER NOT NULL,
    requested_by INTEGER NOT NULL,
    request_message TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled')),
    response_note TEXT,
    responded_by INTEGER,
    responded_at TEXT,
    assigned_collector_id INTEGER,
    completion_proof_path TEXT,
    completion_notes TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (report_id) REFERENCES waste_reports (id) ON DELETE CASCADE,
    FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,
    FOREIGN KEY (responded_by) REFERENCES users (id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_collector_id) REFERENCES users (id) ON DELETE SET NULL
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS worker_profiles (
    user_id INTEGER PRIMARY KEY,
    organization_id INTEGER,
    district TEXT,
    wards TEXT NOT NULL DEFAULT '[]',
    supported_categories TEXT NOT NULL DEFAULT '[]',
    availability_status TEXT NOT NULL DEFAULT 'available'
      CHECK (availability_status IN ('available','on_duty','busy','off_duty','on_leave')),
    shift_start TEXT,
    shift_end TEXT,
    max_active_tasks INTEGER NOT NULL DEFAULT 3 CHECK (max_active_tasks > 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
    is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS worker_shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_id INTEGER NOT NULL,
    organization_id INTEGER,
    kind TEXT NOT NULL DEFAULT 'shift' CHECK (kind IN ('shift','leave')),
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
    note TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (worker_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS report_relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL,
    related_report_id INTEGER NOT NULL,
    relationship_type TEXT NOT NULL DEFAULT 'duplicate' CHECK (relationship_type IN ('duplicate','related')),
    status TEXT NOT NULL DEFAULT 'marked' CHECK (status IN ('marked','dismissed')),
    note TEXT,
    actor_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (report_id <> related_report_id),
    FOREIGN KEY (report_id) REFERENCES waste_reports(id) ON DELETE CASCADE,
    FOREIGN KEY (related_report_id) REFERENCES waste_reports(id) ON DELETE CASCADE,
    FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE RESTRICT
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS assignment_verification_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assignment_id INTEGER,
    report_id INTEGER NOT NULL,
    attempted_by INTEGER NOT NULL,
    outcome TEXT NOT NULL
      CHECK (outcome IN ('verified', 'already_verified', 'invalid_code', 'inactive_or_reassigned', 'expired', 'wrong_status', 'unauthorized')),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (assignment_id) REFERENCES report_assignments (id) ON DELETE SET NULL,
    FOREIGN KEY (report_id) REFERENCES waste_reports (id) ON DELETE CASCADE,
    FOREIGN KEY (attempted_by) REFERENCES users (id) ON DELETE RESTRICT
  );
  `,
  'CREATE INDEX IF NOT EXISTS idx_organizations_type_active ON organizations (type, is_active);',
  'CREATE INDEX IF NOT EXISTS idx_org_requests_report ON organization_requests (report_id);',
  'CREATE INDEX IF NOT EXISTS idx_org_requests_org_status ON organization_requests (organization_id, status);',
  'CREATE INDEX IF NOT EXISTS idx_assignment_verif_report ON assignment_verification_history (report_id);',
  'CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);',
  'CREATE INDEX IF NOT EXISTS idx_worker_profiles_org_active ON worker_profiles (organization_id, is_active);',
  'CREATE INDEX IF NOT EXISTS idx_worker_shifts_worker_time ON worker_shifts (worker_id, starts_at, ends_at, status);',
  'CREATE INDEX IF NOT EXISTS idx_worker_shifts_org_time ON worker_shifts (organization_id, starts_at);',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_report_relationship_pair ON report_relationships (report_id, related_report_id);',
  'CREATE INDEX IF NOT EXISTS idx_report_relationship_status ON report_relationships (report_id, status);',
  'CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);',
  'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);',
  'CREATE INDEX IF NOT EXISTS idx_facilities_status ON facilities (status);',
  'CREATE INDEX IF NOT EXISTS idx_waste_reports_citizen ON waste_reports (citizen_id);',
  'CREATE INDEX IF NOT EXISTS idx_waste_reports_reporter ON waste_reports (reporter_id);',
  'CREATE INDEX IF NOT EXISTS idx_waste_reports_status ON waste_reports (status);',
  'CREATE INDEX IF NOT EXISTS idx_waste_reports_verification ON waste_reports (verification_status);',
  'CREATE INDEX IF NOT EXISTS idx_waste_reports_priority_level ON waste_reports (priority_level);',
  'CREATE INDEX IF NOT EXISTS idx_waste_reports_assigned_collector ON waste_reports (assigned_collector_id);',
  'CREATE INDEX IF NOT EXISTS idx_report_status_history_report ON report_status_history (report_id);',
  'CREATE INDEX IF NOT EXISTS idx_report_assignments_report ON report_assignments (report_id);',
  'CREATE INDEX IF NOT EXISTS idx_report_assignments_collector_active ON report_assignments (collector_id, is_active);',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_report_assignments_verification_code ON report_assignments (verification_code) WHERE verification_code IS NOT NULL;',
  'CREATE INDEX IF NOT EXISTS idx_collection_records_report ON collection_records (report_id);',
  'CREATE INDEX IF NOT EXISTS idx_collection_records_collector ON collection_records (collector_id);',
  'CREATE INDEX IF NOT EXISTS idx_collection_records_facility ON collection_records (facility_id);',
  'CREATE INDEX IF NOT EXISTS idx_collection_records_status ON collection_records (status);',
  'CREATE INDEX IF NOT EXISTS idx_notifications_user_status ON notifications (user_id, status);',
];

export const EXPECTED_TABLES = [
  'users',
  'admin_account_requests',
  'sessions',
  'waste_reports',
  'report_status_history',
  'report_assignments',
  'assignment_verification_history',
  'facilities',
  'organizations',
  'worker_profiles',
  'worker_shifts',
  'workforce_teams',
  'team_coverage_zones',
  'report_relationships',
  'organization_requests',
  'collection_records',
  'notifications',
];
