import { Router } from 'express';
import {
  getCollectorAssignments,
  getCollectorDashboard,
  getCollectorTaskById,
  startCollection,
  submitCollectionProof,
  reportCollectionBlocked,
  reportCollectionDelay,
  verifyAssignmentReference,
} from '../controllers/collectorController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { handleProofImageUpload } from '../middleware/uploadMiddleware.js';
import { getCollectorSchedule } from '../controllers/workforceController.js';
import { respondToCollectorDispatch } from '../controllers/dispatchController.js';

const router = Router();

router.use(requireAuth, requireRole('collector'));

router.get('/dashboard', getCollectorDashboard);
router.get('/schedule', getCollectorSchedule);
router.get('/assignments', getCollectorAssignments);
router.get('/tasks/:id', getCollectorTaskById);
router.post('/tasks/:id/verify-reference', verifyAssignmentReference);
router.post('/tasks/:id/respond', respondToCollectorDispatch);
router.post('/tasks/:id/start', startCollection);
router.post('/tasks/:id/collect', handleProofImageUpload, submitCollectionProof);
router.post('/tasks/:id/blocked', reportCollectionBlocked);
router.post('/tasks/:id/operational-issue', reportCollectionDelay);

export default router;
