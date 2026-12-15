import { jest } from '@jest/globals';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { Bid } from '../src/models/Bid.js';
import { runAuctionCycle } from '../src/jobs/auctionJobs.js';
import { registerAuctionSockets } from '../src/sockets/auction.socket.js';
import { Order } from '../src/models/Order.js';
import { Payment } from '../src/models/Payment.js';
import { Notification } from '../src/models/Notification.js';
import { completePayment, handleStripeWebhook } from '../src/services/order.service.js';
import bcrypt from 'bcryptjs';
import { User } from '../src/models/User.js';
import { Listing } from '../src/models/Listing.js';
import { Auction } from '../src/models/Auction.js';
import * as auctionEngine from '../src/services/auctionEngine.service.js';

describe('Auction Engine', () => {
  let seller, buyer, buyer2, listing, auction;

  beforeEach(async () => {
    const hash = await bcrypt.hash('password', 12);
    seller = await User.create({ email: 'seller@test.com', passwordHash: hash, role: 'seller', sellerVerification: { status: 'verified' } });
    buyer = await User.create({ email: 'buyer@test.com', passwordHash: hash, role: 'buyer' });
    buyer2 = await User.create({ email: 'buyer2@test.com', passwordHash: hash, role: 'buyer' });
    listing = await Listing.create({
      sellerId: seller._id,
      title: 'Test Art',
      description: 'Test',
      category: 'painting',
      status: 'approved',
    });
    const end = new Date(Date.now() + 3600000);
    auction = await Auction.create({
      listingId: listing._id,
      sellerId: seller._id,
      state: 'LIVE',
      startPrice: 100,
      reservePrice: 500,
      minIncrement: 10,
      startTime: new Date(Date.now() - 1000),
      endTime: end,
      originalEndTime: end,
    });
  });

  test('rejects bid below minimum increment', async () => {
    await expect(
      auctionEngine.placeBid({ auctionId: auction._id, bidderId: buyer._id, amount: 50 })
    ).rejects.toThrow('Minimum bid');
  });

  test('accepts valid bid and updates auction', async () => {
    const result = await auctionEngine.placeBid({ auctionId: auction._id, bidderId: buyer._id, amount: 100 });
    expect(result.auction.currentBid).toBe(100);
    expect((result.auction.currentBidderId?._id || result.auction.currentBidderId).toString()).toBe(buyer._id.toString());
  });

  test('rejects self-bidding by seller', async () => {
    await expect(
      auctionEngine.placeBid({ auctionId: auction._id, bidderId: seller._id, amount: 100 })
    ).rejects.toThrow('Sellers cannot bid');
  });

  const bid = (user, amount, requestId) => auctionEngine.placeBid({
    auctionId: auction.id, bidderId: user.id, amount, requestId,
  });

  test('late bids reset the window, retries and rejected bids do not, closing uses the revised deadline', async () => {
    const original = new Date(Date.now() + 30000);
    await Auction.updateOne({ _id: auction.id }, { endTime: original, originalEndTime: original });
    const first = await bid(buyer, 500, 'late');
    expect(first.auction.state).toBe('EXTENDED');
    expect(first.auction.endTime.getTime() - first.bid.placedAt.getTime()).toBe(120000);
    await bid(buyer, 500, 'late');
    await expect(bid(buyer2, 505)).rejects.toMatchObject({ code: 'BID_TOO_LOW' });
    const second = await bid(buyer2, 510);
    expect(second.auction.extensionCount).toBe(2);
    expect(second.auction.originalEndTime).toEqual(original);
    expect(second.auction.endTime.getTime() - second.bid.placedAt.getTime()).toBe(120000);
    expect((await auctionEngine.closeAuction(auction.id)).state).toBe('EXTENDED');
    await Auction.updateOne({ _id: auction.id }, { endTime: new Date(Date.now() - 10) });
    await expect(bid(buyer, 520)).rejects.toMatchObject({ code: 'AUCTION_ENDED' });
    await runAuctionCycle();
    expect((await Order.findOne()).amount).toBe(510);
  });

  test('early bids and fixed deadlines keep their original closing times', async () => {
    expect((await bid(buyer, 100)).auction.endTime).toEqual(auction.endTime);
    const endTime = new Date(Date.now() + 30000);
    await Auction.updateOne({ _id: auction.id }, { endTime, 'advancedFeatures.antiSnipingEnabled': false });
    const late = await bid(buyer2, 110);
    expect(late.auction.endTime).toEqual(endTime);
    expect(late.auction.state).toBe('LIVE');
  });

  test('simultaneous equal bids produce one accepted bid and one leader', async () => {
    const results = await Promise.allSettled([bid(buyer, 100), bid(buyer2, 100)]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find(r => r.status === 'rejected').reason.code).toBe('BID_TOO_LOW');
    expect(await Bid.countDocuments({ isWinning: true })).toBe(1);
    expect((await Auction.findById(auction.id)).bidCount).toBe(1);
  });

  test('concurrent bids preserve every accepted revision and exactly one leader', async () => {
    const racers = await User.create(Array.from({ length: 12 }, (_, i) => ({
      email: `racer${i}@test.com`, role: 'buyer', passwordHash: 'unused',
    })));
    const results = await Promise.allSettled(racers.map((user, i) => bid(user, 100 + i * 10, 'bid-' + i)));
    const accepted = results.filter(r => r.status === 'fulfilled');
    for (const r of results) if (r.status === 'rejected') expect(r.reason.code).toBe('BID_TOO_LOW');
    const snapshot = await auctionEngine.getAuctionSnapshot(auction.id);
    expect(snapshot.auction.currentBid).toBe(210);
    expect(snapshot.auction.bidCount).toBe(accepted.length);
    const bids = await Bid.find().sort({ auctionVersion: 1 });
    expect(bids.map(b => b.amount)).toEqual(accepted.map(r => r.value.bid.amount).sort((a,b) => a-b));
    expect(bids.filter(b => b.isWinning).map(b => b.amount)).toEqual([210]);
    expect(await Notification.countDocuments({ type: 'outbid' })).toBe(accepted.length - 1);
    for (const { value } of accepted) {
      expect(value.bidHistory[0].amount).toBe(value.auction.currentBid);
      expect(value.bidHistory).toHaveLength(value.auction.bidCount);
      expect(value.bidHistory.filter(b => b.isWinning)).toHaveLength(1);
    }
  });

  test('duplicate requests return one receipt even after another user outbids it', async () => {
    const receipts = await Promise.all(Array.from({ length: 5 }, () => bid(buyer, 100, 'same')));
    expect(new Set(receipts.map(r => r.bid.id)).size).toBe(1);
    await expect(bid(buyer, 110, 'different')).rejects.toMatchObject({ code: 'ALREADY_LEADING' });
    await bid(buyer2, 110, 'same');
    const replay = await bid(buyer, 100, 'same');
    expect(replay.bid.id).toBe(receipts[0].bid.id);
    expect(replay.auction.currentBid).toBe(110);
    await expect(bid(buyer, 120, 'same')).rejects.toMatchObject({ code: 'REQUEST_CONFLICT' });
    expect(await Bid.countDocuments()).toBe(2);
  });

  test('interruption after the price update is repaired before closing without duplicate alerts', async () => {
    await bid(buyer, 500);
    const failure = jest.spyOn(Bid, 'updateOne').mockRejectedValueOnce(new Error('interrupted'));
    try {
      await expect(bid(buyer2, 510, 'recover')).rejects.toThrow('interrupted');
    } finally {
      failure.mockRestore();
    }
    const interrupted = await Auction.findById(auction.id);
    expect(interrupted.pendingBid.amount).toBe(510);
    await Auction.updateOne({ _id: auction.id }, { endTime: new Date(Date.now()-100) });
    await runAuctionCycle();
    await auctionEngine.persistBid(interrupted);
    const replay = await bid(buyer2, 510, 'recover');
    expect(replay.replayed).toBe(true);
    expect(replay.auction.state).toBe('PAYMENT_PENDING');
    expect(replay.auction.winnerId.id).toBe(buyer2.id);
    expect(await Bid.countDocuments()).toBe(2);
    expect(await Bid.countDocuments({ isWinning: true })).toBe(1);
    expect(await Notification.countDocuments({ type: 'outbid' })).toBe(1);
    expect((await Order.findOne()).amount).toBe(510);
    await expect(bid(buyer, 520)).rejects.toMatchObject({ code: 'AUCTION_NOT_LIVE' });
  });

  test('minimum increments use cents and invalid amounts do not change state', async () => {
    await Auction.updateOne({ _id: auction.id }, { minIncrement: 1.10 });
    for (const amount of [NaN, Infinity, 100.001, '110junk', null, [200]]) {
      await expect(bid(buyer, amount)).rejects.toMatchObject({ code: 'INVALID_BID' });
    }
    expect((await bid(buyer, 100.20)).minNextBid).toBe(101.30);
    await bid(buyer2, 101.30);
    expect(await Bid.countDocuments()).toBe(2);
  });

  test('real socket broadcasts match history and HTTP retries reuse an unacknowledged bid', async () => {
    const server = createServer(app);
    const io = new Server(server);
    registerAuctionSockets(io);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const token = jwt.sign({ userId: buyer.id }, env.jwt.accessSecret, { expiresIn: '1h' });
    const socket = connect('http://127.0.0.1:' + server.address().port, {
      auth: { token }, transports: ['websocket'], reconnection: false,
    });
    try {
      await once(socket, 'connect');
      const state = once(socket, 'auction:state');
      socket.emit('auction:join', { auctionId: auction.id });
      await state;
      const event = once(socket, 'bid:placed');
      const payload = { auctionId: auction.id, amount: 100, requestId: 'socket-retry' };
      socket.emit('bid:place', payload);
      const [placed] = await event;
      expect(placed.bidHistory[0]._id).toBe(placed.bid._id);
      expect(placed.auction.version).toBe(placed.bid.auctionVersion);
      expect(placed.auction.pendingBid).toBeUndefined();
      expect(placed.bid.requestId).toBeUndefined();
      const receipt = await request(app).post('/api/v1/auctions/' + auction.id + '/bids')
        .set('Authorization', 'Bearer ' + token).send(payload).expect(201);
      expect(receipt.body.replayed).toBe(true);
      expect(receipt.body.bid._id).toBe(placed.bid._id);
      const repeat = await socket.timeout(2000).emitWithAck('bid:place', payload);
      expect(repeat.ok).toBe(true);
      expect(repeat.replayed).toBe(true);
      expect(await Bid.countDocuments()).toBe(1);
    } finally {
      socket.disconnect();
      auctionEngine.setSocketIO(null);
      await io.close();
    }
  }, 10000);

  test('closes auction as UNSOLD when reserve not met', async () => {
    await auctionEngine.placeBid({ auctionId: auction._id, bidderId: buyer._id, amount: 200 });
    auction.endTime = new Date(Date.now() - 1000);
    await auction.save();
    const closed = await auctionEngine.closeAuction(auction._id);
    expect(closed.state).toBe('UNSOLD');
  });

  test('closes auction as SOLD when reserve met', async () => {
    await auctionEngine.placeBid({ auctionId: auction._id, bidderId: buyer._id, amount: 500 });
    auction.endTime = new Date(Date.now() - 1000);
    await auction.save();
    const closed = await auctionEngine.closeAuction(auction._id);
    expect(closed.state).toBe('PAYMENT_PENDING');
    expect(closed.winnerId.toString()).toBe(buyer._id.toString());
  });

  async function winningOrder() {
    await auctionEngine.placeBid({ auctionId: auction.id, bidderId: buyer.id, amount: 500 });
    await Auction.updateOne({ _id: auction.id }, { endTime: new Date(Date.now() - 1000) });
    await auctionEngine.closeAuction(auction.id);
    return Order.findOne({ auctionId: auction.id });
  }

  test('only the winner can complete payment and retries preserve the receipt', async () => {
    const order = await winningOrder();
    await expect(completePayment(order.id, buyer2.id)).rejects.toThrow('Order unavailable');
    const receipt = await completePayment(order.id, buyer.id);
    expect(receipt.status).toBe('completed');
    expect(receipt.completedAt).toEqual(receipt.paidAt);
    expect((await completePayment(order.id, buyer.id)).paidAt).toEqual(receipt.paidAt);
    expect((await Auction.findById(auction.id)).state).toBe('COMPLETED');
    expect(await Notification.countDocuments({ type: 'payment_received' })).toBe(2);
  });

  test('only a matching paid checkout completes the order once', async () => {
    const order = await winningOrder();
    await Payment.create({ orderId: order.id, amount: 500, stripeSessionId: 'cs_test' });
    const session = { id: 'cs_test', metadata: { orderId: order.id }, currency: 'usd',
      amount_total: 50000, payment_status: 'unpaid' };
    const webhook = () => handleStripeWebhook({ type: 'checkout.session.completed', data: { object: session } });
    await webhook();
    session.payment_status = 'paid';
    session.amount_total = 100;
    await webhook();
    expect((await Order.findById(order.id)).status).toBe('pending_payment');
    session.amount_total = 50000;
    await Promise.all([webhook(), webhook()]);
    expect((await Order.findById(order.id)).status).toBe('completed');
    expect((await Payment.findOne({ orderId: order.id })).status).toBe('completed');
    expect(await Notification.countDocuments({ type: 'payment_received' })).toBe(2);
  });
});
