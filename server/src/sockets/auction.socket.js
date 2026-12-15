import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import * as auctionEngine from '../services/auctionEngine.service.js';
import { AppError } from '../utils/AppError.js';

export function registerAuctionSockets(io) {
  auctionEngine.setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) return next(new Error('Authentication required'));

      const decoded = jwt.verify(token, env.jwt.accessSecret);
      const user = await User.findById(decoded.userId);
      if (!user?.isActive) return next(new Error('Invalid user'));

      socket.user = user;
      socket.join(`user:${user._id}`);
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('auction:join', async ({ auctionId }) => {
      try {
        socket.join(`auction:${auctionId}`);
        const snapshot = await auctionEngine.getAuctionSnapshot(auctionId);
        socket.emit('auction:state', snapshot);
      } catch (err) {
        socket.emit('bid:rejected', { reason: err.message, code: err.code || 'ERROR' });
      }
    });

    socket.on('auction:leave', ({ auctionId }) => {
      socket.leave(`auction:${auctionId}`);
    });

    socket.on('bid:place', async ({ auctionId, amount }) => {
      try {
        if (!['buyer', 'seller'].includes(socket.user.role)) {
          throw new AppError('Only buyers can bid', 403, 'FORBIDDEN');
        }
        const result = await auctionEngine.placeBid({
          auctionId,
          bidderId: socket.user._id,
          amount: parseFloat(amount),
        });
        socket.emit('bid:accepted', result);
      } catch (err) {
        socket.emit('bid:rejected', { reason: err.message, code: err.code || 'BID_REJECTED' });
      }
    });

    socket.on('auction:subscribe_countdown', ({ auctionId }) => {
      socket.join(`auction:${auctionId}`);
    });
  });
}

export function startCountdownBroadcast(io) {
  setInterval(async () => {
    try {
      const { Auction } = await import('../models/Auction.js');
      const liveAuctions = await Auction.find({ state: { $in: ['LIVE', 'EXTENDED'] } }).select('_id endTime');
      const serverNow = new Date().toISOString();
      for (const auction of liveAuctions) {
        io.to(`auction:${auction._id}`).emit('auction:countdown', {
          auctionId: auction._id,
          endsAt: auction.endTime.toISOString(),
          serverNow,
        });
      }
    } catch (err) {
      console.error('Countdown broadcast error:', err.message);
    }
  }, 1000);
}
