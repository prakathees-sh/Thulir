import { env } from '../config/env.js';
import { getDatabase } from '../db/index.js';
import { execute, selectOne } from '../db/query.js';
import { extractSessionToken } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  toPublicUser,
  verifyPassword,
} from '../utils/auth.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const createSession = async (userId) => {
  const db = getDatabase();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(
    Date.now() + env.sessionTtlHours * 60 * 60 * 1000
  ).toISOString();

  await execute(db, `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`, [userId, tokenHash, expiresAt]);

  return { token, expiresAt };
};

const setSessionCookie = (res, token, expiresAt) => {
  res.cookie(env.sessionCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    expires: new Date(expiresAt),
    path: '/',
  });
};

const clearSessionCookie = (res) => {
  res.clearCookie(env.sessionCookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
  });
};

export const registerCitizen = async (req, res, next) => {
  try {
    const rawName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawName || rawName.length < 2) {
      throw new AppError('Please enter your full name (at least 2 characters).', 400, 'VALIDATION_ERROR');
    }

    if (!EMAIL_PATTERN.test(rawEmail)) {
      throw new AppError('Please enter a valid email address.', 400, 'VALIDATION_ERROR');
    }

    if (rawPassword.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
        400,
        'VALIDATION_ERROR'
      );
    }

    const db = getDatabase();
    const existing = await selectOne(db, 'SELECT id FROM users WHERE email = ? COLLATE NOCASE', [rawEmail]);

    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_TAKEN');
    }

    const passwordHash = hashPassword(rawPassword);

    // Public registration is strictly restricted to citizen accounts
    const result = await execute(db,
        `INSERT INTO users (full_name, email, password_hash, role, status)
         VALUES (?, ?, ?, 'citizen', 'active')`
      , [rawName, rawEmail, passwordHash]);

    const createdUser = await selectOne(db,
        'SELECT id, full_name, email, role, status, created_at FROM users WHERE id = ?'
      , [result.lastInsertRowid]);

    const { token, expiresAt } = await createSession(createdUser.id);
    setSessionCookie(res, token, expiresAt);

    res.status(201).json({
      message: 'Account created successfully.',
      user: toPublicUser(createdUser),
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawEmail || !rawPassword) {
      throw new AppError('Please enter both your email and password.', 400, 'VALIDATION_ERROR');
    }

    const db = getDatabase();
    const user = await selectOne(db,
        `SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.organization_id,
                u.status, u.created_at,
                o.name AS organization_name, o.type AS organization_type
         FROM users u
         LEFT JOIN organizations o ON o.id = u.organization_id
         WHERE u.email = ? COLLATE NOCASE`
      , [rawEmail]);

    if (!user || !verifyPassword(rawPassword, user.password_hash)) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (user.status !== 'active') {
      throw new AppError(
        'This account is currently inactive. Please contact an administrator.',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    const { token, expiresAt } = await createSession(user.id);
    setSessionCookie(res, token, expiresAt);

    res.status(200).json({
      message: 'Signed in successfully.',
      user: toPublicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const loginAdmin = async (req, res, next) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!rawEmail || !rawPassword) throw new AppError('Please enter both your email and password.', 400, 'VALIDATION_ERROR');
    const user = await selectOne(getDatabase(), `SELECT id, full_name, email, password_hash, role, organization_id, status, created_at FROM users WHERE email = ? COLLATE NOCASE`, [rawEmail]);
    if (!user || user.role !== 'admin' || !verifyPassword(rawPassword, user.password_hash)) {
      throw new AppError('Invalid administrator email or password.', 401, 'INVALID_CREDENTIALS');
    }
    if (user.status !== 'active') throw new AppError('This account is currently inactive. Please contact an administrator.', 403, 'ACCOUNT_INACTIVE');
    const { token, expiresAt } = await createSession(user.id);
    setSessionCookie(res, token, expiresAt);
    res.status(200).json({ message: 'Signed in successfully.', user: toPublicUser(user) });
  } catch (error) { next(error); }
};

export const requestAdminAccount = async (req, res, next) => {
  try {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
    if (fullName.length < 2) throw new AppError('Please enter your full name (at least 2 characters).', 400, 'VALIDATION_ERROR');
    if (!EMAIL_PATTERN.test(email)) throw new AppError('Please enter a valid email address.', 400, 'VALIDATION_ERROR');
    if (password.length < MIN_PASSWORD_LENGTH) throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`, 400, 'VALIDATION_ERROR');
    if (password !== confirmPassword) throw new AppError('Passwords do not match.', 400, 'PASSWORD_MISMATCH');
    const db = getDatabase();
    if (await selectOne(db, 'SELECT id FROM users WHERE email = ? COLLATE NOCASE', [email]) || await selectOne(db, "SELECT id FROM admin_account_requests WHERE email = ? COLLATE NOCASE AND status = 'pending'", [email])) {
      throw new AppError('An account or pending request with this email already exists.', 409, 'EMAIL_TAKEN');
    }
    await execute(db, "INSERT INTO admin_account_requests (full_name, email, password_hash) VALUES (?, ?, ?)", [fullName, email, hashPassword(password)]);
    res.status(201).json({ message: 'Your administrator account request is pending approval.' });
  } catch (error) { next(error); }
};

export const logout = async (req, res, next) => {
  try {
    const token = extractSessionToken(req);
    if (token) {
      const db = getDatabase();
      const tokenHash = hashSessionToken(token);
      await execute(db, 'DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    }

    clearSessionCookie(res);
    res.status(200).json({ message: 'Signed out successfully.' });
  } catch (error) {
    next(error);
  }
};

export const getMe = (req, res) => {
  res.status(200).json({ user: req.user });
};
