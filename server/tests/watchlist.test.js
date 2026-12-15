import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Listing } from '../src/models/Listing.js';
import { Auction } from '../src/models/Auction.js';
import { Watchlist } from '../src/models/Watchlist.js';
import { Notification } from '../src/models/Notification.js';
import { runAuctionCycle, sendEndingAlerts } from '../src/jobs/auctionJobs.js';

let buyer, listing, auction, api;
beforeEach(async () => {
  const users = await User.create(['buyer','seller'].map(role => ({ role, email: role+'@test.com', passwordHash: 'unused' })));
  buyer = users[0];
  const seller = users[1];
  const token = jwt.sign({ userId: buyer.id }, env.jwt.accessSecret);
  api = (method, path) => request(app)[method]('/api/v1/' + path).set('Authorization', 'Bearer ' + token);
  listing = await Listing.create({ sellerId: seller.id, title: 'Still Life', category: 'painting', description: 'Oil', status: 'approved' });
  const endTime = new Date(Date.now()+600000);
  auction = await Auction.create({ sellerId: seller.id, listingId: listing.id, startPrice: 30, reservePrice: 80, minIncrement: 5,
    startTime: new Date(Date.now()-1000), endTime, originalEndTime: endTime });
});

test('saved listings follow their auction without revealing drafts or reserve prices', async () => {
  await api('post','watchlist/add').send({ auctionId: auction.id }).expect(404);
  await api('post','watchlist/add').send({ listingId: listing.id }).expect(200);
  expect((await api('get','watchlist')).body.auctions).toHaveLength(0);
  await Auction.updateOne({ _id: auction.id }, { state: 'SCHEDULED' });
  await api('post','watchlist/add').send({ auctionId: auction.id }).expect(200);
  const saved = (await api('get','watchlist')).body;
  expect(saved.listings).toHaveLength(1);
  expect(saved.auctions[0].state).toBe('SCHEDULED');
  expect(saved.auctions[0].reservePrice).toBeUndefined();
  await runAuctionCycle();
  await sendEndingAlerts();
  await sendEndingAlerts();
  const inbox = (await api('get','notifications')).body;
  expect(inbox.unreadCount).toBe(2);
  expect(inbox.notifications.map(n => n.type).sort()).toEqual(['auction_ending','auction_open']);
  expect(inbox.notifications.every(n => n.createdAt && n.payload.auctionId === auction.id)).toBe(true);
  await api('patch','notifications/'+inbox.notifications[0]._id+'/read').expect(200);
  expect((await api('get','notifications')).body.unreadCount).toBe(1);
  await api('patch','notifications/read-all').expect(200);
  expect((await api('get','notifications')).body.unreadCount).toBe(0);
});

test('removing an auction also removes older listing subscriptions and stops future alerts', async () => {
  await Auction.updateOne({ _id: auction.id }, { state: 'SCHEDULED' });
  await Watchlist.create({ userId: buyer.id, auctionIds: [auction.id], listingIds: [listing.id] });
  await api('post','watchlist/remove').send({ listingId: listing.id, auctionId: auction.id }).expect(200);
  expect((await api('get','watchlist/check/'+listing.id)).body.isWatching).toBe(false);
  await runAuctionCycle();
  await sendEndingAlerts();
  expect(await Notification.countDocuments()).toBe(0);
  expect((await api('get','watchlist')).body.listings).toHaveLength(0);
});
