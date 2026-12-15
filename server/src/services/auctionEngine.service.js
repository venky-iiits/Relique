import { Auction } from '../models/Auction.js';
import { Bid } from '../models/Bid.js';
import { Listing } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';
import { BIDDABLE_STATES } from '../utils/auctionStates.js';
import * as notificationService from './notification.service.js';
import * as orderService from './order.service.js';

let ioInstance = null;

export function setSocketIO(io) {
  ioInstance = io;
}

export function getSocketIO() {
  return ioInstance;
}

function emitToAuction(auctionId, event, data) {
  if (ioInstance) {
    ioInstance.to(`auction:${auctionId}`).emit(event, data);
  }
}

function emitToUser(userId, event, data) {
  if (ioInstance) {
    ioInstance.to(`user:${userId}`).emit(event, data);
  }
}

export async function getAuctionSnapshot(auctionId) {
  const auction = await Auction.findOne({ _id: auctionId, state: { $ne: 'DRAFT' } })
    .populate('listingId', 'title images category era')
    .populate('currentBidderId', 'profile.firstName profile.lastName email')
    .populate('winnerId', 'profile.firstName profile.lastName email');

  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');

  const bids = await Bid.find({ auctionId })
    .sort({ placedAt: -1 })
    .limit(20)
    .populate('bidderId', 'profile.firstName profile.lastName');

  return {
    auction,
    minNextBid: auction.getMinNextBid(),
    bidHistory: bids,
    serverNow: new Date().toISOString(),
  };
}

function validateBidRequest(auction, bidderId, amount) {
  if (!BIDDABLE_STATES.includes(auction.state)) {
    throw new AppError('Auction is not accepting bids', 400, 'AUCTION_NOT_LIVE');
  }

  const now = new Date();
  if (now < auction.startTime) throw new AppError('Auction has not started', 400, 'AUCTION_NOT_LIVE');
  if (!Number.isFinite(amount)) throw new AppError('Invalid bid', 400, 'INVALID_BID');
  if (now >= auction.endTime) {
    throw new AppError('Auction has ended', 400, 'AUCTION_ENDED');
  }

  if (auction.sellerId.toString() === bidderId.toString()) {
    throw new AppError('Sellers cannot bid on their own auctions', 400, 'SELF_BID');
  }

  const minBid = auction.getMinNextBid();
  if (amount < minBid) {
    throw new AppError(`Minimum bid is ${minBid}`, 400, 'BID_TOO_LOW');
  }
}

export async function placeBid({ auctionId, bidderId, amount }) {
  const maxRetries = 5;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const auction = await Auction.findById(auctionId);
    if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');

    validateBidRequest(auction, bidderId, amount);

    const previousBidderId = auction.currentBidderId?.toString();
    const previousVersion = auction.version;

    const updated = await Auction.findOneAndUpdate(
      {
        _id: auctionId,
        version: previousVersion,
        state: { $in: BIDDABLE_STATES },
        startTime: { $lte: new Date() },
        endTime: { $gt: new Date() },
      },
      {
        $set: {
          currentBid: amount,
          currentBidderId: bidderId,
          reserveMet: auction.reservePrice ? amount >= auction.reservePrice : true,
        },
        $inc: { bidCount: 1, version: 1 },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      if (attempt < maxRetries - 1) continue;
      throw new AppError('Bid conflict, please retry', 409, 'BID_CONFLICT');
    }

    await Bid.updateMany({ auctionId, isWinning: true }, { isWinning: false });

    const bid = await Bid.create({
      auctionId,
      bidderId,
      amount,
      isWinning: true,
      auctionVersion: updated.version,
    });

    const snapshot = await getAuctionSnapshot(auctionId);
    emitToAuction(auctionId, 'bid:placed', {
      bid,
      auction: snapshot.auction,
      minNextBid: snapshot.minNextBid,
    });

    if (previousBidderId && previousBidderId !== bidderId.toString()) {
      await notificationService.createNotification({
        userId: previousBidderId,
        type: 'outbid',
        title: 'You have been outbid',
        message: `A new bid of $${amount} was placed on an auction you were winning.`,
        payload: { auctionId, amount },
      });
      emitToUser(previousBidderId, 'notification:new', { type: 'outbid', auctionId });
    }

    return { bid, auction: snapshot.auction, minNextBid: snapshot.minNextBid };
  }

  throw new AppError('Bid conflict, please retry', 409, 'BID_CONFLICT');
}

function requireAgreedPrices(listing, startPrice, reservePrice) {
  const agreed = listing.terms?.[0];
  if (agreed?.action !== 'accept' || Number(startPrice) !== agreed.startPrice ||
      Number(reservePrice) !== agreed.reservePrice) {
    throw new AppError('Auction prices must match the accepted offer', 409, 'TERMS_MISMATCH');
  }
}

function validateSchedule(start, end, increment) {
  const startTime = new Date(start);
  const endTime = new Date(end);
  if (!(startTime > new Date()) || !(endTime > startTime)) {
    throw new AppError('Choose a future opening time and a later closing time', 400, 'INVALID_WINDOW');
  }
  const minIncrement = Number(increment);
  if (!Number.isFinite(minIncrement) || minIncrement < 1 ||
      Math.round(minIncrement * 100) / 100 !== minIncrement) {
    throw new AppError('Use a bid increment of at least $1 with up to two decimals', 400, 'INVALID_INCREMENT');
  }
  return { startTime, endTime, minIncrement, originalEndTime: endTime };
}

export async function scheduleAuction(auctionId, changes = {}) {
  const auction = await Auction.findById(auctionId);
  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');
  const published = auction.state === 'SCHEDULED';
  if ((!published && auction.state !== 'DRAFT') || (published && auction.startTime <= new Date()) ||
      ((published || changes.version !== undefined) && changes.version !== auction.version)) {
    throw new AppError('Auction changed or already started. Refresh the dashboard.', 409, 'INVALID_STATE');
  }
  const listing = await Listing.findById(auction.listingId).select('status terms');
  if (listing?.status !== (published ? 'in_auction' : 'approved')) {
    throw new AppError('Listing unavailable for scheduling', 409, 'LISTING_NOT_APPROVED');
  }
  requireAgreedPrices(listing, auction.startPrice, auction.reservePrice);
  const times = validateSchedule(changes.startTime ?? auction.startTime,
    changes.endTime ?? auction.endTime, changes.minIncrement ?? auction.minIncrement);
  const filter = { _id: auctionId, state: auction.state, version: auction.version };
  if (published) filter.startTime = { $gt: new Date() };
  const saved = await Auction.findOneAndUpdate(filter, {
    $set: { ...times, state: 'SCHEDULED', syncPending: true }, $inc: { version: 1 },
  }, { returnDocument: 'after' });
  if (!saved) throw new AppError('Schedule changed. Reload and try again.', 409, 'STALE_SCHEDULE');
  await syncAuction(saved);
  if (published) emitToAuction(auctionId, 'auction:state', await getAuctionSnapshot(auctionId));
  return saved;
}

export async function openAuction(auctionId) {
  const now = new Date();
  const auction = await Auction.findOneAndUpdate({
    _id: auctionId, state: 'SCHEDULED', startTime: { $lte: now }, endTime: { $gt: now },
  }, { $set: { state: 'LIVE' } }, { returnDocument: 'after' });
  if (!auction) return Auction.findById(auctionId);
  emitToAuction(auctionId, 'auction:state', await getAuctionSnapshot(auctionId));
  return auction;
}

export async function closeAuction(auctionId) {
  const auction = await Auction.findById(auctionId);
  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');

  if (!['SCHEDULED', 'LIVE', 'EXTENDED'].includes(auction.state)) return auction;
  if (new Date() < auction.endTime) return auction;

  const reserveMet = !auction.reservePrice || auction.currentBid >= auction.reservePrice;
  const hasWinner = auction.currentBidderId && auction.currentBid > 0 && reserveMet;

  const closed = await Auction.findOneAndUpdate(
    {
      _id: auctionId,
      state: auction.state,
      version: auction.version,
      endTime: { $lte: new Date() },
    },
    {
      $set: hasWinner
        ? {
            state: 'PAYMENT_PENDING', syncPending: true,
            winnerId: auction.currentBidderId,
            winningBid: auction.currentBid,
            reserveMet: true,
          }
        : { state: 'UNSOLD', syncPending: true },
    },
    { returnDocument: 'after' }
  );

  if (!closed) return Auction.findById(auctionId);
  await syncAuction(closed);
  return closed;
}

// The state transition and retry flag are written together. Repeating the
// dependent writes after a restart must not create another invoice or alert.
export async function syncAuction(auction) {
  const auctionId = auction._id;
  const listingId = auction.listingId;
  if (auction.state === 'SCHEDULED' || BIDDABLE_STATES.includes(auction.state)) {
    await Listing.updateOne({ _id: listingId, status: 'approved' }, { status: 'in_auction' });
  } else if (auction.state === 'UNSOLD') {
    await Listing.updateOne({ _id: listingId }, { status: 'unsold' });
    emitToAuction(auctionId, 'auction:ended', { sold: false, finalPrice: auction.currentBid });
  } else if (auction.winnerId) {
    await Listing.updateOne({ _id: listingId }, { status: 'sold' });
    const order = await orderService.createOrderFromAuction(auction);
    await notificationService.notifyOnce({
      userId: auction.winnerId, type: 'auction_won', title: 'You won the auction',
      message: `Winning bid: $${auction.winningBid}. View your invoice in Orders.`,
      payload: { auctionId, orderId: order._id },
    });
    emitToUser(auction.winnerId, 'notification:new', { type: 'auction_won', auctionId });
    emitToAuction(auctionId, 'auction:ended', {
      sold: true, winnerId: auction.winnerId, finalPrice: auction.winningBid, orderId: order._id,
    });
  }
  await Auction.updateOne({ _id: auctionId, state: auction.state, version: auction.version },
    { $unset: { syncPending: 1 } });
}

export async function createDraftAuction({
  listingId,
  requesterId,
  isAdmin = false,
  startPrice,
  reservePrice,
  minIncrement,
  startTime,
  endTime,
}) {
  const listing = await Listing.findById(listingId).select('+terms');
  if (!listing) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  if (!isAdmin && listing.sellerId.toString() !== requesterId.toString()) {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }
  if (listing.status !== 'approved') {
    throw new AppError('Listing must be approved before auction', 400, 'LISTING_NOT_APPROVED');
  }

  requireAgreedPrices(listing, startPrice, reservePrice);
  const existing = await Auction.findOne({ listingId });
  if (existing) throw new AppError('Auction already exists for listing', 409, 'AUCTION_EXISTS');

  const schedule = validateSchedule(startTime, endTime, minIncrement);
  return Auction.create({
    listingId,
    sellerId: listing.sellerId,
    startPrice,
    reservePrice,
    ...schedule,
    state: 'DRAFT',
  }).catch(err => {
    if (err.code === 11000) throw new AppError('Auction already exists for listing', 409, 'AUCTION_EXISTS');
    throw err;
  });
}

export async function getBidHistory(auctionId, limit = 50) {
  return Bid.find({ auctionId })
    .sort({ placedAt: -1 })
    .limit(limit)
    .populate('bidderId', 'profile.firstName profile.lastName');
}
