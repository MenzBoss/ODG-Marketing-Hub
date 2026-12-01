import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';

describe('Phase 3: KPI Aggregation Engine, Dashboards & Targets API', () => {
  let managerToken = '';
  let officerToken = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureFoundationSeed();

    const managerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'manager@odgmarketing.com',
      password: 'Password123!',
    });
    managerToken = managerLogin.body.data.accessToken;

    const officerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'kofi@odgmarketing.com',
      password: 'Password123!',
    });
    officerToken = officerLogin.body.data.accessToken;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('GET /api/v1/kpis/executive returns aggregated KPI summary, channel ranking, trend series & funnel', async () => {
    const res = await request(app)
      .get('/api/v1/kpis/executive')
      .query({ preset: 'all', granularity: 'monthly' })
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.summary.totalLeadsAllTime).toBeGreaterThanOrEqual(8);
    expect(res.body.data.summary.revenueWon).toBeGreaterThan(0);
    expect(res.body.data.channelPerformance.length).toBeGreaterThanOrEqual(17);
    expect(res.body.data.pipelineFunnel).toHaveLength(5);
    expect(Array.isArray(res.body.data.trendSeries)).toBe(true);
  });

  it('GET /api/v1/kpis/officer returns personal officer KPIs, follow-up queue & stage breakdown', async () => {
    const res = await request(app)
      .get('/api/v1/kpis/officer')
      .query({ preset: 'all' })
      .set('Authorization', `Bearer ${officerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.myMetrics).toBeDefined();
    expect(res.body.data.teamSummary).toBeDefined();
    expect(Array.isArray(res.body.data.myStageBreakdown)).toBe(true);
  });

  it('GET /api/v1/targets & POST /api/v1/targets computes actual vs target progress', async () => {
    const listRes = await request(app)
      .get('/api/v1/targets')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(listRes.body.data[0].actuals).toBeDefined();
    expect(listRes.body.data[0].attainment).toBeDefined();

    const now = new Date();
    const upsertRes = await request(app)
      .post('/api/v1/targets')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        periodType: 'monthly',
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        scope: 'overall',
        totalLeadsTarget: 80,
        qualifiedLeadsTarget: 45,
        wonLeadsTarget: 20,
        revenueTarget: 35000,
        conversionRateTarget: 25,
        cplTarget: 40,
      });

    expect(upsertRes.status).toBe(201);
    expect(upsertRes.body.data.totalLeadsTarget).toBe(80);
  });
});
