import mongoose from 'mongoose';

const provenanceEventSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    owner: { type: String, required: true },
    source: String,
    location: String,
    description: String,
    documentRefs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }],
    verified: { type: Boolean, default: false },
  },
  { _id: true }
);

const provenanceRecordSchema = new mongoose.Schema(
  {
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, unique: true },
    events: [provenanceEventSchema],
    summary: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

provenanceRecordSchema.index({ listingId: 1 }, { unique: true });
provenanceRecordSchema.index({ 'events.date': 1 });

export const ProvenanceRecord = mongoose.model('ProvenanceRecord', provenanceRecordSchema);
