import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Auction } from '../models/Auction.js';
import { Listing } from '../models/Listing.js';
import { User } from '../models/User.js';
import { Valuation } from '../models/Valuation.js';
import { AuditLog } from '../models/AuditLog.js';
import { AppError } from '../utils/AppError.js';
import * as auctionEngine from '../services/auctionEngine.service.js';
import * as notificationService from '../services/notification.service.js';

export const getDashboard = asyncHandler(async (req, res) => {
  const [pendingListings, liveAuctions, pendingPayments, totalUsers, recentAudit] = await Promise.all([
    Listing.countDocuments({ status: { $in: ['submitted', 'pending_approval', 'expert_review', 'seller_review', 'negotiating'] } }),
    Auction.countDocuments({ state: { $in: ['LIVE', 'EXTENDED'] } }),
    (await import('../models/Order.js')).Order.countDocuments({ status: 'pending_payment' }),
    User.countDocuments(),
    AuditLog.find().sort({ createdAt: -1 }).limit(10).populate('actorId', 'email profile'),
  ]);

  res.json({
    success: true,
    stats: { pendingListings, liveAuctions, pendingPayments, totalUsers },
    recentAudit,
    applicants: await User.find({ role: { $in: ['buyer','seller'] }, isActive: true, 'sellerVerification.status': 'pending' }).select('email profile.firstName profile.lastName'),
    experts: await User.find({ role: 'expert', isActive: true }).select('email profile.firstName profile.lastName'),
    schedule: await Auction.find({ state: { $in: ['DRAFT', 'SCHEDULED', 'LIVE', 'EXTENDED'] } })
      .select('listingId startTime endTime state minIncrement version advancedFeatures extensionCount').populate('listingId', 'title').sort({ startTime: 1 }),
    approved: await Listing.find({ status: 'approved', 'terms.0.action': 'accept' }).select('title terms'),
    reviews: await Listing.find({ $or: [{ status: { $in: ['submitted','expert_review','pending_approval','seller_review','negotiating'] } }, { status: 'approved', 'terms.0': { $exists: false } }] }).select('title category status estimatedValue terms').sort({ updatedAt: 1 }),
  });
});

export const approveListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findOneAndUpdate(
    { _id: req.params.id, status: 'pending_approval', 'terms.0.action': 'accept' },
    { status: 'approved' },
    { new: true }
  );
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');

  const accepted = await Listing.findById(listing.id).select('terms');
  await Valuation.updateOne({ _id: accepted.terms[0].valuationId }, { status: 'approved' });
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
  const listing = await Listing.findOneAndUpdate(
    { _id: req.params.id, status: { $in: ['submitted','pending_approval'] } },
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
  const expert = await User.findOne({ _id: expertId, role: 'expert', isActive: true });
  if (!expert) throw new AppError('Expert not found', 404, 'NOT_FOUND');

  const listing = await Listing.findOneAndUpdate(
    { _id: req.params.id, $or: [{ status: 'submitted' }, { status: { $in: ['pending_approval','approved'] }, 'terms.0': { $exists: false } }] },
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
  const auction = await auctionEngine.scheduleAuction(req.params.id, req.body || {});
  res.json({ success: true, auction });
});

export const verifySeller = asyncHandler(async (req, res) => {
  const reject = req.body?.decision === 'reject';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reject && !reason) throw new AppError('Please provide a reason', 400, 'REASON_REQUIRED');
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: { $in: ['buyer','seller'] }, isActive: true, 'sellerVerification.status': 'pending' },
    reject ? { 'sellerVerification.status': 'rejected', 'sellerVerification.notes': reason }
      : { role: 'seller', 'sellerVerification.status': 'verified', 'sellerVerification.verifiedAt': new Date() },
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

export const createAuctionValidation = [
  body('listingId').isMongoId(),
  body('proxyBiddingEnabled').optional().isBoolean({ strict: true }),
  body('antiSnipingEnabled').optional().isBoolean({ strict: true }),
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
