import { AppError } from '../utils/AppError.js';

export const authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  if (!roles.includes(req.user.role)) {
    return next(new AppError('Insufficient permissions', 403, 'FORBIDDEN'));
  }
  next();
};

export const requireVerifiedSeller = (req, res, next) => {
  if (req.user.role === 'admin') return next();
  if (req.user.role !== 'seller') {
    return next(new AppError('Seller role required', 403, 'FORBIDDEN'));
  }
  if (req.user.sellerVerification?.status !== 'verified') {
    return next(new AppError('Seller verification required', 403, 'SELLER_NOT_VERIFIED'));
  }
  next();
};
