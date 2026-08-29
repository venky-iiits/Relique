import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

function signAccessToken(userId) {
  return jwt.sign({ userId }, env.jwt.accessSecret, { expiresIn: env.jwt.accessExpires });
}

function signRefreshToken(userId) {
  return jwt.sign({ userId }, env.jwt.refreshSecret, { expiresIn: env.jwt.refreshExpires });
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function registerUser({ email, password, role, profile }) {
  const existing = await User.findOne({ email });
  if (existing) throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');

  const allowedRoles = ['buyer', 'seller'];
  const userRole = allowedRoles.includes(role) ? role : 'buyer';

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    email,
    passwordHash,
    role: userRole,
    profile: profile || {},
    sellerVerification: userRole === 'seller' ? { status: 'pending' } : { status: 'none' },
  });

  const accessToken = signAccessToken(user._id);
  const refreshToken = signRefreshToken(user._id);
  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  return { user, accessToken, refreshToken };
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash +refreshTokenHash');
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }
  if (!user.isActive) throw new AppError('Account is deactivated', 403, 'ACCOUNT_INACTIVE');

  const accessToken = signAccessToken(user._id);
  const refreshToken = signRefreshToken(user._id);
  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  return { user, accessToken, refreshToken };
}

export async function refreshAccessToken(refreshToken) {
  if (!refreshToken) throw new AppError('Refresh token required', 401, 'UNAUTHORIZED');

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwt.refreshSecret);
  } catch {
    throw new AppError('Invalid refresh token', 401, 'UNAUTHORIZED');
  }

  const user = await User.findById(decoded.userId).select('+refreshTokenHash');
  if (!user || user.refreshTokenHash !== hashToken(refreshToken)) {
    throw new AppError('Invalid refresh token', 401, 'UNAUTHORIZED');
  }

  const accessToken = signAccessToken(user._id);
  const newRefreshToken = signRefreshToken(user._id);
  user.refreshTokenHash = hashToken(newRefreshToken);
  await user.save();

  return { user, accessToken, refreshToken: newRefreshToken };
}

export async function logoutUser(userId) {
  await User.findByIdAndUpdate(userId, { refreshTokenHash: null });
}

export function verifySocketToken(token) {
  if (!token) throw new AppError('Socket authentication required', 401, 'UNAUTHORIZED');
  const decoded = jwt.verify(token, env.jwt.accessSecret);
  return decoded.userId;
}

export { signAccessToken };
