import { closeDatabase, initializeDatabase } from './index.js';
import { hashPassword } from '../utils/auth.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('The development admin seed is disabled in production.');
}
const email = (process.env.ADMIN_SEED_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_SEED_PASSWORD || '';
const fullName = process.env.ADMIN_SEED_NAME || 'Thulir Development Admin';
if (!email || !password || password.length < 12) {
  throw new Error('Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (at least 12 characters) before running this command.');
}
const db = initializeDatabase();
const existing = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(email);
if (existing) throw new Error('An account with this email already exists; seed did not modify it.');
db.prepare("INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')").run(fullName, email, hashPassword(password));
console.log(`Created development administrator: ${email}`);
closeDatabase();
