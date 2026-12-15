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

// Prices strictly increase. Bound history by the price read with this snapshot
// so a later commit cannot leak into an earlier auction revision.
async function historyFor(auction, limit) {
  if (auction.pendingBid) await persistBid(auction);
  const bids = await Bid.find({ auctionId: auction._id, amount: { $lte: auction.currentBid } })
    .select('-proxyMaxAmount').sort({ amount: -1 }).limit(limit)
    .populate('bidderId', 'profile.firstName profile.lastName');
  for (const bid of bids) bid.isWinning = bid.amount === auction.currentBid;
  return bids;
}

export async function getAuctionSnapshot(auctionId) {
  const auction = await Auction.findOne({ _id: auctionId, state: { $ne: 'DRAFT' } })
    .populate('listingId', 'title images category era')
    .populate('currentBidderId', 'profile.firstName profile.lastName')
    .populate('winnerId', 'profile.firstName profile.lastName');
  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');
  const bidHistory = await historyFor(auction, 20);
  return { auction, minNextBid: auction.getMinNextBid(), bidHistory, serverNow: new Date().toISOString() };
}

function validateBidRequest(auction, bidderId, amount) {
  if (!BIDDABLE_STATES.includes(auction.state)) {
    throw new AppError('Auction is not accepting bids', 400, 'AUCTION_NOT_LIVE');
  }

  const now = new Date();
  if (now < auction.startTime) throw new AppError('Auction has not started', 400, 'AUCTION_NOT_LIVE');
  if (now >= auction.endTime) {
    throw new AppError('Auction has ended', 400, 'AUCTION_ENDED');
  }

  if (auction.sellerId.toString() === bidderId.toString()) {
    throw new AppError('Sellers cannot bid on their own auctions', 400, 'SELF_BID');
  }

  if (auction.currentBidderId?.equals(bidderId)) {
    throw new AppError('You already have the leading bid', 409, 'ALREADY_LEADING');
  }
  const minBid = auction.getMinNextBid();
  if (amount < minBid) {
    throw new AppError(`Minimum bid is ${minBid}`, 400, 'BID_TOO_LOW');
  }
}

// A standalone MongoDB server cannot commit multiple collections in one
// transaction. The auction write is the commit. Replaying its pending event
// is safe even when another worker has already applied a later bid.
export async function persistBid(auction) {
  const pending = auction.pendingBid;
  if (!pending) return;
  const auctionId = auction._id;
  const { _id, amount, bidderId, previousBidderId, requestId, placedAt, auctionVersion } = pending;
  await Bid.updateMany({ auctionId, isWinning: true, amount: { $lt: amount } }, { isWinning: false });
  await Bid.updateOne({ _id }, { $setOnInsert: {
    auctionId, amount, bidderId, placedAt, auctionVersion, requestId, isWinning: true,
    submittedAmount: pending.submittedAmount, proxy: pending.proxy, automatic: pending.automatic,
  } }, { upsert: true });
  if (previousBidderId) {
    await notificationService.notifyOnce({
      userId: previousBidderId, type: 'outbid', title: 'You have been outbid',
      message: `Another bidder leads at $${amount}.`,
      payload: { auctionId, amount, bidId: _id },
    });
  }
  const cleared = await Auction.updateOne({ _id: auctionId, 'pendingBid._id': _id },
    { $unset: { pendingBid: 1 } }, { timestamps: false });
  if (cleared.modifiedCount && ioInstance) {
    if (previousBidderId) emitToUser(previousBidderId, 'notification:new', { type: 'outbid', auctionId });
    // Broadcast the revision that committed, even if a newer bid is already arriving.
    const revision = Auction.hydrate(auction.toObject({ depopulate: true }));
    revision.pendingBid = undefined;
    await revision.populate([
      { path: 'listingId', select: 'title images category era' },
      { path: 'currentBidderId', select: 'profile.firstName profile.lastName' },
    ]);
    const bidHistory = await historyFor(revision, 20);
    emitToAuction(auctionId, 'bid:placed', {
      auction: revision, bidHistory, bid: bidHistory[0], minNextBid: revision.getMinNextBid(),
      serverNow: new Date().toISOString(),
    });
  }
}

// Only the current leader can have an unspent limit. Equal ceilings favour
// the earlier bid. Each challenge creates one public result and one clock reset.
function resolvePrice(auction, bidderId, amount, proxy) {
  if (proxy && !auction.advancedFeatures.proxyBiddingEnabled) {
    throw new AppError('Automatic bidding is disabled', 400, 'PROXY_DISABLED');
  }
  const cents = value => Math.round(value * 100);
  const increment = cents(auction.minIncrement);
  const incoming = cents(amount);
  const incumbent = cents(auction.leaderLimit ?? auction.currentBid);
  if (incumbent >= incoming) {
    return { leader: auction.currentBidderId, price: Math.min(incumbent, incoming + increment) / 100,
      limit: auction.leaderLimit, automatic: true, displaced: bidderId };
  }
  let price = incoming;
  if (proxy) {
    const reserve = cents(auction.reservePrice || 0);
    const competitive = auction.currentBidderId ? incumbent + increment : cents(auction.startPrice);
    price = Math.min(incoming, Math.max(competitive, incoming >= reserve ? reserve : 0));
  }
  return { leader: bidderId, price: price / 100, limit: proxy ? amount : null,
    automatic: proxy, displaced: auction.currentBidderId };
}

export async function placeBid({ auctionId, bidderId, amount, requestId, proxy = false }) {
  if (typeof proxy !== 'boolean') throw new AppError('Invalid bid mode', 400, 'INVALID_MODE');
  if (typeof amount === 'string' && /^\d+(?:\.\d{1,2})?$/.test(amount)) amount = Number(amount);
  if (typeof amount !== 'number' || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100)) ||
      Math.round(amount * 100) / 100 !== amount) {
    throw new AppError('Use a positive bid with at most two decimals', 400, 'INVALID_BID');
  }
  if (requestId !== undefined && (typeof requestId !== 'string' || !/^[\w-]{1,100}$/.test(requestId))) {
    throw new AppError('Invalid bid reference', 400, 'INVALID_REQUEST_ID');
  }

  // Scope retries to the submitting bidder even when a proxy defends the lead.
  const key = requestId && `${bidderId}:${requestId}`;
  for (let attempt = 0; attempt < 16; attempt++) {
    const auction = await Auction.findById(auctionId).select('+leaderLimit');
    if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');
    if (auction.pendingBid) await persistBid(auction);
    if (requestId) {
      const prior = await Bid.findOne({ auctionId, $or: [
        { requestId: key }, { bidderId, requestId },
      ] }).select('+submittedAmount +proxy');
      if (prior) {
        if ((prior.submittedAmount ?? prior.amount) !== amount || Boolean(prior.proxy) !== proxy) throw new AppError('Bid reference already used', 409, 'REQUEST_CONFLICT');
        const snapshot = await getAuctionSnapshot(auctionId);
        prior.isWinning = prior.amount === snapshot.auction.currentBid;
        return { bid: prior, replayed: true, ...snapshot };
      }
    }
    validateBidRequest(auction, bidderId, amount);
    const { price, leader, limit, automatic, displaced } = resolvePrice(auction, bidderId, amount, proxy);
    const version = Math.max(auction.version, auction.bidCount) + 1;
    const placedAt = new Date();
    const windowMs = auction.advancedFeatures.antiSnipingExtensionMinutes * 60000;
    const deadline = new Date(placedAt.getTime() + windowMs);
    const extend = auction.advancedFeatures.antiSnipingEnabled && deadline > auction.endTime;
    const updated = await Auction.findOneAndUpdate({
      _id: auctionId, version: auction.version, leaderLimit: auction.leaderLimit ?? null, pendingBid: { $exists: false },
      state: { $in: BIDDABLE_STATES },
      $expr: { $and: [{ $lte: ['$startTime', '$$NOW'] }, { $gt: ['$endTime', '$$NOW'] }] },
    }, {
      $set: {
        currentBid: price, currentBidderId: leader, leaderLimit: limit, version,
        ...(extend && { state: 'EXTENDED', endTime: deadline,
          originalEndTime: auction.originalEndTime || auction.endTime }),
        reserveMet: !auction.reservePrice || price >= auction.reservePrice,
        pendingBid: { bidderId: leader, amount: price, requestId: key, placedAt, auctionVersion: version,
          submittedAmount: amount, proxy, automatic, previousBidderId: displaced },
      },
      $inc: { bidCount: 1, ...(extend && { extensionCount: 1 }) },
    }, { returnDocument: 'after' });
    if (!updated) continue;
    const bidId = updated.pendingBid._id;
    await persistBid(updated);
    const snapshot = await getAuctionSnapshot(auctionId);
    const bid = snapshot.bidHistory.find(item => item._id.equals(bidId)) ||
      await Bid.findById(bidId).select('-proxyMaxAmount');
    return { bid, ...snapshot };
  }
  throw new AppError('Bid conflict, please retry', 409, 'BID_CONFLICT');
}

export async function raiseLimit(auctionId, bidderId, amount) {
  if (typeof amount !== 'number' || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100)) ||
      Math.round(amount * 100) / 100 !== amount) {
    throw new AppError('Enter a positive maximum in cents or dollars', 400, 'INVALID_BID');
  }
  const updated = await Auction.findOneAndUpdate({
    _id: auctionId, currentBidderId: bidderId, state: { $in: BIDDABLE_STATES },
    'advancedFeatures.proxyBiddingEnabled': true, currentBid: { $lt: amount },
    $or: [{ leaderLimit: null }, { leaderLimit: { $lte: amount } }],
    $expr: { $gt: ['$endTime', '$$NOW'] },
  }, { $max: { leaderLimit: amount } }, { returnDocument: 'after' });
  if (!updated) throw new AppError('Only the current leader can increase an active maximum', 409, 'LIMIT_CONFLICT');
  return amount;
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
  if (changes.proxyBiddingEnabled !== undefined) {
    if (typeof changes.proxyBiddingEnabled !== 'boolean') throw new AppError('Invalid proxy setting', 400, 'INVALID_SETTING');
    times['advancedFeatures.proxyBiddingEnabled'] = changes.proxyBiddingEnabled;
  }
  if (changes.antiSnipingEnabled !== undefined) {
    if (typeof changes.antiSnipingEnabled !== 'boolean') throw new AppError('Invalid extension setting', 400, 'INVALID_SETTING');
    times['advancedFeatures.antiSnipingEnabled'] = changes.antiSnipingEnabled;
  }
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

  if (auction.pendingBid) await persistBid(auction);
  if (!['SCHEDULED', 'LIVE', 'EXTENDED'].includes(auction.state)) return auction;
  if (new Date() < auction.endTime) return auction;

  const reserveMet = !auction.reservePrice || auction.currentBid >= auction.reservePrice;
  const hasWinner = auction.currentBidderId && auction.currentBid > 0 && reserveMet;

  const closed = await Auction.findOneAndUpdate(
    {
      _id: auctionId,
      state: auction.state,
      version: auction.version,
      $expr: { $lte: ['$endTime', '$$NOW'] },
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
  antiSnipingEnabled = true,
  proxyBiddingEnabled = true,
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
    advancedFeatures: { antiSnipingEnabled, proxyBiddingEnabled },
    state: 'DRAFT',
  }).catch(err => {
    if (err.code === 11000) throw new AppError('Auction already exists for listing', 409, 'AUCTION_EXISTS');
    throw err;
  });
}

export async function getBidHistory(auctionId, limit = 50) {
  const auction = await Auction.findOne({ _id: auctionId, state: { $ne: 'DRAFT' } });
  if (!auction) throw new AppError('Auction not found', 404, 'NOT_FOUND');
  return historyFor(auction, limit);
}
