import mongoose from 'mongoose';

const bidSchema = new mongoose.Schema(
  {
    auctionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Auction', required: true },
    bidderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0 },
    isWinning: { type: Boolean, default: false },
    placedAt: { type: Date, default: Date.now },
    requestId: { type: String, select: false },
    auctionVersion: { type: Number, default: 0 },
    automatic: Boolean,
    submittedAmount: { type: Number, select: false },
    proxy: { type: Boolean, select: false },
    proxyMaxAmount: { type: Number, select: false },
  },
  { timestamps: true }
);

bidSchema.set('toJSON', { transform(_doc, data) {
  for (const key of ['submittedAmount', 'requestId', 'proxy', 'proxyMaxAmount']) delete data[key];
  return data;
} });

bidSchema.index({ auctionId: 1, requestId: 1 });
bidSchema.index({ auctionId: 1, placedAt: -1 });
bidSchema.index({ auctionId: 1, amount: -1 });
bidSchema.index({ bidderId: 1 });
bidSchema.index({ auctionId: 1, bidderId: 1, requestId: 1 }, {
  unique: true, partialFilterExpression: { requestId: { $type: 'string' } },
});

export const Bid = mongoose.model('Bid', bidSchema);
