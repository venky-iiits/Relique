import { Auction } from '../models/Auction.js';
import { Bid } from '../models/Bid.js';
import { Listing } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';
import { BIDDABLE_STATES, canTransition } from '../utils/auctionStates.js';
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
  const auction = await Auction.findById(auctionId)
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
      { new: true }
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

export async function scheduleAuction(auctionId) {
  const auction = await Auction.findById(auctionId);
  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');
  if (!canTransition(auction.state, 'SCHEDULED')) {
    throw new AppError(`Cannot schedule from state ${auction.state}`, 400, 'INVALID_STATE');
  }

  const listing = await Listing.findById(auction.listingId).select('status terms');
  if (listing?.status !== 'approved') throw new AppError('Listing approval required', 409, 'LISTING_NOT_APPROVED');
  requireAgreedPrices(listing, auction.startPrice, auction.reservePrice);
  auction.state = 'SCHEDULED';
  auction.originalEndTime = auction.endTime;
  await auction.save();

  await Listing.findByIdAndUpdate(auction.listingId, { status: 'in_auction' });
  return auction;
}

export async function openAuction(auctionId) {
  const auction = await Auction.findById(auctionId);
  if (!auction) return null;
  if (auction.state !== 'SCHEDULED') return auction;
  if (new Date() < auction.startTime) return auction;

  auction.state = 'LIVE';
  await auction.save();
  emitToAuction(auctionId, 'auction:state', await getAuctionSnapshot(auctionId));
  return auction;
}

export async function closeAuction(auctionId) {
  const auction = await Auction.findById(auctionId);
  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');

  if (!['LIVE', 'EXTENDED'].includes(auction.state)) return auction;
  if (new Date() < auction.endTime) return auction;

  const reserveMet = !auction.reservePrice || auction.currentBid >= auction.reservePrice;
  const hasWinner = auction.currentBidderId && auction.currentBid > 0 && reserveMet;

  const closed = await Auction.findOneAndUpdate(
    {
      _id: auctionId,
      state: { $in: ['LIVE', 'EXTENDED'] },
      endTime: { $lte: new Date() },
    },
    {
      $set: hasWinner
        ? {
            state: 'PAYMENT_PENDING',
            winnerId: auction.currentBidderId,
            winningBid: auction.currentBid,
            reserveMet: true,
          }
        : { state: 'UNSOLD' },
    },
    { new: true }
  );

  if (!closed) return auction;

  if (hasWinner) {
    await Listing.findByIdAndUpdate(closed.listingId, { status: 'sold' });
    const order = await orderService.createOrderFromAuction(closed);

    await notificationService.createNotification({
      userId: closed.winnerId,
      type: 'auction_won',
      title: 'Congratulations! You won the auction',
      message: `You won with a bid of $${closed.winningBid}. Please complete payment.`,
      payload: { auctionId: closed._id, orderId: order._id },
    });

    emitToUser(closed.winnerId, 'notification:new', { type: 'auction_won', auctionId: closed._id });
    emitToAuction(auctionId, 'auction:ended', {
      sold: true,
      winnerId: closed.winnerId,
      finalPrice: closed.winningBid,
      orderId: order._id,
    });

    return closed;
  }

  await Listing.findByIdAndUpdate(closed.listingId, { status: 'unsold' });
  emitToAuction(auctionId, 'auction:ended', { sold: false, finalPrice: closed.currentBid });
  return closed;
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

  return Auction.create({
    listingId,
    sellerId: listing.sellerId,
    startPrice,
    reservePrice,
    minIncrement,
    startTime,
    endTime,
    originalEndTime: endTime,
    state: 'DRAFT',
  });
}

export async function getBidHistory(auctionId, limit = 50) {
  return Bid.find({ auctionId })
    .sort({ placedAt: -1 })
    .limit(limit)
    .populate('bidderId', 'profile.firstName profile.lastName');
}
