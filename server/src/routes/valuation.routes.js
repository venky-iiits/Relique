import { Router } from 'express';
import * as valuationController from '../controllers/valuation.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.get('/assignments', authenticate, authorize('expert', 'admin'), valuationController.getAssignments);
router.post('/', authenticate, authorize('expert', 'admin'), valuationController.valuationValidation, validate, valuationController.submitValuation);
router.post('/listing/:id/terms', authenticate, authorize('seller', 'admin'), valuationController.respondToTerms);
router.get('/listing/:listingId', valuationController.getValuation);

export default router;
