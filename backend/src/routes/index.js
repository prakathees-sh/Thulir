import { Router } from 'express';
import adminRoutes from './adminRoutes.js';
import authRoutes from './authRoutes.js';
import collectorRoutes from './collectorRoutes.js';
import facilityRoutes from './facilityRoutes.js';
import healthRoutes from './healthRoutes.js';
import reportRoutes from './reportRoutes.js';
import organizationRoutes from './organizationRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/reports', reportRoutes);
router.use('/facilities', facilityRoutes);
router.use('/admin', adminRoutes);
router.use('/collector', collectorRoutes);
router.use('/organization', organizationRoutes);

export default router;
