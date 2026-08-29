import mongoose from 'mongoose';

const valuationSchema = new mongoose.Schema(
  {
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
    expertId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    estimatedLow: { type: Number, required: true },
    estimatedHigh: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    conditionReport: { type: String, required: true },
    authenticityOpinion: {
      type: String,
      enum: ['authentic', 'likely_authentic', 'uncertain', 'likely_reproduction', 'reproduction'],
      required: true,
    },
    notes: String,
    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'rejected'],
      default: 'submitted',
    },
    adminNotes: String,
  },
  { timestamps: true }
);

valuationSchema.index({ listingId: 1 });
valuationSchema.index({ expertId: 1, status: 1 });

export const Valuation = mongoose.model('Valuation', valuationSchema);
