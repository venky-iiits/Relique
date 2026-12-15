import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { User } from '../src/models/User.js';

describe('Auth API', () => {
  test('a first visit without a refresh cookie or body receives 401', async () => {
    const response = await request(app).post('/api/v1/auth/refresh').expect(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  test('registers a new buyer', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'new@test.com', password: 'password123', role: 'buyer', profile: { firstName: 'Test' } });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('new@test.com');
    expect(res.body.accessToken).toBeDefined();
  });

  test('logs in existing user', async () => {
    const hash = await bcrypt.hash('password123', 12);
    await User.create({ email: 'login@test.com', passwordHash: hash, role: 'buyer' });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'login@test.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });

  test('rejects invalid credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'none@test.com', password: 'wrong' });

    expect(res.status).toBe(401);
  });
});
