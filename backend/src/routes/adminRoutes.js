import { Router } from 'express';
import {
  assignReportCollector,
  getAdminAnalytics,
  getAdminDashboard,
  getAdminReportById,
  listAdminReports,
  listCollectors,
  overrideReportPriority,
  rejectReport,
  requestRecollection,
  resolveReport,
  startReportReview,
  updateReportPriority,
  verifyReport,
} from '../controllers/adminController.js';
import {
  createFacility,
  deactivateFacility,
  listAdminFacilities,
  updateFacility,
} from '../controllers/facilityController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { createOrganization, getAdminRecommendations, listAdminOrganizations, sendOrganizationRequests, updateOrganization } from '../controllers/organizationController.js';
import { createAdminShift, createAdminTeam, createAdminWorker, dispatchReportToTeam, getAdminShifts, getAdminTeams, getAdminWorkforce, getAdminWorkers, getDispatchQueue, getTeamAssignmentHistory, getTeamCoverageMap, getWorkforceSummary, updateAdminShift, updateAdminTeam, updateAdminWorker } from '../controllers/workforceController.js';
import { getPotentialDuplicates, updateReportRelationship } from '../controllers/intelligenceController.js';
import { completeAdminImageReview, getAdminImageReview } from '../controllers/imageReviewController.js';
import { decideAdminAccountRequest, listAdminAccounts } from '../controllers/adminAccountsController.js';

const router = Router();

// All admin routes require an authenticated admin account
router.use(requireAuth, requireRole('admin'));

router.get('/dashboard', getAdminDashboard);
router.get('/accounts', listAdminAccounts);
router.post('/accounts/requests/:id/decision', decideAdminAccountRequest);
router.get('/analytics', getAdminAnalytics);
router.get('/collectors', listCollectors);
router.get('/workforce', getAdminWorkforce);
router.get('/workforce/summary', getWorkforceSummary);
router.get('/workforce/coverage-map', getTeamCoverageMap);
router.get('/workforce/teams', getAdminTeams);
router.post('/workforce/teams', createAdminTeam);
router.patch('/workforce/teams/:id', updateAdminTeam);
router.get('/workforce/teams/:id/history', getTeamAssignmentHistory);
router.get('/dispatch-queue', getDispatchQueue);
router.get('/workers', getAdminWorkers);
router.post('/workers', createAdminWorker);
router.patch('/workers/:id', updateAdminWorker);
router.get('/shifts', getAdminShifts);
router.post('/shifts', createAdminShift);
router.patch('/shifts/:id', updateAdminShift);
router.get('/reports', listAdminReports);
router.get('/reports/:id', getAdminReportById);
router.get('/reports/:id/image-review', getAdminImageReview);
router.post('/reports/:id/image-review/complete', completeAdminImageReview);
router.get('/reports/:id/duplicates', getPotentialDuplicates);
router.post('/reports/:id/duplicates/:relatedId', updateReportRelationship);
router.post('/reports/:id/review', startReportReview);
router.post('/reports/:id/verify', verifyReport);
router.post('/reports/:id/reject', rejectReport);
router.patch('/reports/:id/priority', updateReportPriority);
router.post('/reports/:id/priority/override', overrideReportPriority);
router.post('/reports/:id/assign', assignReportCollector);
router.post('/reports/:id/dispatch', dispatchReportToTeam);
router.post('/reports/:id/resolve', resolveReport);
router.post('/reports/:id/request-recollection', requestRecollection);
router.get('/organizations', listAdminOrganizations);
router.post('/organizations', createOrganization);
router.patch('/organizations/:id', updateOrganization);
router.get('/reports/:id/recommendations', getAdminRecommendations);
router.post('/reports/:id/organization-requests', sendOrganizationRequests);

// Admin Drop-off Sites management
router.get('/facilities', listAdminFacilities);
router.post('/facilities', createFacility);
router.patch('/facilities/:id', updateFacility);
router.post('/facilities/:id/deactivate', deactivateFacility);

export default router;
