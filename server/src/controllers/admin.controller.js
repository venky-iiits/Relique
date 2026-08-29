import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Listing } from '../models/Listing.js';
import { User } from '../models/User.js';
import { Valuation } from '../models/Valuation.js';
import { AuditLog } from '../models/AuditLog.js';
import { AppError } from '../utils/AppError.js';
import * as auctionEngine from '../services/auctionEngine.service.js';
import * as notificationService from '../services/notification.service.js';

export const getDashboard = asyncHandler(async (req, res) => {
  const [pendingListings, liveAuctions, pendingPayments, totalUsers, recentAudit] = await Promise.all([
    Listing.countDocuments({ status: { $in: ['submitted', 'pending_approval', 'expert_review'] } }),
    (await import('../models/Auction.js')).Auction.countDocuments({ state: { $in: ['LIVE', 'EXTENDED'] } }),
    (await import('../models/Order.js')).Order.countDocuments({ status: 'pending_payment' }),
    User.countDocuments(),
    AuditLog.find().sort({ createdAt: -1 }).limit(10).populate('actorId', 'email profile'),
  ]);

  res.json({
    success: true,
    stats: { pendingListings, liveAuctions, pendingPayments, totalUsers },
    recentAudit,
  });
});

export const approveListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findByIdAndUpdate(
    req.params.id,
    { status: 'approved' },
    { new: true }
  );
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');

  await notificationService.createNotification({
    userId: listing.sellerId,
    type: 'listing_approved',
    title: 'Listing approved',
    message: `Your listing "${listing.title}" has been approved.`,
    payload: { listingId: listing._id },
  });

  res.json({ success: true, listing });
});

export const rejectListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findByIdAndUpdate(
    req.params.id,
    { status: 'rejected', rejectionReason: req.body.reason },
    { new: true }
  );
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');

  await notificationService.createNotification({
    userId: listing.sellerId,
    type: 'listing_rejected',
    title: 'Listing rejected',
    message: req.body.reason || 'Your listing was rejected.',
    payload: { listingId: listing._id },
  });

  res.json({ success: true, listing });
});

export const assignExpert = asyncHandler(async (req, res) => {
  const { expertId } = req.body;
  const expert = await User.findOne({ _id: expertId, role: 'expert' });
  if (!expert) throw new AppError('Expert not found', 404, 'NOT_FOUND');

  const listing = await Listing.findByIdAndUpdate(
    req.params.id,
    { assignedExpertId: expertId, status: 'expert_review' },
    { new: true }
  );
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');

  await notificationService.createNotification({
    userId: expertId,
    type: 'expert_assigned',
    title: 'New valuation assignment',
    message: `You have been assigned to review "${listing.title}".`,
    payload: { listingId: listing._id },
  });

  res.json({ success: true, listing });
});

export const scheduleAuction = asyncHandler(async (req, res) => {
  const auction = await auctionEngine.scheduleAuction(req.params.id);
  res.json({ success: true, auction });
});

export const verifySeller = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { 'sellerVerification.status': 'verified', 'sellerVerification.verifiedAt': new Date() },
    { new: true }
  );
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  res.json({ success: true, user: user.toSafeJSON() });
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const logs = await AuditLog.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('actorId', 'email profile');
  res.json({ success: true, logs });
});

export const approveValuation = asyncHandler(async (req, res) => {
  const valuation = await Valuation.findByIdAndUpdate(
    req.params.id,
    { status: 'approved', adminNotes: req.body.notes },
    { new: true }
  );
  if (!valuation) throw new AppError('Valuation not found', 404, 'NOT_FOUND');

  await Listing.findByIdAndUpdate(valuation.listingId, {
    status: 'pending_approval',
    estimatedValue: { low: valuation.estimatedLow, high: valuation.estimatedHigh },
  });

  res.json({ success: true, valuation });
});

export const createAuctionValidation = [
  body('listingId').notEmpty(),
  body('startPrice').isFloat({ min: 0 }),
  body('minIncrement').isFloat({ min: 1 }),
  body('startTime').isISO8601(),
  body('endTime').isISO8601(),
];

export const createAuction = asyncHandler(async (req, res) => {
  const auction = await auctionEngine.createDraftAuction({
    ...req.body,
    requesterId: req.user._id,
    isAdmin: true,
  });
  res.status(201).json({ success: true, auction });
});
