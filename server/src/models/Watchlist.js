import mongoose from 'mongoose';

const watchlistSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    listingIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Listing' }],
    auctionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Auction' }],
  },
  { timestamps: true }
);

watchlistSchema.index({ userId: 1 }, { unique: true });

export const Watchlist = mongoose.model('Watchlist', watchlistSchema);
