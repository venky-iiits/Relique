import mongoose from 'mongoose';
import { LISTING_STATUSES } from '../utils/constants.js';

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: String,
    caption: String,
    isPrimary: { type: Boolean, default: false },
  },
  { _id: true }
);

const listingSchema = new mongoose.Schema(
  {
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['painting', 'sculpture', 'furniture', 'ceramics', 'jewelry', 'manuscript', 'other'],
      required: true,
    },
    era: { type: String, trim: true },
    origin: { type: String, trim: true },
    condition: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'restored', 'damaged'],
      default: 'good',
    },
    dimensions: {
      height: Number,
      width: Number,
      depth: Number,
      unit: { type: String, default: 'cm' },
    },
    images: [imageSchema],
    documents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }],
    status: {
      type: String,
      enum: LISTING_STATUSES,
      default: 'draft',
    },
    assignedExpertId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: String,
    relistedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', unique: true, sparse: true },
    // Newest first. Only the seller and admin dashboards request this field.
    terms: {
      select: false,
      default: undefined,
      type: [{
        action: { type: String, enum: ['offer', 'request', 'accept', 'withdraw'] },
        actorId: mongoose.Schema.Types.ObjectId,
        valuationId: mongoose.Schema.Types.ObjectId,
        startPrice: Number,
        reservePrice: Number,
        note: String,
        at: { type: Date, default: Date.now },
      }],
    },
    estimatedValue: {
      low: Number,
      high: Number,
      currency: { type: String, default: 'USD' },
    },
    tags: [String],
    // ADVANCED extension fields
    artistProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'ArtistProfile' },
    advancedFeatures: {
      proxyBiddingEnabled: { type: Boolean, default: false },
      antiSnipingEnabled: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

listingSchema.index({ status: 1, category: 1, createdAt: -1 });
listingSchema.index({ sellerId: 1 });
listingSchema.index({ title: 'text', description: 'text', tags: 'text' });

export const Listing = mongoose.model('Listing', listingSchema);
