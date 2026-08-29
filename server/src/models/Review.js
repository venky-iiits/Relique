import mongoose from 'mongoose';

// ADVANCED — schema stub only, not implemented in MVP UI
const reviewSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    revieweeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: String,
  },
  { timestamps: true }
);

reviewSchema.index({ revieweeId: 1 });

export const Review = mongoose.model('Review', reviewSchema);
