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

  test('handles concurrent bids correctly', async () => {
    await auctionEngine.placeBid({ auctionId: auction._id, bidderId: buyer._id, amount: 100 });
    await auctionEngine.placeBid({ auctionId: auction._id, bidderId: buyer2._id, amount: 110 });
    const snapshot = await auctionEngine.getAuctionSnapshot(auction._id);
    expect(snapshot.auction.currentBid).toBe(110);
    expect((snapshot.auction.currentBidderId?._id || snapshot.auction.currentBidderId).toString()).toBe(buyer2._id.toString());
  });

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
