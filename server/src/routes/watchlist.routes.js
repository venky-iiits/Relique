import { Router } from 'express';
import * as watchlistController from '../controllers/watchlist.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';

const router = Router();

router.use(authenticate, authorize('buyer', 'seller', 'admin'));

router.get('/', watchlistController.getWatchlist);
router.get('/check/:listingId', watchlistController.checkWatchlist);
router.post('/add', watchlistController.addToWatchlist);
router.post('/remove', watchlistController.removeFromWatchlist);

export default router;
