import { asyncHandler } from '../utils/asyncHandler.js';
import { Watchlist } from '../models/Watchlist.js';
import { Listing } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';

export const getWatchlist = asyncHandler(async (req, res) => {
  const watchlist = await Watchlist.findOne({ userId: req.user._id });
  if (!watchlist) return res.json({ success: true, listings: [], auctionIds: [] });

  const listings = await Listing.find({ _id: { $in: watchlist.listingIds } });
  res.json({ success: true, listings, auctionIds: watchlist.auctionIds });
});

export const addToWatchlist = asyncHandler(async (req, res) => {
  const { listingId, auctionId } = req.body;
  const update = {};
  if (listingId) update.$addToSet = { ...(update.$addToSet || {}), listingIds: listingId };
  if (auctionId) update.$addToSet = { ...(update.$addToSet || {}), auctionIds: auctionId };

  const watchlist = await Watchlist.findOneAndUpdate(
    { userId: req.user._id },
    update,
    { upsert: true, new: true }
  );
  res.json({ success: true, watchlist });
});

export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const { listingId, auctionId } = req.body;
  const update = {};
  if (listingId) update.$pull = { listingIds: listingId };
  if (auctionId) update.$pull = { auctionIds: auctionId };

  const watchlist = await Watchlist.findOneAndUpdate({ userId: req.user._id }, update, { new: true });
  res.json({ success: true, watchlist });
});

export const checkWatchlist = asyncHandler(async (req, res) => {
  const watchlist = await Watchlist.findOne({ userId: req.user._id });
  const isWatching = watchlist?.listingIds?.some((id) => id.toString() === req.params.listingId);
  res.json({ success: true, isWatching: Boolean(isWatching) });
});
