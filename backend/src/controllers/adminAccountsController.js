import { getDatabase } from '../db/index.js';
import { AppError } from '../middleware/errorHandler.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';

export const listAdminAccounts = async (_req, res, next) => {
  try {
    const db = getDatabase();
    const requests = await selectAll(db, `SELECT id, full_name AS fullName, email, status, requested_at AS requestedAt, decided_at AS decidedAt FROM admin_account_requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, requested_at DESC`);
    const accounts = await selectAll(db, `SELECT id, full_name AS fullName, email, status, created_at AS createdAt FROM users WHERE role = 'admin' ORDER BY created_at DESC`);
    res.json({ requests, accounts });
  } catch (error) { next(error); }
};

export const decideAdminAccountRequest = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const decision = req.body?.decision;
    if (!Number.isInteger(id) || id < 1 || !['approve', 'reject'].includes(decision)) throw new AppError('Choose a valid approval decision.', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    const result = await withTransaction(db, async () => {
      const request = await selectOne(db, "SELECT * FROM admin_account_requests WHERE id = ? AND status = 'pending'", [id]);
      if (!request) throw new AppError('This request is no longer pending.', 409, 'REQUEST_NOT_PENDING');
      if (decision === 'approve') {
        if (!request.password_hash) throw new AppError('This request cannot be approved. Ask the applicant to register again.', 409, 'REQUEST_INVALID');
        const conflict = await selectOne(db, 'SELECT id FROM users WHERE email = ? COLLATE NOCASE', [request.email]);
        if (conflict) throw new AppError('An account already uses this email.', 409, 'EMAIL_TAKEN');
        const insert = await execute(db, "INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')", [request.full_name, request.email, request.password_hash]);
        await execute(db, "UPDATE admin_account_requests SET status = 'approved', password_hash = NULL, user_id = ?, decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", [insert.lastInsertRowid, req.user.id, id]);
      } else {
        await execute(db, "UPDATE admin_account_requests SET status = 'rejected', password_hash = NULL, decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", [req.user.id, id]);
      }
      return selectOne(db, 'SELECT id, full_name AS fullName, email, status, requested_at AS requestedAt, decided_at AS decidedAt FROM admin_account_requests WHERE id = ?', [id]);
    });
    res.json({ request: result });
  } catch (error) { next(error); }
};
