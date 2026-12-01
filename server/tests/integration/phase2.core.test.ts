import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';

describe('Phase 2: Channels, Campaigns, Spend, Leads, Stage History & Follow-ups API', () => {
  let managerToken = '';
  let officerToken = '';
  let testChannelId = '';
  let testCampaignId = '';
  let testLeadId = '';
  let testFollowUpId = '';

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

  it('GET /api/v1/channels returns 17 seeded default channels with live metrics', async () => {
    const res = await request(app)
      .get('/api/v1/channels')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(17);
    expect(res.body.data[0].metrics).toBeDefined();
    testChannelId = res.body.data[0]._id;
  });

  it('POST /api/v1/campaigns creates a campaign and POST /:id/spend logs spend', async () => {
    const campRes = await request(app)
      .post('/api/v1/campaigns')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Fleet GPS Demo Campaign',
        channel: testChannelId,
        objective: 'Acquire 30 fleet leads',
        startDate: '2026-11-01',
        budget: 2000,
        status: 'active',
      });

    expect(campRes.status).toBe(201);
    testCampaignId = campRes.body.data._id;

    const spendRes = await request(app)
      .post(`/api/v1/campaigns/${testCampaignId}/spend`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        amount: 450,
        date: '2026-11-10',
        note: 'Initial social media ad spend',
      });

    expect(spendRes.status).toBe(201);
    expect(spendRes.body.data.amount).toBe(450);
  });

  it('POST /api/v1/leads creates a lead with initial stageHistory and detects duplicates', async () => {
    const createRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        contactName: 'Kwabena Ofori',
        company: 'Ofori Haulage Ltd',
        phone: '0249998877',
        email: 'kwabena@oforihaulage.com',
        location: 'Tema',
        serviceInterest: 'Fleet Management',
        channel: testChannelId,
        campaign: testCampaignId,
        estimatedValue: 3600,
        priority: 'High',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.leadNumber).toMatch(/^ODG-/);
    expect(createRes.body.data.stageHistory).toHaveLength(1);
    testLeadId = createRes.body.data._id;

    // Duplicate check
    const dupRes = await request(app)
      .get('/api/v1/leads/check-duplicate')
      .query({ phone: '0249998877' })
      .set('Authorization', `Bearer ${officerToken}`);

    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /api/v1/leads/:id/stage tracks stageHistory, sets qualifiedAt/wonAt, and enforces lossReason on Lost', async () => {
    // Move to Proposal / Negotiation (qualified stage)
    const qualRes = await request(app)
      .patch(`/api/v1/leads/${testLeadId}/stage`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        toStage: 'Proposal / Negotiation',
        note: 'Confirmed 15 trucks requiring GPS tracking',
      });

    expect(qualRes.status).toBe(200);
    expect(qualRes.body.data.stage).toBe('Proposal / Negotiation');
    expect(qualRes.body.data.qualifiedAt).toBeTruthy();
    expect(qualRes.body.data.stageHistory).toHaveLength(2);

    // Attempt to move to Lost WITHOUT lossReason -> should fail with 400
    const badLostRes = await request(app)
      .patch(`/api/v1/leads/${testLeadId}/stage`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        toStage: 'Lost',
      });

    expect(badLostRes.status).toBe(400);

    // Move to Won (Converted)
    const wonRes = await request(app)
      .patch(`/api/v1/leads/${testLeadId}/stage`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        toStage: 'Won (Converted)',
        actualValue: 3800,
        note: 'Contract signed',
      });

    expect(wonRes.status).toBe(200);
    expect(wonRes.body.data.stage).toBe('Won (Converted)');
    expect(wonRes.body.data.wonAt).toBeTruthy();
    expect(wonRes.body.data.actualValue).toBe(3800);
    expect(wonRes.body.data.stageHistory).toHaveLength(3);
  });

  it('POST /api/v1/leads/:id/activities logs activity and schedules a follow-up reminder', async () => {
    const actRes = await request(app)
      .post(`/api/v1/leads/${testLeadId}/activities`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        type: 'call',
        subject: 'Post-onboarding check-in call',
        outcome: 'Scheduled technician installation visit',
        scheduleFollowUp: {
          dueDate: '2026-11-25',
          type: 'site_visit',
          priority: 'High',
          title: 'Verify GPS installation on first 5 trucks',
        },
      });

    expect(actRes.status).toBe(201);

    const followUpsRes = await request(app)
      .get('/api/v1/follow-ups')
      .set('Authorization', `Bearer ${officerToken}`);

    expect(followUpsRes.status).toBe(200);
    expect(followUpsRes.body.data.followUps.length).toBeGreaterThanOrEqual(1);
    testFollowUpId = followUpsRes.body.data.followUps[0]._id;

    const completeRes = await request(app)
      .patch(`/api/v1/follow-ups/${testFollowUpId}/status`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        status: 'completed',
        outcomeNote: 'All 5 trucks fitted and reporting live',
      });

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe('completed');
  });
});
