import { DemoImage } from '../models/DemoImage.js';
import { isCloudinaryConfigured } from '../config/cloudinary.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Document } from '../models/Document.js';
import { Listing } from '../models/Listing.js';
import { uploadMultipleFiles } from '../services/upload.service.js';
import { AppError } from '../utils/AppError.js';

export const getDemoImage = asyncHandler(async (req, res) => {
  if (env.nodeEnv === 'production') throw new AppError('Image unavailable', 404, 'NOT_FOUND');
  const image = await DemoImage.findOne({ _id: req.params.id, expiresAt: { $exists: false } }).select('+data');
  if (!image) throw new AppError('Image unavailable', 404, 'NOT_FOUND');
  res.type(image.contentType).set('Cache-Control', 'public, max-age=3600').send(image.data);
});

async function editableListing(id, user) {
  const listing = await Listing.findById(id);
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  if (!listing.sellerId.equals(user._id) && user.role !== 'admin') {
    throw new AppError('This listing belongs to another seller', 403, 'FORBIDDEN');
  }
  if (!['draft','rejected'].includes(listing.status)) {
    throw new AppError('Listing locked for review', 409, 'INVALID_STATUS');
  }
  return listing;
}

export const uploadImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new AppError('No files uploaded', 400, 'NO_FILES');
  if (req.files.some(file => !file.mimetype.startsWith('image/'))) {
    throw new AppError('Only image files are accepted', 400, 'INVALID_IMAGE');
  }
  if (!isCloudinaryConfigured() && env.nodeEnv !== 'production') {
    const images = await DemoImage.insertMany(req.files.map(file => ({
      ownerId: req.user._id, contentType: file.mimetype, data: file.buffer,
      expiresAt: new Date(Date.now() + 86400000),
    })));
    const files = images.map(image => ({
      url: `/api/v1/uploads/demo-images/${image.id}`, publicId: `local/${image.id}`,
    }));
    return res.json({ success: true, files });
  }
  const uploaded = await uploadMultipleFiles(req.files, 'images', 'image');
  res.json({ success: true, files: uploaded });
});

export const uploadDocuments = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new AppError('No files uploaded', 400, 'NO_FILES');
  const { listingId, type, title } = req.body;
  await editableListing(listingId, req.user);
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
  const listing = await editableListing(req.params.id, req.user);
  if (!Array.isArray(images) || !images.length || images.length + listing.images.length > 10) {
    throw new AppError('Choose up to ten images per listing', 400, 'INVALID_IMAGES');
  }
  const local = images.filter(image => image.publicId?.startsWith('local/'));
  const ids = local.map(image => image.publicId.slice(6));
  if (ids.length) {
    const count = await DemoImage.countDocuments({ _id: { $in: ids }, ownerId: req.user._id });
    if (count !== ids.length) throw new AppError('Image unavailable', 403, 'FORBIDDEN');
    for (const image of local) image.url = '/api/v1/uploads/demo-images/' + image.publicId.slice(6);
  }
  const saved = await Listing.findOneAndUpdate(
    { _id: listing.id, status: listing.status, 'images.9': { $exists: false },
      $expr: { $lte: [{ $size: '$images' }, 10 - images.length] } },
    { $push: { images: { $each: images } } }, { returnDocument: 'after', runValidators: true }
  );
  if (!saved) throw new AppError('Listing changed, please refresh', 409, 'INVALID_STATUS');
  if (ids.length) await DemoImage.updateMany({ _id: { $in: ids } }, { $unset: { expiresAt: 1 } });
  res.json({ success: true, listing: saved });
});
