import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import listingRoutes from './listing.routes.js';
import auctionRoutes from './auction.routes.js';
import adminRoutes from './admin.routes.js';
import valuationRoutes from './valuation.routes.js';
import provenanceRoutes from './provenance.routes.js';
import watchlistRoutes from './watchlist.routes.js';
import notificationRoutes from './notification.routes.js';
import orderRoutes from './order.routes.js';
import uploadRoutes from './upload.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/listings', listingRoutes);
router.use('/auctions', auctionRoutes);
router.use('/admin', adminRoutes);
router.use('/valuations', valuationRoutes);
router.use('/provenance', provenanceRoutes);
router.use('/watchlist', watchlistRoutes);
router.use('/notifications', notificationRoutes);
router.use('/orders', orderRoutes);
router.use('/uploads', uploadRoutes);

router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Relique API is running', timestamp: new Date().toISOString() });
});

export default router;
