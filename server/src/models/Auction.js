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
    syncPending: Boolean,
    version: { type: Number, default: 0 },
    reserveMet: { type: Boolean, default: false },
    // ADVANCED extension fields
    advancedFeatures: {
      antiSnipingEnabled: { type: Boolean, default: false },
      antiSnipingExtensionMinutes: { type: Number, default: 2 },
      proxyBiddingEnabled: { type: Boolean, default: false },
      liveRoomEnabled: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

auctionSchema.set('toJSON', { transform(_doc, data) {
  data.hasReserve = data.reservePrice > 0;
  delete data.reservePrice;
  return data;
} });

auctionSchema.index({ state: 1, endTime: 1 });
auctionSchema.index({ state: 1, startTime: 1 });
auctionSchema.index({ syncPending: 1 }, { sparse: true });


auctionSchema.methods.getMinNextBid = function getMinNextBid() {
  const base = this.currentBid > 0 ? this.currentBid : this.startPrice;
  return this.currentBid > 0 ? base + this.minIncrement : this.startPrice;
};

export const Auction = mongoose.model('Auction', auctionSchema);
