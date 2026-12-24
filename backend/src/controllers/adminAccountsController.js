import { getDatabase } from '../db/index.js';
import { AppError } from '../middleware/errorHandler.js';

export const listAdminAccounts = (_req, res, next) => {
  try {
    const db = getDatabase();
    const requests = db.prepare(`SELECT id, full_name AS fullName, email, status, requested_at AS requestedAt, decided_at AS decidedAt FROM admin_account_requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, requested_at DESC`).all();
    const accounts = db.prepare(`SELECT id, full_name AS fullName, email, status, created_at AS createdAt FROM users WHERE role = 'admin' ORDER BY created_at DESC`).all();
    res.json({ requests, accounts });
  } catch (error) { next(error); }
};

export const decideAdminAccountRequest = (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const decision = req.body?.decision;
    if (!Number.isInteger(id) || id < 1 || !['approve', 'reject'].includes(decision)) throw new AppError('Choose a valid approval decision.', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    const result = db.transaction(() => {
      const request = db.prepare("SELECT * FROM admin_account_requests WHERE id = ? AND status = 'pending'").get(id);
      if (!request) throw new AppError('This request is no longer pending.', 409, 'REQUEST_NOT_PENDING');
      if (decision === 'approve') {
        if (!request.password_hash) throw new AppError('This request cannot be approved. Ask the applicant to register again.', 409, 'REQUEST_INVALID');
        const conflict = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(request.email);
        if (conflict) throw new AppError('An account already uses this email.', 409, 'EMAIL_TAKEN');
        const insert = db.prepare("INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')").run(request.full_name, request.email, request.password_hash);
        db.prepare("UPDATE admin_account_requests SET status = 'approved', password_hash = NULL, user_id = ?, decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(insert.lastInsertRowid, req.user.id, id);
      } else {
        db.prepare("UPDATE admin_account_requests SET status = 'rejected', password_hash = NULL, decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(req.user.id, id);
      }
      return db.prepare('SELECT id, full_name AS fullName, email, status, requested_at AS requestedAt, decided_at AS decidedAt FROM admin_account_requests WHERE id = ?').get(id);
    })();
    res.json({ request: result });
  } catch (error) { next(error); }
};
