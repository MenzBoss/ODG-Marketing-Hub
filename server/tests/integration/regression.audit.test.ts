import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';

let adminToken = '';
let officerToken = '';
let adminId = '';
let officerId = '';
let otherOfficerId = '';
let channelId = '';

beforeAll(async () => {
  await connectDatabase();
  await ensureFoundationSeed();

  const adminLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@odgmarketing.com', password: 'Password123!' });
  adminToken = adminLogin.body.data.accessToken;
  adminId = adminLogin.body.data.user._id;

  const officerLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'kofi@odgmarketing.com', password: 'Password123!' });
  officerToken = officerLogin.body.data.accessToken;
  officerId = officerLogin.body.data.user._id;

  const usersRes = await request(app)
    .get('/api/v1/users')
    .set('Authorization', `Bearer ${adminToken}`);
  const abena = usersRes.body.data.find((u: any) => u.email === 'abena@odgmarketing.com');
  otherOfficerId = abena._id;

  const chRes = await request(app)
    .get('/api/v1/channels')
    .set('Authorization', `Bearer ${adminToken}`);
  channelId = chRes.body.data[0]._id;
});

afterAll(async () => {
  await disconnectDatabase();
});

describe('Full-Stack Audit Regression Tests', () => {
  it('PATCH /leads/:id with stage change + tags does not throw Mongoose VersionError (500)', async () => {
    const createRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contactName: 'Version Check Client',
        phone: '+233 55 888 1212',
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
        assignedTo: officerId,
        estimatedValue: 3500,
        tags: ['GPS'],
      });
    expect(createRes.status).toBe(201);
    const leadId = createRes.body.data._id;

    const patchRes = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        estimatedValue: 4200,
        stage: 'Qualified',
        tags: ['GPS', 'Priority'],
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.stage).toBe('Qualified');
    expect(patchRes.body.data.estimatedValue).toBe(4200);
    expect(patchRes.body.data.tags).toEqual(['GPS', 'Priority']);
  });

  it('Regex metacharacter searches (+233, parentheses) do not crash with 500', async () => {
    const [leadsRes, usersRes, campsRes, auditRes] = await Promise.all([
      request(app)
        .get('/api/v1/leads')
        .query({ search: '+233 (24)' })
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/v1/users')
        .query({ search: '+233 (24)' })
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/v1/campaigns')
        .query({ search: 'GPS [2026]+' })
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/v1/audit-logs')
        .query({ search: 'Won (Converted)' })
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    expect(leadsRes.status).toBe(200);
    expect(usersRes.status).toBe(200);
    expect(campsRes.status).toBe(200);
    expect(auditRes.status).toBe(200);
  });

  it('Logging quotation_sent activity with scheduleFollowUp succeeds (no 422)', async () => {
    const leadRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        contactName: 'Quote Client',
        phone: '+233 50 777 6543',
        serviceInterest: 'Fleet Management',
        channel: channelId,
        assignedTo: officerId,
      });
    expect(leadRes.status).toBe(201);

    const actRes = await request(app)
      .post(`/api/v1/leads/${leadRes.body.data._id}/activities`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        type: 'quotation_sent',
        subject: 'Sent 15-vehicle GPS quote',
        scheduleFollowUp: {
          dueDate: '2026-12-10',
          type: 'quotation_sent',
          priority: 'High',
          title: 'Follow up on quote approval',
        },
      });
    expect(actRes.status).toBe(201);
  });

  it('Officer RBAC blocks logging activities or completing follow-ups on another officer lead', async () => {
    const leadRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contactName: 'Other Officer Lead',
        phone: '+233 24 321 9876',
        serviceInterest: 'IT Support',
        channel: channelId,
        assignedTo: otherOfficerId,
      });
    const otherLeadId = leadRes.body.data._id;

    const actRes = await request(app)
      .post(`/api/v1/leads/${otherLeadId}/activities`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ type: 'call', subject: 'Unauthorized call attempt' });
    expect(actRes.status).toBe(403);

    const fuCreateRes = await request(app)
      .post('/api/v1/follow-ups')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        lead: otherLeadId,
        assignedTo: otherOfficerId,
        dueDate: '2026-12-15',
        type: 'call',
        title: 'Abena task',
      });
    expect(fuCreateRes.status).toBe(201);

    const fuPatchRes = await request(app)
      .patch(`/api/v1/follow-ups/${fuCreateRes.body.data._id}/status`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ status: 'completed' });
    expect(fuPatchRes.status).toBe(403);
  });

  it('Invalid ObjectIds and invalid dates return 400 (never 500)', async () => {
    const [badOfficerKpi, badTarget, badDate] = await Promise.all([
      request(app)
        .get('/api/v1/kpis/officer')
        .query({ officerId: 'not-an-object-id' })
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .post('/api/v1/targets')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          periodType: 'monthly',
          year: 2026,
          month: 11,
          scope: 'channel',
          channel: 'bad-id',
          totalLeadsTarget: 20,
        }),
      request(app)
        .get('/api/v1/kpis/executive')
        .query({ preset: 'custom', startDate: 'invalid-date', endDate: '2026-11-23' })
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    expect(badOfficerKpi.status).toBe(400);
    expect(badTarget.status).toBe(400);
    expect(badDate.status).toBe(400);
  });

  it('Admin cannot self-deactivate via PATCH /users/:id and PUT /settings ignores disallowed keys', async () => {
    const selfDeactivate = await request(app)
      .patch(`/api/v1/users/${adminId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(400);

    const settingsRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        key: 'hijacked_key',
        companyName: 'ODG Solutions Test',
        currencyCode: 'GHS',
        currencySymbol: '₵',
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.key).toBe('global');

    // Verify PDF export with ₵ currency symbol completes cleanly
    const pdfRes = await request(app)
      .get('/api/v1/reports/summary/export')
      .query({ format: 'pdf' })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });

  it('POST /auth/logout revokes refreshToken in DB so subsequent /auth/refresh fails', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'manager@odgmarketing.com', password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers['set-cookie'];
    const token = loginRes.body.data.accessToken;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', cookies);
    expect(logoutRes.status).toBe(200);

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies);
    expect(refreshRes.status).toBe(401);
  });
});
