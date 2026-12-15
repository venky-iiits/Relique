import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { Listing } from '../src/models/Listing.js';
import { User } from '../src/models/User.js';
import { DemoImage } from '../src/models/DemoImage.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test('demo images are retained only after the owner attaches them to an editable listing', async () => {
  const cloud = env.cloudinary;
  env.cloudinary = { cloudName: '', apiKey: '', apiSecret: '' };
  try {
    const [owner, other] = await User.create(['owner', 'other'].map(name => ({
      role: 'seller', sellerVerification: { status: 'verified' }, passwordHash: 'unused', email: name + '@example.org',
    })));
    const listing = await Listing.create({ sellerId: owner.id, title: 'Canvas', description: 'Oil', category: 'painting' });
    const api = (user, method, path) => request(app)[method]('/api/v1/uploads/' + path)
      .set('Authorization', 'Bearer ' + jwt.sign({ userId: user.id }, env.jwt.accessSecret));
    const upload = await api(owner, 'post', 'images').attach('images', png, 'canvas.png').expect(200);
    const file = upload.body.files[0];
    await request(app).get(file.url).expect(404);
    const attach = user => api(user, 'patch', 'listings/' + listing.id + '/images').send({ images: [file] });
    await attach(other).expect(403);
    await attach(owner).expect(200);
    const image = await request(app).get(file.url).expect(200).expect('Content-Type', /image\/png/);
    expect(image.body).toEqual(png);
    expect((await DemoImage.findOne()).expiresAt).toBeUndefined();
    await Listing.updateOne({ _id: listing.id }, { status: 'submitted' });
    await attach(owner).expect(409);
  } finally {
    env.cloudinary = cloud;
  }
});
