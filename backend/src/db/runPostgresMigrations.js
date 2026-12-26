import { initializePostgresDatabase } from './index.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required to apply PostgreSQL migrations.');
const db = await initializePostgresDatabase();
try {
  console.log('PostgreSQL migrations are up to date.');
} finally {
  await db.close();
}
