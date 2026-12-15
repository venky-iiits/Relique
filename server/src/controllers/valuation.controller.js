import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Valuation } from '../models/Valuation.js';
import { Listing } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';
import * as notificationService from '../services/notification.service.js';

export const getAssignments = asyncHandler(async (req, res) => {
  const listings = await Listing.find({
    assignedExpertId: req.user._id,
    status: 'expert_review',
  }).sort({ updatedAt: -1 });
  res.json({ success: true, listings });
});

export const submitValuation = asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.body.listingId);
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  if (listing.assignedExpertId?.toString() !== req.user._id.toString()) {
    throw new AppError('Not assigned to this listing', 403, 'FORBIDDEN');
  }

  if (listing.status !== 'expert_review') throw new AppError('Review closed', 409, 'INVALID_STATUS');
  const valuation = await Valuation.create({
    ...req.body,
    expertId: req.user._id,
    status: 'submitted',
  });

  listing.status = 'pending_approval';
  listing.estimatedValue = { low: req.body.estimatedLow, high: req.body.estimatedHigh };
  await listing.save();

  await notificationService.createNotification({
    userId: listing.sellerId,
    type: 'valuation_submitted',
    title: 'Expert valuation submitted',
    message: `An expert valuation has been submitted for "${listing.title}".`,
    payload: { listingId: listing._id, valuationId: valuation._id },
  });

  res.status(201).json({ success: true, valuation });
});

export const getValuation = asyncHandler(async (req, res) => {
  const valuation = await Valuation.findOne({ listingId: req.params.listingId })
    .populate('expertId', 'profile email');
  res.json({ success: true, valuation });
});

export const valuationValidation = [
  body('listingId').notEmpty(),
  body('estimatedLow').isFloat({ min: 0 }),
  body('estimatedHigh').isFloat({ min: 0 }),
  body('conditionReport').notEmpty(),
  body('authenticityOpinion').notEmpty(),
];
