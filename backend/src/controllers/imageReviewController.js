import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { getDatabase } from '../db/index.js';
import { AppError } from '../middleware/errorHandler.js';
import { analyzeWithProvider, getImageAuthenticityProvider, getImageAuthenticityProviderInfo } from '../services/imageAuthenticityProvider.js';

const now = () => new Date().toISOString();
export const getFileSha256 = (fileOrBuffer) => crypto.createHash('sha256')
  .update(Buffer.isBuffer(fileOrBuffer) ? fileOrBuffer : fs.readFileSync(fileOrBuffer)).digest('hex');
const parseReasons = (value) => {
  try { const parsed = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
};

export const getCitizenImageAnalysisInfo = async (_req, res) => {
  const provider = await getImageAuthenticityProviderInfo();
  res.json({ providerAvailable: provider.available, providerName: provider.providerName });
};

export const recordImageUpload = ({ reportId, sha256, imagePath, consented }) => {
  const fullPath = imagePath.startsWith('/uploads/')
    ? path.join(env.uploadsDir, imagePath.replace(/^\/uploads\//, ''))
    : imagePath;
  const db = getDatabase();
  const status = consented && env.imageAuthenticityProviderModule && !/^https:\/\//i.test(fullPath)
    ? 'pending'
    : 'unavailable';
  db.prepare(`INSERT INTO report_image_reviews(report_id, analysis_status)
    VALUES (?, ?) ON CONFLICT(report_id) DO UPDATE SET analysis_status = excluded.analysis_status,
    provider_name = NULL, ai_generation_likelihood = NULL, reasons_json = '[]', analyzed_at = NULL,
    review_status = 'pending', decision = NULL, notes = NULL, reviewed_by = NULL, reviewed_at = NULL,
    updated_at = excluded.updated_at`).run(reportId, status);

  if (status === 'pending' && !/^https:\/\//i.test(fullPath)) {
    setImmediate(() => { void performImageAnalysis(reportId, fullPath); });
  }
  return sha256;
};

const performImageAnalysis = async (reportId, imagePath) => {
  const db = getDatabase();
  try {
    const provider = await getImageAuthenticityProvider();
    if (!provider) return;
    const result = await analyzeWithProvider(provider, imagePath);
    db.prepare(`UPDATE report_image_reviews SET analysis_status = 'completed', provider_name = ?,
      ai_generation_likelihood = ?, reasons_json = ?, analyzed_at = ?, updated_at = ? WHERE report_id = ?`)
      .run(provider.name, result.generationLikelihood, JSON.stringify(result.reasons), now(), now(), reportId);
  } catch (error) {
    const reason = error?.message === 'IMAGE_ANALYSIS_TIMEOUT' ? 'Provider analysis timed out.' : 'Provider analysis failed.';
    db.prepare(`UPDATE report_image_reviews SET analysis_status = 'failed', provider_name = NULL,
      ai_generation_likelihood = NULL, reasons_json = ?, analyzed_at = ?, updated_at = ? WHERE report_id = ?`)
      .run(JSON.stringify([reason]), now(), now(), reportId);
  }
};

export const getAdminImageReview = (req, res, next) => {
  try {
    const reportId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(reportId) || reportId < 1) throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    const report = db.prepare('SELECT id, image_path, image_sha256 FROM waste_reports WHERE id = ?').get(reportId);
    if (!report) throw new AppError('Report not found.', 404, 'NOT_FOUND');
    const review = db.prepare('SELECT * FROM report_image_reviews WHERE report_id = ?').get(reportId);
    const matches = report.image_sha256
      ? db.prepare(`SELECT id, category, status, image_path, created_at FROM waste_reports
          WHERE image_sha256 = ? AND id != ? ORDER BY created_at DESC, id DESC`).all(report.image_sha256, reportId)
      : [];
    res.json({
      imageReview: {
        analysisStatus: review?.analysis_status || 'unavailable',
        providerName: review?.provider_name || null,
        generationLikelihood: review?.ai_generation_likelihood ?? null,
        reasons: parseReasons(review?.reasons_json),
        analyzedAt: review?.analyzed_at || null,
        reviewStatus: review?.review_status || 'pending',
        decision: review?.decision || null,
        notes: review?.notes || null,
        reviewedAt: review?.reviewed_at || null,
        reviewedBy: review?.reviewed_by || null,
        sha256: report.image_sha256 || null,
        duplicateMatches: matches.map((item) => ({ id: item.id, category: item.category, status: item.status, imagePath: item.image_path, createdAt: item.created_at })),
      },
    });
  } catch (error) { next(error); }
};

export const completeAdminImageReview = (req, res, next) => {
  try {
    const reportId = Number.parseInt(req.params.id, 10);
    const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    if (!Number.isInteger(reportId) || reportId < 1) throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
    if (!['no_concern', 'reviewed', 'follow_up'].includes(decision)) throw new AppError('Select a valid image review decision.', 400, 'VALIDATION_ERROR');
    if (notes.length > 2000) throw new AppError('Image review notes must be 2,000 characters or fewer.', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    if (!db.prepare('SELECT id FROM waste_reports WHERE id = ?').get(reportId)) throw new AppError('Report not found.', 404, 'NOT_FOUND');
    const completedAt = now();
    db.prepare(`INSERT INTO report_image_reviews(report_id, analysis_status, review_status, decision, notes, reviewed_by, reviewed_at)
      VALUES (?, 'unavailable', 'completed', ?, ?, ?, ?)
      ON CONFLICT(report_id) DO UPDATE SET review_status = 'completed', decision = excluded.decision,
      notes = excluded.notes, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, updated_at = excluded.updated_at`)
      .run(reportId, decision, notes || null, req.user.id, completedAt);
    res.json({ message: 'Image review recorded.', reviewStatus: 'completed', decision, reviewedAt: completedAt });
  } catch (error) { next(error); }
};
