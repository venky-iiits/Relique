import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../.env') });

import { User } from '../src/models/User.js';
import { Listing } from '../src/models/Listing.js';
import { Auction } from '../src/models/Auction.js';
import { Bid } from '../src/models/Bid.js';
import { Valuation } from '../src/models/Valuation.js';
import { ProvenanceRecord } from '../src/models/ProvenanceRecord.js';
import { Watchlist } from '../src/models/Watchlist.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/relique';

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  await Promise.all([
    User.deleteMany({}),
    Listing.deleteMany({}),
    Auction.deleteMany({}),
    Bid.deleteMany({}),
    Valuation.deleteMany({}),
    ProvenanceRecord.deleteMany({}),
    Watchlist.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('Demo123!', 12);

  const [admin, seller, expert, buyer, buyer2] = await User.create([
    {
      email: 'admin@relique.demo',
      passwordHash,
      role: 'admin',
      profile: { firstName: 'Admin', lastName: 'User' },
      sellerVerification: { status: 'verified' },
    },
    {
      email: 'seller@relique.demo',
      passwordHash,
      role: 'seller',
      profile: { firstName: 'Sarah', lastName: 'Collector' },
      sellerVerification: { status: 'verified', verifiedAt: new Date() },
    },
    {
      email: 'expert@relique.demo',
      passwordHash,
      role: 'expert',
      profile: { firstName: 'Dr. James', lastName: 'Whitmore' },
    },
    {
      email: 'buyer@relique.demo',
      passwordHash,
      role: 'buyer',
      profile: { firstName: 'Michael', lastName: 'Chen' },
    },
    {
      email: 'buyer2@relique.demo',
      passwordHash,
      role: 'buyer',
      profile: { firstName: 'Emma', lastName: 'Wilson' },
    },
  ]);

  const listings = await Listing.create([
    {
      sellerId: seller._id,
      title: 'Impressionist Landscape, circa 1890',
      description: 'A stunning oil on canvas depicting a pastoral French countryside. Attributed to the École de Barbizon circle. Original gilt frame included.',
      category: 'painting',
      era: 'Late 19th Century',
      origin: 'France',
      condition: 'good',
      status: 'approved',
      estimatedValue: { low: 8000, high: 12000 },
      images: [{ url: 'https://placehold.co/800x600/1a1a1a/c9a962?text=Impressionist+Landscape', isPrimary: true }],
      assignedExpertId: expert._id,
    },
    {
      sellerId: seller._id,
      title: 'Victorian Mahogany Writing Desk',
      description: 'Hand-crafted Victorian era writing desk with original brass fittings and leather inset top. Provenance documented to 1872 London estate.',
      category: 'furniture',
      era: 'Victorian',
      origin: 'England',
      condition: 'excellent',
      status: 'approved',
      estimatedValue: { low: 3500, high: 5500 },
      images: [{ url: 'https://placehold.co/800x600/2d2d2d/c9a962?text=Victorian+Desk', isPrimary: true }],
    },
    {
      sellerId: seller._id,
      title: 'Ming Dynasty Blue & White Vase',
      description: 'Rare blue and white porcelain vase with dragon motif. Expert authenticated with condition report available.',
      category: 'ceramics',
      era: 'Ming Dynasty',
      origin: 'China',
      condition: 'fair',
      status: 'approved',
      estimatedValue: { low: 15000, high: 25000 },
      images: [{ url: 'https://placehold.co/800x600/1a1a1a/c9a962?text=Ming+Vase', isPrimary: true }],
    },
    {
      sellerId: seller._id,
      title: 'Art Deco Diamond Brooch',
      description: 'Platinum and diamond brooch in classic Art Deco geometric design. GIA documentation included.',
      category: 'jewelry',
      era: 'Art Deco',
      origin: 'USA',
      condition: 'excellent',
      status: 'approved',
      estimatedValue: { low: 6000, high: 9000 },
      images: [{ url: 'https://placehold.co/800x600/2d2d2d/c9a962?text=Art+Deco+Brooch', isPrimary: true }],
    },
    {
      sellerId: seller._id,
      title: 'Roman Marble Bust Fragment',
      description: 'Authentic Roman marble bust fragment, 2nd century AD. Museum deaccession with full documentation.',
      category: 'sculpture',
      era: 'Roman',
      origin: 'Italy',
      condition: 'fair',
      status: 'pending_approval',
      images: [{ url: 'https://placehold.co/800x600/1a1a1a/c9a962?text=Roman+Bust', isPrimary: true }],
    },
  ]);

  await ProvenanceRecord.create([
    {
      listingId: listings[0]._id,
      createdBy: seller._id,
      summary: 'Documented chain of ownership from 1890 Paris gallery to present.',
      events: [
        { date: new Date('1890-01-01'), owner: 'Galerie Durand-Ruel, Paris', source: 'Gallery records', verified: true },
        { date: new Date('1920-06-15'), owner: 'Private Collection, New York', source: 'Estate sale', verified: true },
        { date: new Date('2020-03-01'), owner: 'Sarah Collector', source: 'Private acquisition', verified: false },
      ],
    },
    {
      listingId: listings[1]._id,
      createdBy: seller._id,
      events: [
        { date: new Date('1872-01-01'), owner: 'Ashworth Estate, London', verified: true },
        { date: new Date('1950-01-01'), owner: 'Antique dealer, Edinburgh', verified: true },
      ],
    },
  ]);

  await Valuation.create({
    listingId: listings[0]._id,
    expertId: expert._id,
    estimatedLow: 8000,
    estimatedHigh: 12000,
    conditionReport: 'Canvas shows minor craquelure consistent with age. No restoration detected. Frame original.',
    authenticityOpinion: 'likely_authentic',
    status: 'approved',
  });

  const now = new Date();
  const liveEnd = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const endingSoonEnd = new Date(now.getTime() + 10 * 60 * 1000);
  const upcomingStart = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const [liveAuction, endingSoonAuction, upcomingAuction] = await Auction.create([
    {
      listingId: listings[0]._id,
      sellerId: seller._id,
      state: 'LIVE',
      startPrice: 5000,
      reservePrice: 8000,
      minIncrement: 100,
      currentBid: 5500,
      currentBidderId: buyer._id,
      bidCount: 3,
      version: 3,
      reserveMet: false,
      startTime: new Date(now.getTime() - 60 * 60 * 1000),
      endTime: liveEnd,
      originalEndTime: liveEnd,
    },
    {
      listingId: listings[3]._id,
      sellerId: seller._id,
      state: 'LIVE',
      startPrice: 4000,
      reservePrice: 6000,
      minIncrement: 50,
      currentBid: 4200,
      currentBidderId: buyer2._id,
      bidCount: 2,
      version: 2,
      startTime: new Date(now.getTime() - 30 * 60 * 1000),
      endTime: endingSoonEnd,
      originalEndTime: endingSoonEnd,
    },
    {
      listingId: listings[2]._id,
      sellerId: seller._id,
      state: 'SCHEDULED',
      startPrice: 10000,
      reservePrice: 15000,
      minIncrement: 250,
      startTime: upcomingStart,
      endTime: new Date(upcomingStart.getTime() + 3 * 24 * 60 * 60 * 1000),
      originalEndTime: new Date(upcomingStart.getTime() + 3 * 24 * 60 * 60 * 1000),
    },
  ]);

  listings[0].status = 'in_auction';
  listings[2].status = 'in_auction';
  listings[3].status = 'in_auction';
  await Promise.all(listings.map((l) => l.save()));

  await Bid.create([
    { auctionId: liveAuction._id, bidderId: buyer._id, amount: 5500, isWinning: true, auctionVersion: 3 },
    { auctionId: liveAuction._id, bidderId: buyer2._id, amount: 5400, isWinning: false, auctionVersion: 2 },
    { auctionId: liveAuction._id, bidderId: buyer._id, amount: 5300, isWinning: false, auctionVersion: 1 },
    { auctionId: endingSoonAuction._id, bidderId: buyer2._id, amount: 4200, isWinning: true, auctionVersion: 2 },
    { auctionId: endingSoonAuction._id, bidderId: buyer._id, amount: 4100, isWinning: false, auctionVersion: 1 },
  ]);

  await Watchlist.create({
    userId: buyer._id,
    listingIds: [listings[0]._id, listings[2]._id],
    auctionIds: [liveAuction._id],
  });

  console.log('\n✅ Seed completed successfully!\n');
  console.log('Demo Accounts (password: Demo123! for all):');
  console.log('  Admin:  admin@relique.demo');
  console.log('  Seller: seller@relique.demo');
  console.log('  Expert: expert@relique.demo');
  console.log('  Buyer:  buyer@relique.demo');
  console.log('  Buyer2: buyer2@relique.demo');
  console.log(`\nLive auction IDs: ${liveAuction._id}, ${endingSoonAuction._id}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
