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
  await approve().expect(200);
  expect((await dashboard()).reviews).toHaveLength(0);
});
