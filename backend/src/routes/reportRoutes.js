import { Router } from 'express';
import {
  createReport,
  getMyReports,
  getReportById,
  disputeCollection,
} from '../controllers/reportController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { handleReportImageUpload } from '../middleware/uploadMiddleware.js';
import { getAdminRecommendations } from '../controllers/organizationController.js';
import { getCitizenImageAnalysisInfo } from '../controllers/imageReviewController.js';

const router = Router();

// Only authenticated citizens can submit reports
router.post('/', requireAuth, requireRole('citizen'), handleReportImageUpload, createReport);

// Citizens retrieve their own reports (newest first)
router.get('/mine', requireAuth, requireRole('citizen'), getMyReports);
router.get('/image-analysis-info', requireAuth, requireRole('citizen'), getCitizenImageAnalysisInfo);

// Owner or authorized staff can inspect a single report
router.get('/:id', requireAuth, getReportById);
router.post('/:id/dispute-collection', requireAuth, requireRole('citizen'), disputeCollection);
router.get('/:id/nearby-facilities', requireAuth, requireRole('citizen'), getAdminRecommendations);

export default router;
