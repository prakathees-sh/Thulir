import { Router } from 'express';
import { getMe, login, loginAdmin, logout, registerCitizen, requestAdminAccount } from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', registerCitizen);
router.post('/login', login);
router.post('/admin-login', loginAdmin);
router.post('/admin-requests', requestAdminAccount);
router.post('/logout', logout);
router.get('/me', requireAuth, getMe);

export default router;
