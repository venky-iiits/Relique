import { Router } from 'express';
import * as orderController from '../controllers/order.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';

const router = Router();

router.post('/webhooks/stripe', orderController.stripeWebhook);

router.use(authenticate);
router.get('/', orderController.getOrders);
router.get('/:id', orderController.getOrder);
router.post('/:id/checkout', authorize('buyer', 'seller', 'admin'), orderController.createCheckout);
router.post('/:id/mock-pay', authorize('buyer', 'seller', 'admin'), orderController.mockPay);
router.post('/:id/shipping', authorize('seller', 'admin'), orderController.updateShipping);
router.post('/:id/confirm-delivery', authorize('buyer', 'seller', 'admin'), orderController.confirmDelivery);

export default router;
