import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { get } from '@vercel/blob';
import { getDatabase } from '../db/index.js';
import { AppError } from '../middleware/errorHandler.js';
import { selectOne } from '../db/query.js';

const isPrivateBlobUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /\.private\.blob\.vercel-storage\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
};

export const servePrivateMedia = async (req, res, next) => {
  try {
    const url = typeof req.query.url === 'string' ? req.query.url : '';
    if (!isPrivateBlobUrl(url)) throw new AppError('Media not found.', 404, 'NOT_FOUND');

    const db = getDatabase();
    const access = await selectOne(db,
      `SELECT r.id
       FROM waste_reports r
       LEFT JOIN report_assignments a ON a.report_id = r.id
       WHERE (r.image_path = ? OR r.photo_url = ? OR r.proof_image_path = ? OR a.proof_image_path = ?)
         AND (
           ? = 'admin'
           OR r.citizen_id = ?
           OR a.collector_id = ?
           OR EXISTS (
             SELECT 1 FROM organization_requests q
             WHERE q.report_id = r.id AND q.organization_id = ?
           )
           OR EXISTS (
             SELECT 1 FROM report_assignments org_assignment
             JOIN workforce_teams team ON team.id = org_assignment.team_id
             WHERE org_assignment.report_id = r.id AND team.organization_id = ?
           )
         )
       LIMIT 1`
    , [url, url, url, url, req.user.role, req.user.id, req.user.id,
      req.user.organizationId || -1, req.user.organizationId || -1]);
    if (!access) throw new AppError('Media not found.', 404, 'NOT_FOUND');

    // Tests may install a request-local adapter on the Express app. Production
    // continues to use the Vercel private Blob SDK by default.
    const blobReader = req.app.get('privateBlobReader') || get;
    const blob = await blobReader(url, { access: 'private' });
    if (!blob || blob.statusCode !== 200) throw new AppError('Media not found.', 404, 'NOT_FOUND');
    res.status(200);
    res.set({
      'Content-Type': blob.blob.contentType,
      'Content-Length': String(blob.blob.size),
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    await pipeline(Readable.fromWeb(blob.stream), res);
  } catch (error) {
    if (res.headersSent) return res.destroy(error);
    next(error);
  }
};
