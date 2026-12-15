import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Listing } from '../src/models/Listing.js';
import { Auction } from '../src/models/Auction.js';

async function account(name) {
  const user = await User.create({
    email: name + '@example.org', role: 'seller', sellerVerification: { status: 'verified' }, passwordHash: 'unused',
  });
  const token = jwt.sign({ userId: user.id }, env.jwt.accessSecret);
  return { user, api: (method, path) => request(app)[method]('/api/v1/listings/' + path).set('Authorization', 'Bearer ' + token) };
}

test('only one independent successor can be created, including when the seller double clicks', async () => {
  const { user, api } = await account('seller');
  const other = await account('other');
  const original = await Listing.create({
    title: 'Still Life', description: 'Original description', category: 'painting', status: 'unsold',
    sellerId: user.id, estimatedValue: { low: 200, high: 300 }, images: [{ url: '/example.jpg' }],
    terms: [{ action: 'accept', startPrice: 100, reservePrice: 200 }],
  });
  const endTime = new Date(Date.now() - 10000);
  const closed = await Auction.create({
    sellerId: user.id, listingId: original.id, state: 'UNSOLD', startTime: new Date(Date.now() - 50000),
    startPrice: 100, endTime, originalEndTime: endTime, minIncrement: 5, currentBid: 120,
  });
  const route = original.id + '/relist';
  await other.api('post', route).expect(409);
  const results = await Promise.all([api('post', route).expect(200), api('post', route).expect(200)]);
  const draft = results[0].body.listing;
  expect(results[1].body.listing._id).toBe(draft._id);
  expect(draft.status).toBe('draft');
  expect(draft.images[0].url).toBe('/example.jpg');
  expect(draft.estimatedValue?.low).toBeUndefined();
  expect(await Listing.countDocuments({ relistedFrom: original.id })).toBe(1);
  await request(app).get('/api/v1/listings/' + draft._id).expect(404);
  await other.api('get', draft._id).expect(404);
  await api('get', draft._id).expect(200);
  await api('patch', draft._id).send({ title: 'Still Life revised' }).expect(200);
  await api('post', draft._id + '/submit').expect(200);
  expect((await Listing.findById(original.id)).title).toBe('Still Life');
  expect((await Auction.findById(closed.id)).currentBid).toBe(120);
  expect((await Listing.findById(draft._id)).status).toBe('submitted');
  await api('post', draft._id + '/relist').expect(409);
});

test('resubmission clears old approval terms and locks edits during review', async () => {
  const { user, api } = await account('seller');
  const listing = await Listing.create({
    title: 'Clock', description: 'Old', category: 'other', sellerId: user.id,
    status: 'rejected', rejectionReason: 'Please describe repairs', assignedExpertId: user.id,
    terms: [{ action: 'accept', startPrice: 100, reservePrice: 200 }],
  });
  await api('patch', listing.id).send({ description: 'Repaired dial', status: 'approved' }).expect(200);
  await api('post', listing.id + '/submit').expect(200);
  const updated = await Listing.findById(listing.id).select('+terms');
  expect(updated.status).toBe('submitted');
  expect(updated.description).toBe('Repaired dial');
  expect(updated.assignedExpertId).toBeUndefined();
  expect(updated.terms).toBeUndefined();
  expect(updated.rejectionReason).toBeUndefined();
  await api('patch', listing.id).send({ description: 'Later edit' }).expect(409);
});
