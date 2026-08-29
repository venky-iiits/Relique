import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
    type: {
      type: String,
      enum: ['certificate', 'appraisal', 'photo', 'receipt', 'provenance', 'other'],
      default: 'other',
    },
    title: { type: String, required: true },
    url: { type: String, required: true },
    publicId: String,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    mimeType: String,
    size: Number,
  },
  { timestamps: true }
);

documentSchema.index({ listingId: 1 });

export const Document = mongoose.model('Document', documentSchema);
