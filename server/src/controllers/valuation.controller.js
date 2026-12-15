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
  const low = Number(req.body.estimatedLow);
  const high = Number(req.body.estimatedHigh);
  if (!validPrice(low) || !validPrice(high) || high < low) {
    throw new AppError('Enter a positive, ordered estimate in USD', 400, 'INVALID_RANGE');
  }
  const valuation = await Valuation.create({
    listingId: listing.id, expertId: req.user._id, estimatedLow: low, estimatedHigh: high,
    conditionReport: req.body.conditionReport, authenticityOpinion: req.body.authenticityOpinion,
    notes: req.body.notes, status: 'submitted',
  });
  const updated = await Listing.findOneAndUpdate(
    { _id: listing.id, status: 'expert_review', assignedExpertId: req.user._id },
    { status: 'seller_review', estimatedValue: { low, high, currency: 'USD' },
      terms: [{ action: 'offer', actorId: req.user._id, valuationId: valuation.id,
        startPrice: Math.ceil(low * 50) / 100, reservePrice: low }] }
  );
  if (!updated) {
    await valuation.deleteOne();
    throw new AppError('Review closed', 409, 'INVALID_STATUS');
  }

  await notificationService.createNotification({
    userId: listing.sellerId,
    type: 'valuation_submitted',
    title: 'Expert valuation submitted',
    message: `Review the proposed prices for "${listing.title}" in your seller dashboard.`,
    payload: { listingId: listing._id, valuationId: valuation._id },
  });

  res.status(201).json({ success: true, valuation });
});

export const getValuation = asyncHandler(async (req, res) => {
  const valuation = await Valuation.findOne({ listingId: req.params.listingId })
    .sort({ createdAt: -1 }).populate('expertId', 'profile email');
  res.json({ success: true, valuation });
});

export const valuationValidation = [
  body('listingId').notEmpty(),
  body('estimatedLow').isFloat({ min: 0 }),
  body('estimatedHigh').isFloat({ min: 0 }),
  body('conditionReport').notEmpty(),
  body('authenticityOpinion').notEmpty(),
];

function validPrice(value) {
  return typeof value === 'number' && value > 0 && Number.isSafeInteger(Math.round(value * 100))
    && Math.round(value * 100) / 100 === value;
}

export const respondToTerms = asyncHandler(async (req, res) => {
  const { action, revision, startPrice, reservePrice, note = '' } = req.body;
  const admin = req.user.role === 'admin';
  const allowed = admin ? ['offer'] : ['accept', 'request', 'withdraw'];
  if (!allowed.includes(action)) throw new AppError('Action unavailable', 403, 'FORBIDDEN');
  const filter = { _id: req.params.id };
  if (!admin) filter.sellerId = req.user._id;
  const listing = await Listing.findOne(filter).select('+terms');
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  const current = listing.terms?.[0];
  const expected = admin ? 'negotiating' : 'seller_review';
  const conflict = () => new AppError('Terms changed. Refresh the dashboard.', 409, 'STALE_TERMS');
  if (!current || current.id !== revision || (listing.status !== expected &&
      !(action === 'withdraw' && listing.status === 'negotiating'))) throw conflict();

  const proposing = action === 'offer' || action === 'request';
  if (proposing && (!validPrice(startPrice) || !validPrice(reservePrice) || startPrice > reservePrice)) {
    throw new AppError('Enter positive prices with opening bid at or below reserve', 400, 'INVALID_PRICES');
  }
  if (typeof note !== 'string' || note.length > 500) throw new AppError('Limit notes to 500 characters', 400, 'INVALID_NOTE');
  const entry = {
    action, actorId: req.user._id, valuationId: current.valuationId, note: note.trim(),
    startPrice: proposing ? startPrice : current.startPrice,
    reservePrice: proposing ? reservePrice : current.reservePrice,
  };
  const status = { offer: 'seller_review', request: 'negotiating', accept: 'pending_approval', withdraw: 'withdrawn' }[action];
  const saved = await Listing.findOneAndUpdate(
    { ...filter, status: listing.status, 'terms.0._id': current._id },
    { $set: { status }, $push: { terms: { $each: [entry], $position: 0 } } },
    { new: true, runValidators: true }
  );
  if (!saved) throw conflict();
  if (admin) await notificationService.createNotification({
    userId: listing.sellerId, type: 'system', title: 'Updated auction terms',
    message: `Review the new offer for "${listing.title}" in your seller dashboard.`,
    payload: { listingId: listing.id },
  });
  res.json({ success: true, status });
});
