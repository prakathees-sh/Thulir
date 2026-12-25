import { Router } from 'express';
import { servePrivateMedia } from '../controllers/mediaController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.get('/', requireAuth, servePrivateMedia);
export default router;
