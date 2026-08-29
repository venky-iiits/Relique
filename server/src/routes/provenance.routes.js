import { Router } from 'express';
import * as provenanceController from '../controllers/provenance.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.get('/:listingId', provenanceController.getProvenance);
router.put('/:listingId', authenticate, authorize('seller', 'admin', 'expert'), provenanceController.upsertProvenance);
router.post('/:listingId/events', authenticate, authorize('seller', 'admin', 'expert'), provenanceController.provenanceValidation, validate, provenanceController.addProvenanceEvent);

export default router;
