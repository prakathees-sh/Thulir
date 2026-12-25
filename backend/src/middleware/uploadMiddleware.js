import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { put } from '@vercel/blob';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export const REPORT_UPLOADS_DIR = path.join(env.uploadsDir, 'reports');
export const PROOF_UPLOADS_DIR = path.join(env.uploadsDir, 'proofs');
// Vercel Functions cap request bodies at 4.5 MB. Keep multipart uploads below
// that limit until clients use direct-to-Blob uploads.
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const matchesImageSignature = (buffer, mimeType) => {
  if (!Buffer.isBuffer(buffer)) return true;
  if (mimeType === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === 'image/webp') return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
};

const ensureUploadDir = () => {
  fs.mkdirSync(REPORT_UPLOADS_DIR, { recursive: true });
};

const localReportStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    try {
      ensureUploadDir();
      cb(null, REPORT_UPLOADS_DIR);
    } catch (error) {
      cb(error);
    }
  },
  filename(_req, file, cb) {
    const extension = ALLOWED_MIME_TYPES.get(file.mimetype) || '.jpg';
    cb(null, `report-${crypto.randomUUID()}${extension}`);
  },
});

const reportStorage = env.isProduction ? multer.memoryStorage() : localReportStorage;

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
    return cb(
      new AppError('Please upload a JPG, PNG, or WebP image file.', 400, 'INVALID_IMAGE_TYPE')
    );
  }
  return cb(null, true);
};

const uploadSingle = multer({
  storage: reportStorage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
}).single('image');

const persistBlob = async (req, prefix) => {
  if (!env.isProduction || !req.file) return;
  if (!matchesImageSignature(req.file.buffer, req.file.mimetype)) {
    throw new AppError('The uploaded file does not match its image type.', 400, 'INVALID_IMAGE_TYPE');
  }
  if (!env.blobReadWriteToken && !(process.env.VERCEL_OIDC_TOKEN && env.blobStoreId)) {
    throw new AppError('Image storage is not configured.', 503, 'IMAGE_STORAGE_UNAVAILABLE');
  }
  const extension = ALLOWED_MIME_TYPES.get(req.file.mimetype) || '.jpg';
  const blob = await put(`${prefix}/${crypto.randomUUID()}${extension}`, req.file.buffer, {
    access: 'private',
    contentType: req.file.mimetype,
    token: env.blobReadWriteToken,
    addRandomSuffix: false,
  });
  req.file.path = blob.url;
  req.file.filename = blob.url;
}

export const handleReportImageUpload = (req, res, next) => {
  uploadSingle(req, res, (err) => {
    if (!err) {
      return persistBlob(req, 'reports').then(() => next(), next);
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError('Image must be 4 MB or smaller.', 400, 'IMAGE_TOO_LARGE')
        );
      }
      return next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
    }

    return next(err);
  });
};

const localProofStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    try {
      fs.mkdirSync(PROOF_UPLOADS_DIR, { recursive: true });
      cb(null, PROOF_UPLOADS_DIR);
    } catch (error) {
      cb(error);
    }
  },
  filename(_req, file, cb) {
    const extension = ALLOWED_MIME_TYPES.get(file.mimetype) || '.jpg';
    cb(null, `proof-${crypto.randomUUID()}${extension}`);
  },
});

const proofStorage = env.isProduction ? multer.memoryStorage() : localProofStorage;

const uploadProofSingle = multer({
  storage: proofStorage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
}).single('proofImage');

export const handleProofImageUpload = (req, res, next) => {
  uploadProofSingle(req, res, (err) => {
    if (!err) {
      return persistBlob(req, 'proofs').then(() => next(), next);
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError('Proof image must be 4 MB or smaller.', 400, 'IMAGE_TOO_LARGE')
        );
      }
      return next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
    }

    return next(err);
  });
};

export const removeUploadedFileQuietly = (filePath) => {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
};
