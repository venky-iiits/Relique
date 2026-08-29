import mongoose from 'mongoose';

// ADVANCED — schema stub only, not implemented in MVP UI
const artistProfileSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    birthYear: Number,
    deathYear: Number,
    nationality: String,
    biography: String,
    movement: String,
    image: String,
    listingIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Listing' }],
  },
  { timestamps: true }
);

artistProfileSchema.index({ name: 'text' });

export const ArtistProfile = mongoose.model('ArtistProfile', artistProfileSchema);
