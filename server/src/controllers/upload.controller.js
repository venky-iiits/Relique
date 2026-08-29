import { asyncHandler } from '../utils/asyncHandler.js';
import { Document } from '../models/Document.js';
import { Listing } from '../models/Listing.js';
import { uploadMultipleFiles } from '../services/upload.service.js';
import { AppError } from '../utils/AppError.js';

export const uploadImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new AppError('No files uploaded', 400, 'NO_FILES');
  const uploaded = await uploadMultipleFiles(req.files, 'images', 'image');
  res.json({ success: true, files: uploaded });
});

export const uploadDocuments = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new AppError('No files uploaded', 400, 'NO_FILES');
  const { listingId, type, title } = req.body;
  const uploaded = await uploadMultipleFiles(req.files, 'documents', 'auto');

  const docs = await Document.insertMany(
    uploaded.map((f, i) => ({
      listingId,
      type: type || 'other',
      title: title || f.originalName || `Document ${i + 1}`,
      url: f.url,
      publicId: f.publicId,
      uploadedBy: req.user._id,
      mimeType: f.mimeType,
      size: f.size,
    }))
  );

  if (listingId) {
    await Listing.findByIdAndUpdate(listingId, { $push: { documents: { $each: docs.map((d) => d._id) } } });
  }

  res.status(201).json({ success: true, documents: docs });
});

export const attachImagesToListing = asyncHandler(async (req, res) => {
  const { images } = req.body;
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  listing.images.push(...images);
  await listing.save();
  res.json({ success: true, listing });
});
