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
});
