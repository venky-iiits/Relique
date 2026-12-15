import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Listing } from '../src/models/Listing.js';
import { Auction } from '../src/models/Auction.js';
import { Order } from '../src/models/Order.js';
import { Notification } from '../src/models/Notification.js';
import { runAuctionCycle } from '../src/jobs/auctionJobs.js';
import { placeBid } from '../src/services/auctionEngine.service.js';

let api, listing, values, buyer;
const time = ms => new Date(Date.now() + ms).toISOString();

beforeEach(async () => {
  const [admin, seller, participant] = await User.create(['admin','seller','buyer'].map(role => ({
    email: role + '@test.com', role, passwordHash: 'unused',
  })));
  buyer = participant;
  const token = jwt.sign({ userId: admin.id }, env.jwt.accessSecret);
  api = (method, path) => request(app)[method]('/api/v1/admin/' + path).set('Authorization', 'Bearer ' + token);
  listing = await Listing.create({
    sellerId: seller.id, title: 'Harbour', category: 'painting', description: 'Watercolour',
    status: 'approved', terms: [{ action: 'accept', startPrice: 50, reservePrice: 100 }],
  });
  values = { listingId: listing.id, startPrice: 50, reservePrice: 100, minIncrement: 5,
    startTime: time(60000), endTime: time(120000) };
});

async function draft() {
  return (await api('post', 'auctions').send(values).expect(201)).body.auction;
}

test('invalid windows and fractional cents do not leave a draft', async () => {
  for (const change of [{ startTime: time(-1000) }, { endTime: values.startTime }, { minIncrement: 2.345 }]) {
    await api('post', 'auctions').send({ ...values, ...change }).expect(400);
  }
  expect(await Auction.countDocuments()).toBe(0);
});

test('private draft can be recovered, scheduled and revised until bidding starts', async () => {
  const a = await draft();
  const path = 'auctions/' + a._id + '/schedule';
  await api('post', 'auctions').send(values).expect(409);
  await request(app).get('/api/v1/auctions/' + a._id).expect(404);
  expect((await request(app).get('/api/v1/auctions?state=DRAFT')).body.auctions).toHaveLength(0);
  expect((await api('get', 'dashboard')).body.schedule[0].listingId.title).toBe('Harbour');
  await Auction.updateOne({ _id: a._id }, { startTime: time(-10000) });
  await api('patch', path).send({}).expect(400);
  await api('patch', path).send({ startTime: values.startTime, version: 0 }).expect(200);
  const changes = { startTime: time(80000), endTime: time(180000), version: 1, minIncrement: 7 };
  await api('patch', path).send(changes).expect(200);
  await api('patch', path).send(changes).expect(409);
  await runAuctionCycle();
  expect((await Auction.findById(a._id)).state).toBe('SCHEDULED');
  await Auction.updateOne({ _id: a._id }, { startTime: time(-1000) });
  await api('patch', path).send({ ...changes, version: 2 }).expect(409);
  await Promise.all([runAuctionCycle(), runAuctionCycle()]);
  expect((await Auction.findById(a._id)).state).toBe('LIVE');
  await placeBid({ auctionId: a._id, bidderId: buyer.id, amount: 120 });
  await Auction.updateOne({ _id: a._id }, { endTime: time(-1000) });
  await Promise.all([runAuctionCycle(), runAuctionCycle()]);
  const closed = await Auction.findById(a._id);
  expect(closed.state).toBe('PAYMENT_PENDING');
  expect(closed.winnerId.toString()).toBe(buyer.id);
  expect(await Order.countDocuments()).toBe(1);
  await Auction.updateOne({ _id: a._id }, { syncPending: true });
  await runAuctionCycle();
  expect(await Notification.countDocuments({ type: 'auction_won' })).toBe(1);
  expect(await Order.countDocuments()).toBe(1);
  expect((await Auction.findById(a._id)).syncPending).toBeUndefined();
});

test('an entirely missed auction closes unsold without an invoice', async () => {
  const a = await draft();
  await api('patch', 'auctions/' + a._id + '/schedule').send({}).expect(200);
  await Auction.updateOne({ _id: a._id }, { startTime: time(-60000), endTime: time(-1000) });
  await runAuctionCycle();
  expect((await Auction.findById(a._id)).state).toBe('UNSOLD');
  expect((await Listing.findById(listing.id)).status).toBe('unsold');
  expect(await Order.countDocuments()).toBe(0);
});

test('restart repairs a winning auction interrupted before invoice creation', async () => {
  const a = await draft();
  await Auction.updateOne({ _id: a._id }, {
    state: 'PAYMENT_PENDING', winnerId: buyer.id, winningBid: 130, syncPending: true,
  });
  await runAuctionCycle();
  expect((await Listing.findById(listing.id)).status).toBe('sold');
  expect((await Order.findOne({ auctionId: a._id })).amount).toBe(130);
  expect(await Notification.countDocuments({ userId: buyer.id, type: 'auction_won' })).toBe(1);
  expect((await Auction.findById(a._id)).syncPending).toBeUndefined();
});
