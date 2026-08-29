import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/me', authenticate, userController.getMe);
router.patch('/me', authenticate, userController.updateMe);
router.get('/:id', userController.getPublicProfile);
router.post('/seller/verify-request', authenticate, userController.requestSellerVerification);

export default router;
