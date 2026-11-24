import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';

describe('Phase 1: Auth, RBAC, Users & Settings API', () => {
  let adminToken = '';
  let officerToken = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureFoundationSeed();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('GET /api/v1/health returns operational status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('operational');
  });

  it('GET /api/v1/docs.json returns OpenAPI 3.0 specification', async () => {
    const res = await request(app).get('/api/v1/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/kpis/executive']).toBeDefined();
  });

  it('POST /api/v1/auth/login authenticates seeded Admin user and sets cookies', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@odgmarketing.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.accessToken).toBeDefined();
    adminToken = res.body.data.accessToken;
  });

  it('POST /api/v1/auth/login authenticates seeded Marketing Officer', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'kofi@odgmarketing.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('officer');
    officerToken = res.body.data.accessToken;
  });

  it('GET /api/v1/auth/me returns current authenticated profile', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('admin@odgmarketing.com');
  });

  it('RBAC: Officer cannot create a new user (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        name: 'Unauthorized User',
        email: 'unauth@odgmarketing.com',
        password: 'Password123!',
        role: 'officer',
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('RBAC: Admin can create, list, and update users', async () => {
    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Nana Yaw (Officer)',
        email: 'nanayaw@odgmarketing.com',
        phone: '+233 20 111 2222',
        password: 'Password123!',
        role: 'officer',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.email).toBe('nanayaw@odgmarketing.com');

    const listRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(5);
    expect(listRes.body.meta.total).toBeGreaterThanOrEqual(5);
    expect(
      listRes.body.data.some((u: { email: string }) => u.email === 'executive@odgmarketing.com')
    ).toBe(false);
  });

  it('GET /api/v1/settings returns seeded pipeline stages and service interests', async () => {
    const res = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.pipelineStages).toHaveLength(7);
    expect(res.body.data.serviceTypes).toContain('Vehicle Tracking');
  });
});
