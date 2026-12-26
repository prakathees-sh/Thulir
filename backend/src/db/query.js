import Database from 'better-sqlite3';

const NO_ID_INSERT_TABLES = new Set(['reward_settings', 'reward_config', 'team_coverage_zones', 'worker_profiles']);

const normalizeParams = (params) => params === undefined || params === null ? [] : Array.isArray(params) ? params : [params];

function toPostgresQuery(sql, suppliedParams = []) {
  let text = String(sql);
  const params = [];
  if (!Array.isArray(suppliedParams) && suppliedParams && typeof suppliedParams === 'object') {
    text = text.replace(/@([A-Za-z_][A-Za-z0-9_]*)/g, (_match, name) => {
      params.push(suppliedParams[name]);
      return `$${params.length}`;
    });
  } else {
    const values = normalizeParams(suppliedParams);
    let index = 0;
    let quote = '';
    let rewritten = '';
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (quote) {
        rewritten += char;
        if (char === quote && text[i + 1] === quote) rewritten += text[++i];
        else if (char === quote) quote = '';
        continue;
      }
      if (char === "'" || char === '"') { quote = char; rewritten += char; continue; }
      if (char === '?') { params.push(values[index++]); rewritten += `$${params.length}`; continue; }
      rewritten += char;
    }
    text = rewritten;
  }

  text = text.replace(/\b([A-Za-z_][A-Za-z0-9_.]*)\s*=\s*(\$\d+)\s+COLLATE\s+NOCASE/gi,
    (_match, column, value) => `LOWER(${column}) = LOWER(${value})`);
  text = text.replace(/\b([A-Za-z_][A-Za-z0-9_.]*)\s+COLLATE\s+NOCASE\b/gi,
    (_match, column) => `LOWER(${column})`);
  text = text.replace(/strftime\('%Y-%m-%dT%H:%M:%fZ',\s*'now'\)/gi,
    `to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
  text = text.replace(/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i, 'INSERT INTO');
  if (/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(String(sql)) && !/\bON\s+CONFLICT\b/i.test(text)) {
    text = `${text.trim().replace(/;\s*$/, '')} ON CONFLICT DO NOTHING`;
  }
  const insert = text.match(/^\s*INSERT\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)/i);
  if (insert && !NO_ID_INSERT_TABLES.has(insert[1].toLowerCase()) && !/\bRETURNING\b/i.test(text)) {
    text = `${text.trim().replace(/;\s*$/, '')} RETURNING id`;
  }
  return { text, params };
}

const isPostgres = (db) => db?.kind === 'postgres';

export function selectOne(db, sql, params = []) {
  if (isPostgres(db)) {
    const translated = toPostgresQuery(sql, params);
    return db.query(translated.text, translated.params).then((result) => result.rows[0]);
  }
  return db.prepare(sql).get(...normalizeParams(params));
}

export function selectAll(db, sql, params = []) {
  if (isPostgres(db)) {
    const translated = toPostgresQuery(sql, params);
    return db.query(translated.text, translated.params).then((result) => result.rows);
  }
  return db.prepare(sql).all(...normalizeParams(params));
}

export function execute(db, sql, params = []) {
  if (isPostgres(db)) {
    const translated = toPostgresQuery(sql, params);
    return db.query(translated.text, translated.params).then((result) => ({
      changes: result.rowCount || 0,
      lastInsertRowid: result.rows[0]?.id ?? null,
      rows: result.rows,
    }));
  }
  return db.prepare(sql).run(...normalizeParams(params));
}

export async function withTransaction(db, callback) {
  if (isPostgres(db)) return db.transaction(() => callback(db));
  if (!(db instanceof Database)) return callback(db);
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = await callback(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* preserve original failure */ }
    throw error;
  }
}

export { toPostgresQuery };
