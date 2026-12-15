import mongoose from 'mongoose';
import { AUCTION_STATES } from '../utils/auctionStates.js';

const auctionSchema = new mongoose.Schema(
  {
    listingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
      unique: true,
    },
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    state: {
      type: String,
      enum: AUCTION_STATES,
      default: 'DRAFT',
    },
    startPrice: { type: Number, required: true, min: 0 },
    reservePrice: { type: Number, min: 0 },
    minIncrement: { type: Number, required: true, min: 1, default: 10 },
    currentBid: { type: Number, default: 0 },
    currentBidderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    bidCount: { type: Number, default: 0 },
    winnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    winningBid: Number,
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    originalEndTime: Date,
    extensionCount: { type: Number, default: 0 },
    syncPending: Boolean,
    // One durable event per auction, cleared only after history and alerts are persisted.
    leaderLimit: { type: Number, select: false },
    pendingBid: {
      type: new mongoose.Schema({
        bidderId: mongoose.Schema.Types.ObjectId,
        previousBidderId: mongoose.Schema.Types.ObjectId,
        amount: Number,
        requestId: String,
        submittedAmount: Number,
        proxy: Boolean,
        automatic: Boolean,
        placedAt: Date,
        auctionVersion: Number,
      }),
      default: undefined,
    },
    version: { type: Number, default: 0 },
    reserveMet: { type: Boolean, default: false },
    // ADVANCED extension fields
    advancedFeatures: {
      antiSnipingEnabled: { type: Boolean, default: true },
      antiSnipingExtensionMinutes: { type: Number, default: 2 },
      proxyBiddingEnabled: { type: Boolean, default: true },
      liveRoomEnabled: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

auctionSchema.set('toJSON', { transform(_doc, data) {
  data.hasReserve = data.reservePrice > 0;
  delete data.reservePrice;
  delete data.pendingBid;
  delete data.leaderLimit;
  return data;
} });

auctionSchema.index({ state: 1, endTime: 1 });
auctionSchema.index({ state: 1, startTime: 1 });
auctionSchema.index({ 'pendingBid._id': 1 }, { sparse: true });
auctionSchema.index({ syncPending: 1 }, { sparse: true });


auctionSchema.methods.getMinNextBid = function getMinNextBid() {
  if (!this.currentBid) return this.startPrice;
  return (Math.round(this.currentBid * 100) + Math.round(this.minIncrement * 100)) / 100;
};

export const Auction = mongoose.model('Auction', auctionSchema);
