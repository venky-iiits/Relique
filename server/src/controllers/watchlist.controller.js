import mongoose from 'mongoose';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Watchlist } from '../models/Watchlist.js';
import { Listing } from '../models/Listing.js';
import { Auction } from '../models/Auction.js';
import { AppError } from '../utils/AppError.js';

const visible = ['approved', 'in_auction', 'sold', 'unsold'];

async function target({ listingId, auctionId }) {
  if (![listingId, auctionId].filter(Boolean).length ||
      [listingId, auctionId].some(id => id != null && !mongoose.isObjectIdOrHexString(id))) {
    throw new AppError('Choose a valid listing or auction', 400, 'INVALID_TARGET');
  }
  const auction = await Auction.findOne({
    ...(auctionId ? { _id: auctionId } : { listingId }), state: { $ne: 'DRAFT' },
  }).select('listingId');
  if (auctionId && (!auction || (listingId && !auction.listingId.equals(listingId)))) {
    throw new AppError('Auction unavailable', 404, 'NOT_FOUND');
  }
  return { listingId: listingId || auction.listingId, auctionId: auction?._id };
}

export const getWatchlist = asyncHandler(async (req, res) => {
  const watchlist = await Watchlist.findOne({ userId: req.user._id });
  const saved = watchlist?.listingIds ?? [];
  const auctions = await Auction.find({
    state: { $ne: 'DRAFT' },
    $or: [{ listingId: { $in: saved } }, { _id: { $in: watchlist?.auctionIds ?? [] } }],
  }).select('listingId state startPrice currentBid startTime endTime bidCount');
  const listings = await Listing.find({
    _id: { $in: [...saved, ...auctions.map(a => a.listingId)] }, status: { $in: visible },
  }).select('title images category era estimatedValue status');
  res.json({ success: true, listings, auctions, auctionIds: auctions.map(a => a._id) });
});

export const addToWatchlist = asyncHandler(async (req, res) => {
  const { listingId } = await target(req.body || {});
  if (!await Listing.exists({ _id: listingId, status: { $in: visible } })) {
    throw new AppError('Listing unavailable', 404, 'NOT_FOUND');
  }
  // Saving the listing also tracks an auction scheduled later.
  await Watchlist.updateOne({ userId: req.user._id }, { $addToSet: { listingIds: listingId } }, { upsert: true });
  res.json({ success: true, isWatching: true });
});

export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const { listingId, auctionId } = await target(req.body || {});
  await Watchlist.updateOne({ userId: req.user._id }, {
    $pull: { listingIds: listingId, ...(auctionId && { auctionIds: auctionId }) },
  });
  res.json({ success: true, isWatching: false });
});

export const checkWatchlist = asyncHandler(async (req, res) => {
  const { listingId, auctionId } = await target({ listingId: req.params.listingId });
  const matches = [{ listingIds: listingId }];
  if (auctionId) matches.push({ auctionIds: auctionId });
  const saved = await Watchlist.exists({ userId: req.user._id, $or: matches });
  res.json({ success: true, isWatching: Boolean(saved) });
});
