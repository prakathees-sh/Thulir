import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';

const { Pool } = pg;

pg.types.setTypeParser(pg.types.builtins.INT8, (value) => {
  const numeric = Number(value);
  return Number.isSafeInteger(numeric) ? numeric : value;
});
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : value;
});

export class PostgresDatabase {
  kind = 'postgres';
  #pool;
  #transactionContext = new AsyncLocalStorage();

  constructor(connectionString, options = {}) {
    if (options.schema && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(options.schema)) {
      throw new Error('PostgreSQL schema name contains unsupported characters.');
    }
    this.#pool = new Pool({
      connectionString,
      max: options.max ?? 10,
      idleTimeoutMillis: options.idleTimeoutMillis ?? 30_000,
      connectionTimeoutMillis: options.connectionTimeoutMillis ?? 10_000,
      ssl: options.ssl,
      application_name: options.applicationName ?? 'thulir-api',
      ...(options.schema ? { options: `-c search_path=${options.schema}` } : {}),
    });
  }

  async health() {
    const result = await this.query('SELECT 1 AS ok');
    return result.rows[0]?.ok === 1 || result.rows[0]?.ok === '1';
  }

  query(text, values = []) {
    const client = this.#transactionContext.getStore();
    return client ? client.query(text, values) : this.#pool.query(text, values);
  }

  async transaction(callback) {
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      const result = await this.#transactionContext.run(client, callback);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.#pool.end();
  }
}
