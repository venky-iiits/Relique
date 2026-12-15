import { Router } from 'express';
import * as listingController from '../controllers/listing.controller.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { authorize, requireVerifiedSeller } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { auditLog } from '../middleware/auditLog.js';

const router = Router();

router.get('/', listingController.getListings);
router.get('/mine', authenticate, authorize('seller', 'admin'), listingController.getMyListings);
router.get('/:id', optionalAuth, listingController.getListing);
router.post('/:id/relist', authenticate, authorize('seller'), requireVerifiedSeller,
  auditLog('listing.relist', 'Listing'), listingController.relist);
router.post('/', authenticate, authorize('seller', 'admin'), requireVerifiedSeller, listingController.listingValidation, validate, listingController.createListing);
router.patch('/:id', authenticate, authorize('seller', 'admin'), listingController.updateListing);
router.post('/:id/submit', authenticate, authorize('seller', 'admin'), requireVerifiedSeller, auditLog('listing.submit', 'Listing'), listingController.submitListing);

export default router;
