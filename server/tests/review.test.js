import { Listing } from '../src/models/Listing.js';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { env } from '../src/config/env.js';

async function account(role) {
  const user = await User.create({ role, email: role + '@example.org', passwordHash: 'unused' });
  const token = jwt.sign({ userId: user.id }, env.jwt.accessSecret);
  return { id: user.id, api: (verb, path) => request(app)[verb]('/api/v1' + path).set('Authorization', 'Bearer ' + token) };
}

test('buyer can reapply, sell and submit a listing for independent expert review', async () => {
  const buyer = await account('buyer');
  const admin = await account('admin');
  const expert = await account('expert');
  const apply = () => buyer.api('post', '/users/seller/verify-request');
  const verify = '/admin/users/' + buyer.id + '/verify-seller';
  await apply().expect(200);
  await apply().expect(409);
  await buyer.api('patch', verify).expect(403);
  await admin.api('patch', verify).send({ decision: 'reject', reason: 'Incomplete profile' }).expect(200);
  await apply().expect(200);
  const dashboard = async () => (await admin.api('get', '/admin/dashboard').expect(200)).body;
  expect((await dashboard()).applicants[0]._id).toBe(buyer.id);
  await admin.api('patch', verify).send({ decision: 'approve' }).expect(200);
  await apply().expect(409);
  await buyer.api('get', '/watchlist').expect(200);
  const { body: { listing } } = await buyer.api('post', '/listings').send({
    title: 'Blue', description: 'Oil on canvas', category: 'painting', status: 'approved',
  }).expect(201);
  expect(listing.status).toBe('draft');
  const path = '/listings/' + listing._id;
  await buyer.api('post', path + '/submit').expect(200);
  expect((await dashboard()).reviews[0].status).toBe('submitted');
  const approve = () => admin.api('patch', '/admin' + path + '/approve');
  await approve().expect(404);
  await admin.api('patch', '/admin' + path + '/assign-expert').send({ expertId: expert.id }).expect(200);
  await expert.api('post', '/valuations').send({
    listingId: listing._id, estimatedLow: 100, estimatedHigh: 200,
    conditionReport: 'Good', authenticityOpinion: 'likely_authentic',
  }).expect(201);
  await approve().expect(404);
  const route = '/valuations/listing/' + listing._id + '/terms';
  const mine = async () => (await buyer.api('get', '/listings/mine').expect(200)).body.listings[0];
  const first = (await mine()).terms[0];
  expect(first.reservePrice).toBe(100);
  expect((await dashboard()).reviews[0].terms[0]._id).toBe(first._id);
  const other = await account('seller');
  await other.api('post', route).send({ action: 'accept', revision: first._id }).expect(404);
  await admin.api('post', route).send({ action: 'accept', revision: first._id }).expect(403);
  const proposal = { action: 'request', revision: first._id, startPrice: 70, reservePrice: 140, note: 'Private note' };
  await buyer.api('post', route).send({ ...proposal, reservePrice: 40 }).expect(400);
  await buyer.api('post', route).send(proposal).expect(200);
  const requested = (await mine()).terms[0];
  await admin.api('post', route).send({ ...proposal, action: 'offer', revision: requested._id, reservePrice: 130 }).expect(200);
  await buyer.api('post', route).send({ action: 'accept', revision: first._id }).expect(409);
  const offer = (await mine()).terms[0];
  await buyer.api('post', route).send({ action: 'accept', revision: offer._id }).expect(200);
  expect((await mine()).terms).toHaveLength(4);
  expect((await buyer.api('get', path).expect(200)).body.listing.terms).toBeUndefined();
  await approve().expect(200);
  const auction = { listingId: listing._id, startPrice: 70, reservePrice: 130, minIncrement: 5,
    startTime: new Date(Date.now()+60000), endTime: new Date(Date.now()+3600000) };
  await admin.api('post', '/admin/auctions').send({ ...auction, reservePrice: 100 }).expect(409);
  const result = await admin.api('post', '/admin/auctions').send(auction).expect(201);
  expect(result.body.auction.reservePrice).toBeUndefined();
  expect(result.body.auction.hasReserve).toBe(true);
  await admin.api('patch', '/admin/auctions/' + result.body.auction._id + '/schedule').expect(200);
  expect((await dashboard()).reviews).toHaveLength(0);
});

test.each(['accept', 'withdraw'])('seller can %s an initial valuation only once', async action => {
  const seller = await account('seller');
  const expert = await account('expert');
  const listing = await Listing.create({
    sellerId: seller.id, assignedExpertId: expert.id, status: 'expert_review',
    title: 'Blue', description: 'Oil on canvas', category: 'painting',
  });
  const report = { listingId: listing.id, estimatedLow: 101, estimatedHigh: 150,
    conditionReport: 'Good', authenticityOpinion: 'likely_authentic' };
  await expert.api('post', '/valuations').send({ ...report, estimatedHigh: 50 }).expect(400);
  await expert.api('post', '/valuations').send(report).expect(201);
  const offer = (await Listing.findById(listing.id).select('+terms')).terms[0];
  expect(offer.startPrice).toBe(50.5);
  const decide = () => seller.api('post', '/valuations/listing/' + listing.id + '/terms')
    .send({ action, revision: offer.id, reservePrice: 1 });
  const results = await Promise.all([decide(), decide()]);
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  const saved = await Listing.findById(listing.id).select('+terms');
  expect(saved.terms[0].reservePrice).toBe(101);
  expect(saved.status).toBe(action === 'accept' ? 'pending_approval' : 'withdrawn');
});
