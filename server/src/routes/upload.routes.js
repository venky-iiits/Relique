import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller.js';
import { authenticate } from '../middleware/auth.js';
import { uploadImages, uploadDocuments } from '../middleware/upload.js';

import { requireVerifiedSeller } from '../middleware/rbac.js';

const router = Router();
router.get('/demo-images/:id', uploadController.getDemoImage);
router.use(authenticate, requireVerifiedSeller);

router.post('/images', uploadImages, uploadController.uploadImages);
router.post('/documents', uploadDocuments, uploadController.uploadDocuments);
router.patch('/listings/:id/images', uploadController.attachImagesToListing);

export default router;
