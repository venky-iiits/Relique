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

  const automatic = (user, amount, requestId) => auctionEngine.placeBid({
    auctionId: auction.id, bidderId: user.id, amount, requestId, proxy: true,
  });

  test('automatic bids pay the reserve, defend by one increment and give equal limits to the earlier bidder', async () => {
    const first = await automatic(buyer, 725, 'start');
    expect(first.bid.amount).toBe(500);
    expect(JSON.stringify(first)).not.toContain('725.00');
    const challenge = await bid(buyer2, 530, 'challenge');
    expect(challenge.auction.currentBid).toBe(540);
    expect(challenge.auction.currentBidderId.id).toBe(buyer.id);
    expect(challenge.bid.automatic).toBe(true);
    expect((await bid(buyer2, 530, 'challenge')).replayed).toBe(true);
    const tie = await automatic(buyer2, 725);
    expect(tie.auction.currentBid).toBe(725);
    expect(tie.auction.currentBidderId.id).toBe(buyer.id);
    expect(await Notification.countDocuments({ userId: buyer.id, type: 'outbid' })).toBe(0);
    expect(await Notification.countDocuments({ userId: buyer2.id, type: 'outbid' })).toBe(2);
    const takeover = await automatic(buyer2, 900);
    expect(takeover.auction.currentBid).toBe(735);
    expect(takeover.auction.currentBidderId.id).toBe(buyer2.id);
    expect(await Bid.countDocuments({ isWinning: true })).toBe(1);
  });

  test('concurrent proxy bids settle at the lower limit plus one increment', async () => {
    await Auction.updateOne({ _id: auction.id }, { reservePrice: null, endTime: new Date(Date.now()+40000) });
    await Promise.all([automatic(buyer, 750), automatic(buyer2, 830)]);
    const current = await Auction.findById(auction.id);
    expect(current.currentBid).toBe(760);
    expect(current.currentBidderId.toString()).toBe(buyer2.id);
    expect(current.extensionCount).toBe(2);
    expect(current.bidCount).toBe(2);
    await Auction.updateOne({ _id: auction.id }, { endTime: new Date(Date.now()-10) });
    await runAuctionCycle();
    expect((await Order.findOne()).amount).toBe(760);
  });

  test('only the leader can see and increase a private limit without changing the public price or deadline', async () => {
    const api = (user, verb, path) => request(app)[verb]('/api/v1/auctions/' + auction.id + path)
      .set('Authorization', 'Bearer ' + jwt.sign({ userId: user.id }, env.jwt.accessSecret));
    const submit = () => api(buyer, 'post', '/bids').send({ amount: 987.65, proxy: true, requestId: 'private' });
    const initial = await submit().expect(201);
    expect(initial.body.bid.amount).toBe(500);
    const replay = await submit().expect(201);
    for (const res of [initial, replay, await api(buyer2, 'get', ''), await api(buyer2, 'get', '/bids')]) {
      expect(res.text).not.toContain('987.65');
      expect(res.text).not.toContain('submittedAmount');
      expect(res.text).not.toContain('leaderLimit');
    }
    expect((await api(buyer, 'get', '/my-limit')).body.limit).toBe(987.65);
    expect((await api(buyer2, 'get', '/my-limit')).body.limit).toBeNull();
    await api(buyer2, 'put', '/my-limit').send({ amount: 1100 }).expect(409);
    await api(buyer, 'put', '/my-limit').send({ amount: 800 }).expect(409);
    await api(buyer, 'put', '/my-limit').send({ amount: 1100 }).expect(200);
    const after = await Auction.findById(auction.id);
    expect(after.currentBid).toBe(500);
    expect(after.endTime).toEqual(auction.endTime);
    expect(after.bidCount).toBe(1);
    expect((await bid(buyer2, 1050)).auction.currentBid).toBe(1060);
  });

  test('an automatic bid never exceeds its ceiling and a disabled auction rejects proxy bids', async () => {
    const low = await automatic(buyer, 200);
    expect(low.bid.amount).toBe(100);
    expect(low.auction.reserveMet).toBe(false);
    expect((await bid(buyer2, 195)).bid.amount).toBe(200);
    await Auction.updateOne({ _id: auction.id }, { 'advancedFeatures.proxyBiddingEnabled': false });
    await expect(automatic(buyer2, 600)).rejects.toMatchObject({ code: 'PROXY_DISABLED' });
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
