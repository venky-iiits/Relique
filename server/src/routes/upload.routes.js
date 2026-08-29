import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller.js';
import { authenticate } from '../middleware/auth.js';
import { uploadImages, uploadDocuments } from '../middleware/upload.js';

const router = Router();

router.post('/images', authenticate, uploadImages, uploadController.uploadImages);
router.post('/documents', authenticate, uploadDocuments, uploadController.uploadDocuments);
router.patch('/listings/:id/images', authenticate, uploadController.attachImagesToListing);

export default router;
