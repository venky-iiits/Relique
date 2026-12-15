import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Listing } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';

export const createListing = asyncHandler(async (req, res) => {
  const listing = await Listing.create({ ...req.body, sellerId: req.user._id });
  res.status(201).json({ success: true, listing });
});

export const updateListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  if (listing.sellerId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }
  Object.assign(listing, req.body);
  await listing.save();
  res.json({ success: true, listing });
});

export const getListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.params.id)
    .populate('sellerId', 'profile email sellerVerification')
    .populate('assignedExpertId', 'profile email')
    .populate('documents');
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  res.json({ success: true, listing });
});

export const getListings = asyncHandler(async (req, res) => {
  const { q, category, era, status, minPrice, maxPrice, sort, page = 1, limit = 12 } = req.query;
  const filter = {};

  if (category) filter.category = category;
  if (era) filter.era = new RegExp(era, 'i');
  if (status) filter.status = status;
  else filter.status = { $in: ['approved', 'in_auction', 'sold'] };

  if (q) filter.$text = { $search: q };

  if (minPrice || maxPrice) {
    filter['estimatedValue.low'] = {};
    if (minPrice) filter['estimatedValue.low'].$gte = Number(minPrice);
    if (maxPrice) filter['estimatedValue.low'].$lte = Number(maxPrice);
  }

  let sortOption = { createdAt: -1 };
  if (sort === 'price_asc') sortOption = { 'estimatedValue.low': 1 };
  if (sort === 'price_desc') sortOption = { 'estimatedValue.low': -1 };
  if (sort === 'newest') sortOption = { createdAt: -1 };

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const [listings, total] = await Promise.all([
    Listing.find(filter).sort(sortOption).skip(skip).limit(parseInt(limit, 10)),
    Listing.countDocuments(filter),
  ]);

  res.json({ success: true, listings, pagination: { page: parseInt(page, 10), limit: parseInt(limit, 10), total } });
});

export const getMyListings = asyncHandler(async (req, res) => {
  const listings = await Listing.find({ sellerId: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, listings });
});

export const submitListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  if (listing.sellerId.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }
  listing.status = 'submitted';
  await listing.save();
  res.json({ success: true, listing });
});

export const listingValidation = [
  body('title').trim().notEmpty().withMessage('Title required'),
  body('description').trim().notEmpty().withMessage('Description required'),
  body('category').notEmpty().withMessage('Category required'),
];
