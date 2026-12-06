import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import env from '../src/config/env.js';

const app = createApp();

describe('Auth API', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  const validUser = {
    name: 'Alice Rivera',
    email: 'alice@example.com',
    password: 'Password123',
  };

  it('registers a new user and returns JWT without passwordHash', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('alice@example.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('rejects duplicate email registration', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('EMAIL_IN_USE');
  });

  it('rejects invalid email and weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'not-an-email',
      password: 'weak',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeTruthy();

    const wrongRes = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: 'WrongPassword123',
    });
    expect(wrongRes.status).toBe(401);
  });

  it('rejects missing, invalid, and expired tokens on protected routes', async () => {
    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.token.here');
    expect(invalid.status).toBe(401);

    const expiredToken = jwt.sign({ sub: '507f1f77bcf86cd799439011' }, env.JWT_SECRET, {
      expiresIn: '-1s',
    });
    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
    expect(expired.body.code).toBe('TOKEN_EXPIRED');
  });

  it('supports forgot-password and reset-password flow', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: validUser.email });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.resetToken;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewPassword456',
    });
    expect(resetRes.status).toBe(200);

    const oldLogin = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: 'NewPassword456',
    });
    expect(newLogin.status).toBe(200);
  });
});
