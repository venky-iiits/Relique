import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { auditLog } from '../middleware/auditLog.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/dashboard', adminController.getDashboard);
router.get('/audit-logs', adminController.getAuditLogs);
router.patch('/listings/:id/approve', auditLog('listing.approve', 'Listing'), adminController.approveListing);
router.patch('/listings/:id/reject', auditLog('listing.reject', 'Listing'), adminController.rejectListing);
router.patch('/listings/:id/assign-expert', auditLog('listing.assignExpert', 'Listing'), adminController.assignExpert);
router.post('/auctions', adminController.createAuctionValidation, validate, adminController.createAuction);
router.patch('/auctions/:id/schedule', auditLog('auction.schedule', 'Auction'), adminController.scheduleAuction);
router.patch('/users/:id/verify-seller', auditLog('user.verifySeller', 'User'), adminController.verifySeller);
router.patch('/valuations/:id/approve', auditLog('valuation.approve', 'Valuation'), adminController.approveValuation);

export default router;
