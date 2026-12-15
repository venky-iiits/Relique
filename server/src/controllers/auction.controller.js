import { body } from 'express-validator';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Auction } from '../models/Auction.js';
import { AppError } from '../utils/AppError.js';
import * as auctionEngine from '../services/auctionEngine.service.js';

export const getAuction = asyncHandler(async (req, res) => {
  const snapshot = await auctionEngine.getAuctionSnapshot(req.params.id);
  res.json({ success: true, ...snapshot });
});

export const getAuctions = asyncHandler(async (req, res) => {
  const { state, page = 1, limit = 12 } = req.query;
  const filter = { state: { $ne: 'DRAFT' } };
  if (req.query.listingId) filter.listingId = req.query.listingId;
  if (state === 'live') filter.state = { $in: ['LIVE', 'EXTENDED'] };
  else if (state === 'upcoming') filter.state = 'SCHEDULED';
  else if (state === 'ended') filter.state = { $in: ['ENDED', 'SOLD', 'UNSOLD', 'PAYMENT_PENDING', 'PAID', 'FULFILLMENT', 'COMPLETED'] };
  else if (state) filter.state = { $eq: String(state), $ne: 'DRAFT' };

  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const [auctions, total] = await Promise.all([
    Auction.find(filter)
      .populate('listingId', 'title images category era')
      .sort({ startTime: state === 'upcoming' ? 1 : -1 })
      .skip(skip)
      .limit(parseInt(limit, 10)),
    Auction.countDocuments(filter),
  ]);

  res.json({ success: true, auctions, pagination: { page: parseInt(page, 10), limit: parseInt(limit, 10), total } });
});

export const placeBid = asyncHandler(async (req, res) => {
  const result = await auctionEngine.placeBid({
    auctionId: req.params.id,
    bidderId: req.user._id,
    amount: req.body.amount,
    proxy: req.body.proxy,
    requestId: req.body.requestId,
  });
  res.status(201).json({ success: true, ...result });
});

export const myLimit = asyncHandler(async (req, res) => {
  const auction = await Auction.findOne({ _id: req.params.id, currentBidderId: req.user._id,
    state: { $in: ['LIVE', 'EXTENDED'] } }).select('leaderLimit');
  res.set('Cache-Control', 'no-store').json({ limit: auction?.leaderLimit ?? null });
});

export const raiseLimit = asyncHandler(async (req, res) => {
  const limit = await auctionEngine.raiseLimit(req.params.id, req.user._id, req.body?.amount);
  res.set('Cache-Control', 'no-store').json({ limit });
});

export const getBidHistory = asyncHandler(async (req, res) => {
  const bids = await auctionEngine.getBidHistory(req.params.id);
  res.json({ success: true, bids });
});

export const bidValidation = [
  body('amount').isFloat({ min: 0 }).withMessage('Valid bid amount required'),
];
