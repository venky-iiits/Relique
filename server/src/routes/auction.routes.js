import { Router } from 'express';
import * as auctionController from '../controllers/auction.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { auditLog } from '../middleware/auditLog.js';

const router = Router();

router.get('/', auctionController.getAuctions);
router.get('/:id', auctionController.getAuction);
router.get('/:id/my-limit', authenticate, authorize('buyer', 'seller'), auctionController.myLimit);
router.put('/:id/my-limit', authenticate, authorize('buyer', 'seller'), auctionController.raiseLimit);
router.get('/:id/bids', auctionController.getBidHistory);
router.post('/:id/bids', authenticate, authorize('buyer', 'seller'), auctionController.bidValidation, validate, auditLog('bid.place', 'Auction'), auctionController.placeBid);

export default router;
