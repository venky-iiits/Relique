import mongoose from 'mongoose';

// Keep binary data separate so browse and auction snapshots stay small.
const demoImageSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  contentType: { type: String, required: true },
  data: { type: Buffer, required: true, select: false },
  expiresAt: { type: Date, expires: 0 },
});

export const DemoImage = mongoose.model('DemoImage', demoImageSchema);
