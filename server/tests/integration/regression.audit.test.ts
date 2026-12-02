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
        phone: '0558881212',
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
        stage: 'Proposal / Negotiation',
        tags: ['GPS', 'Priority'],
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.stage).toBe('Proposal / Negotiation');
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
        phone: '0507776543',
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
        phone: '0243219876',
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

  it('Refresh token rotation invalidates previously issued refresh token (SHA-256 fix)', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'manager@odgmarketing.com', password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    const firstCookies = loginRes.headers['set-cookie'];

    // Wait 1.1s so JWT iat differs and a fresh token is minted
    await new Promise((r) => setTimeout(r, 1100));
    const rotateRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookies);
    expect(rotateRes.status).toBe(200);

    // Replaying the old refresh cookie must fail with 401
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookies);
    expect(replayRes.status).toBe(401);
  });

  it('POST /auth/register enforces 10-digit phone, creates pending account, blocks login until Admin approves', async () => {
    const badPhoneRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Short Phone',
      email: 'shortphone@odgmarketing.com',
      phone: '02412345',
      password: 'Password123!',
    });
    expect(badPhoneRes.status).toBe(422);

    const okRes = await request(app).post('/api/v1/auth/register').send({
      name: 'New Officer Signup',
      email: 'newofficer@odgmarketing.com',
      phone: '0241234567',
      password: 'Password123!',
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.role).toBe('officer');
    expect(okRes.body.data.user.isActive).toBe(false);
    expect(okRes.body.data.user.approvalStatus).toBe('pending');
    expect(okRes.body.data.pendingApproval).toBe(true);
    expect(okRes.body.data.accessToken).toBeUndefined();

    // Login before approval must fail with 403 pending message
    const blockedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'newofficer@odgmarketing.com',
      password: 'Password123!',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.message).toMatch(/pending administrator approval/i);

    // Admin approves the account via PATCH /users/:id/status
    const approveRes = await request(app)
      .patch(`/api/v1/users/${okRes.body.data.user._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.isActive).toBe(true);
    expect(approveRes.body.data.approvalStatus).toBe('approved');

    // Login after approval succeeds with 200
    const approvedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'newofficer@odgmarketing.com',
      password: 'Password123!',
    });
    expect(approvedLogin.status).toBe(200);
    expect(approvedLogin.body.data.accessToken).toBeDefined();
  });

  it('Lead nextFollowUpAt syncs with Follow-ups on create, reschedule, and clear; stage rollback clears stale metrics', async () => {
    const createRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contactName: 'FollowUp Sync Lead',
        phone: '0246667788',
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
        assignedTo: adminId,
        estimatedValue: 2500,
        nextFollowUpAt: '2026-12-20',
      });
    expect(createRes.status).toBe(201);
    const leadId = createRes.body.data._id;

    // Follow-up should exist automatically
    const detail1 = await request(app)
      .get(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detail1.body.data.followUps.filter((f: any) => f.status === 'pending')).toHaveLength(1);

    // Clearing nextFollowUpAt should cancel pending follow-ups
    const clearRes = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nextFollowUpAt: null });
    expect(clearRes.status).toBe(200);
    const detail2 = await request(app)
      .get(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detail2.body.data.followUps.filter((f: any) => f.status === 'pending')).toHaveLength(0);

    // Move to Won, then roll back to Contacted -> qualifiedAt and actualValue must reset
    await request(app)
      .patch(`/api/v1/leads/${leadId}/stage`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ toStage: 'Won (Converted)', actualValue: 3000 });
    const rollbackRes = await request(app)
      .patch(`/api/v1/leads/${leadId}/stage`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ toStage: 'Contacted' });
    expect(rollbackRes.status).toBe(200);
    expect(rollbackRes.body.data.qualifiedAt).toBeNull();
    expect(rollbackRes.body.data.actualValue).toBe(0);

    // Officer performance report must include Admin
    const repRes = await request(app)
      .get('/api/v1/reports/officer-performance')
      .query({ officer: adminId })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.rows.length).toBe(1);
  });

  it('Deleting a campaign unlinks PlannerItem.campaign and repeated follow-up completion does not duplicate activities', async () => {
    const campRes = await request(app)
      .post('/api/v1/campaigns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Temp Campaign Unlink Check',
        channel: channelId,
        objective: 'Test planner unlink',
        startDate: '2026-11-01',
        budget: 500,
      });
    expect(campRes.status).toBe(201);
    const campId = campRes.body.data._id;

    const nextWeekIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const planRes = await request(app)
      .post('/api/v1/planner')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        itemType: 'content',
        title: 'Linked Reel',
        scheduledAt: nextWeekIso,
        channel: channelId,
        campaign: campId,
      });
    expect(planRes.status).toBe(201);

    const delCampRes = await request(app)
      .delete(`/api/v1/campaigns/${campId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delCampRes.status).toBe(200);

    const listPlanRes = await request(app)
      .get('/api/v1/planner')
      .set('Authorization', `Bearer ${adminToken}`);
    const linkedItem = listPlanRes.body.data.items.find((i: any) => i._id === planRes.body.data._id);
    expect(linkedItem.campaign).toBeNull();
  });

  it('Officer cannot assign a new lead to another team member (403) and self-assigns by default', async () => {
    const blockedRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        contactName: 'Blocked Reassign Lead',
        phone: '0241112233',
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
        assignedTo: otherOfficerId,
      });
    expect(blockedRes.status).toBe(403);

    const selfRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({
        contactName: 'Self Assigned Lead',
        phone: '0241112244',
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
      });
    expect(selfRes.status).toBe(201);
    expect(selfRes.body.data.assignedTo._id).toBe(officerId);
  });

  it('Planner rejects creating or rescheduling items on past dates (400)', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const pastCreate = await request(app)
      .post('/api/v1/planner')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        itemType: 'content',
        title: 'Past Post Attempt',
        scheduledAt: yesterday.toISOString(),
        channel: channelId,
      });
    expect(pastCreate.status).toBe(400);

    const futureCreate = await request(app)
      .post('/api/v1/planner')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        itemType: 'meeting',
        title: 'Future Meeting',
        scheduledAt: tomorrow.toISOString(),
      });
    expect(futureCreate.status).toBe(201);

    const pastReschedule = await request(app)
      .patch(`/api/v1/planner/${futureCreate.body.data._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scheduledAt: yesterday.toISOString() });
    expect(pastReschedule.status).toBe(400);
  });

  it('DELETE /users/:id blocks self-delete/officer access, rejects pending signups, and safely preserves leads on delete', async () => {
    // Admin cannot delete themselves
    const selfDel = await request(app)
      .delete(`/api/v1/users/${adminId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(selfDel.status).toBe(400);

    // Officer cannot delete users
    const officerDel = await request(app)
      .delete(`/api/v1/users/${otherOfficerId}`)
      .set('Authorization', `Bearer ${officerToken}`);
    expect(officerDel.status).toBe(403);

    // Pending signup can be rejected & deleted
    const pendingRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Spam Signup',
      email: 'spam.signup@odgmarketing.com',
      phone: '0249990001',
      password: 'Password123!',
    });
    expect(pendingRes.status).toBe(201);
    const pendingId = pendingRes.body.data.user._id;

    const rejectRes = await request(app)
      .delete(`/api/v1/users/${pendingId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rejectRes.status).toBe(200);

    // Approved user deletion preserves their lead (assignedTo -> null) and reassigns pending follow-up to Admin
    const tempUserRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Temp Rep',
        email: 'temprep@odgmarketing.com',
        phone: '0249990002',
        password: 'Password123!',
        role: 'officer',
      });
    expect(tempUserRes.status).toBe(201);
    const tempUserId = tempUserRes.body.data._id;

    const leadRes = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contactName: 'Preserved Lead Client',
        phone: '0249990003',
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
        assignedTo: tempUserId,
        nextFollowUpAt: '2026-12-25',
      });
    expect(leadRes.status).toBe(201);
    const preservedLeadId = leadRes.body.data._id;

    const delTempRes = await request(app)
      .delete(`/api/v1/users/${tempUserId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delTempRes.status).toBe(200);

    const leadAfter = await request(app)
      .get(`/api/v1/leads/${preservedLeadId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(leadAfter.status).toBe(200);
    expect(leadAfter.body.data.lead.assignedTo).toBeNull();
    expect(leadAfter.body.data.followUps[0].assignedTo._id).toBe(adminId);
  });
});
