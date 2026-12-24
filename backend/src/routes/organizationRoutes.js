import { Router } from 'express';
import { listOrganizationRequests, respondToOrganizationRequest } from '../controllers/organizationController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { listOrganizationDispatches, respondToOrganizationDispatch } from '../controllers/dispatchController.js';

const router = Router();
router.use(requireAuth, requireRole('organization'));
router.get('/requests', listOrganizationRequests);
router.get('/dispatches', listOrganizationDispatches);
router.post('/dispatches/:id/respond', respondToOrganizationDispatch);
router.patch('/requests/:id', respondToOrganizationRequest);
export default router;
