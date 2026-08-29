import { asyncHandler } from '../utils/asyncHandler.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user.toSafeJSON() });
});

export const updateMe = asyncHandler(async (req, res) => {
  const allowed = ['profile'];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key]) updates[key] = { ...req.user.profile?.toObject?.() || req.user.profile, ...req.body[key] };
  }
  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
  res.json({ success: true, user: user.toSafeJSON() });
});

export const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('email role profile createdAt sellerVerification.status');
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  res.json({ success: true, user: user.toSafeJSON() });
});

export const requestSellerVerification = asyncHandler(async (req, res) => {
  if (req.user.role !== 'seller') throw new AppError('Seller role required', 403, 'FORBIDDEN');
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { 'sellerVerification.status': 'pending' },
    { new: true }
  );
  res.json({ success: true, user: user.toSafeJSON() });
});
