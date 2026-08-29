import mongoose from 'mongoose';

const shippingRecordSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    carrier: { type: String, required: true },
    trackingNumber: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'shipped', 'in_transit', 'delivered', 'returned'],
      default: 'pending',
    },
    shippedAt: Date,
    deliveredAt: Date,
    notes: String,
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

shippingRecordSchema.index({ orderId: 1 }, { unique: true });
shippingRecordSchema.index({ trackingNumber: 1 });

export const ShippingRecord = mongoose.model('ShippingRecord', shippingRecordSchema);
