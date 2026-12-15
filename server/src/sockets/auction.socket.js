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
      socket.expiresAt = decoded.exp * 1000;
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

    socket.on('bid:place', async (payload, ack) => {
      const { auctionId, amount, requestId, proxy } = payload || {};
      const respond = (ok, data) => {
        if (typeof ack === 'function') ack({ ok, ...data });
        else socket.emit(ok ? 'bid:accepted' : 'bid:rejected', data);
      };
      try {
        if (Date.now() >= socket.expiresAt) throw new AppError('Session expired', 401, 'TOKEN_EXPIRED');
        const eligible = await User.exists({ _id: socket.user._id, isActive: true, role: { $in: ['buyer', 'seller'] } });
        if (!eligible) throw new AppError('Bidding unavailable for this account', 403, 'FORBIDDEN');
        const result = await auctionEngine.placeBid({ auctionId, bidderId: socket.user._id, amount, requestId, proxy });
        respond(true, result);
      } catch (err) {
        respond(false, { auctionId, reason: err.isOperational ? err.message : 'Could not confirm bid. Refresh to check.',
          code: err.isOperational ? err.code : 'BID_UNCONFIRMED' });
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
      const liveAuctions = await Auction.find({ state: { $in: ['LIVE', 'EXTENDED'] } }).select('_id endTime version');
      const serverNow = new Date().toISOString();
      for (const auction of liveAuctions) {
        io.to(`auction:${auction._id}`).emit('auction:countdown', {
          auctionId: auction._id,
          version: auction.version,
          endsAt: auction.endTime.toISOString(),
          serverNow,
        });
      }
    } catch (err) {
      console.error('Countdown broadcast error:', err.message);
    }
  }, 1000);
}
