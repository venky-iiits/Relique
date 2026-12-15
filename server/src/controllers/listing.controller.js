import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Listing } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';

const editableFields = (body) => Object.fromEntries(
  ['title','description','category','era','origin','condition','dimensions','tags']
    .filter(key => Object.hasOwn(body, key)).map(key => [key, body[key]])
);

export const createListing = asyncHandler(async (req, res) => {
  const listing = await Listing.create({ ...editableFields(req.body), sellerId: req.user._id });
  res.status(201).json({ success: true, listing });
});

export const relist = asyncHandler(async (req, res) => {
  const source = await Listing.findOne({ _id: req.params.id, sellerId: req.user._id, status: 'unsold' });
  if (!source) throw new AppError('Only your unsold items can be relisted', 409, 'NOT_RELISTABLE');
  const fields = editableFields(source.toObject());
  // A successor gets a new review and auction. The original lot stays intact.
  const listing = await Listing.findOneAndUpdate({ relistedFrom: source._id }, {
    $setOnInsert: { ...fields, sellerId: source.sellerId, images: source.images, status: 'draft' },
  }, { upsert: true, returnDocument: 'after', runValidators: true });
  res.json({ success: true, listing });
});

export const updateListing = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, status: { $in: ['draft','rejected'] } };
  if (req.user.role !== 'admin') filter.sellerId = req.user._id;
  const listing = await Listing.findOneAndUpdate(filter, { $set: editableFields(req.body) },
    { returnDocument: 'after', runValidators: true });
  if (!listing) throw new AppError('Listing unavailable for editing', 409, 'INVALID_STATUS');
  res.json({ success: true, listing });
});

const publicStates = ['approved', 'in_auction', 'sold', 'unsold'];

export const getListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.params.id)
    .populate('sellerId', 'profile.firstName profile.lastName sellerVerification.status')
    .populate('assignedExpertId', 'profile email')
    .populate('documents');
  const reviewer = req.user && (req.user.role === 'admin' || listing?.sellerId?.id === req.user.id ||
    listing?.assignedExpertId?.id === req.user.id);
  if (!listing || (!publicStates.includes(listing.status) && !reviewer)) {
    throw new AppError('Listing not found', 404, 'NOT_FOUND');
  }
  res.json({ success: true, listing });
});

export const getListings = asyncHandler(async (req, res) => {
  const { q, category, era, status, minPrice, maxPrice, sort, page = 1, limit = 12 } = req.query;
  const filter = {};

  if (category) filter.category = category;
  if (era) filter.era = new RegExp(era, 'i');
  if (status && !publicStates.includes(status)) throw new AppError('Invalid public status', 400, 'INVALID_STATUS');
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
  const listings = await Listing.find({ sellerId: req.user._id }).select('+terms').sort({ createdAt: -1 });
  res.json({ success: true, listings });
});

export const submitListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findOneAndUpdate({
    _id: req.params.id, sellerId: req.user._id, status: { $in: ['draft','rejected'] },
  }, {
    $set: { status: 'submitted' },
    $unset: { rejectionReason: 1, assignedExpertId: 1, terms: 1, estimatedValue: 1 },
  }, { returnDocument: 'after' });
  if (!listing) throw new AppError('Listing unavailable for submission', 409, 'INVALID_STATUS');
  res.json({ success: true, listing });
});

export const listingValidation = [
  body('title').trim().notEmpty().withMessage('Title required'),
  body('description').trim().notEmpty().withMessage('Description required'),
  body('category').notEmpty().withMessage('Category required'),
];
