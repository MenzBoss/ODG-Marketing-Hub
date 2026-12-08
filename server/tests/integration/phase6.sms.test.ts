import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase, prisma } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';
import { env } from '../../src/config/env';

describe('Phase 6: Hubtel Customer SMS (1-to-1, Bulk, RBAC & Activity Auto-Logging)', () => {
  let adminToken = '';
  let managerToken = '';
  let kofiToken = '';
  let kofiLeadId = '';
  let abenaLeadId = '';
  let channelId = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureFoundationSeed();

    const [adminLogin, managerLogin, kofiLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@odgmarketing.com',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'manager@odgmarketing.com',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'kofi@odgmarketing.com',
        password: 'Password123!',
      }),
    ]);

    adminToken = adminLogin.body.data.accessToken;
    managerToken = managerLogin.body.data.accessToken;
    kofiToken = kofiLogin.body.data.accessToken;

    const [kofiUser, abenaUser, ch] = await Promise.all([
      prisma.user.findUnique({ where: { email: 'kofi@odgmarketing.com' } }),
      prisma.user.findUnique({ where: { email: 'abena@odgmarketing.com' } }),
      prisma.channel.findUnique({ where: { code: 'whatsapp' } }),
    ]);
    channelId = ch!.id;

    const kofiLead = await prisma.lead.findFirst({
      where: { assignedToId: kofiUser!.id, isDeleted: false },
    });
    const abenaLead = await prisma.lead.findFirst({
      where: { assignedToId: abenaUser!.id, isDeleted: false },
    });
    kofiLeadId = kofiLead!.id;
    abenaLeadId = abenaLead!.id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('GET /api/v1/sms/status reports Hubtel provider, default Sender ID, and Sandbox mode without keys', async () => {
    const res = await request(app)
      .get('/api/v1/sms/status')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.provider).toBe('hubtel');
    expect(res.body.data.senderId).toBe(env.HUBTEL_SENDER_ID || 'ODGHub');
    expect(res.body.data.mode).toBe('sandbox');
    expect(res.body.data.configured).toBe(false);
  });

  it('Officer can send 1-to-1 SMS to their own lead, normalizing Ghana phone and auto-logging timeline activity', async () => {
    const beforeLead = await prisma.lead.findUnique({ where: { id: kofiLeadId } });
    const beforeCount = await prisma.activity.count({
      where: { leadId: kofiLeadId, type: 'sms' },
    });

    const res = await request(app)
      .post('/api/v1/sms/send')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({
        leadId: kofiLeadId,
        content: 'Hello, following up on your request from ODG Solutions.',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('simulated');
    expect(res.body.data.mode).toBe('sandbox');
    expect(res.body.data.msisdn).toMatch(/^233\d{9}$/);
    expect(res.body.data.content).toBe('Hello, following up on your request from ODG Solutions.');
    expect(res.body.data.segments).toBe(1);
    expect(res.body.data.activityId).toBeTruthy();

    const afterCount = await prisma.activity.count({
      where: { leadId: kofiLeadId, type: 'sms' },
    });
    expect(afterCount).toBe(beforeCount + 1);

    const afterLead = await prisma.lead.findUnique({ where: { id: kofiLeadId } });
    expect(afterLead?.lastContactAt).toBeTruthy();
    if (beforeLead?.lastContactAt) {
      expect(afterLead!.lastContactAt!.getTime()).toBeGreaterThanOrEqual(
        beforeLead.lastContactAt.getTime()
      );
    }
  });

  it('Officer RBAC blocks SMS to another officer lead, ad-hoc phone SMS, and Bulk SMS', async () => {
    const otherLeadRes = await request(app)
      .post('/api/v1/sms/send')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({
        leadId: abenaLeadId,
        content: 'Attempting to message another officer lead.',
      });
    expect(otherLeadRes.status).toBe(403);

    const directPhoneRes = await request(app)
      .post('/api/v1/sms/send')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({
        phone: '0249998877',
        content: 'Direct SMS should be blocked for officers.',
      });
    expect(directPhoneRes.status).toBe(403);

    const bulkPreviewRes = await request(app)
      .post('/api/v1/sms/bulk/preview')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({
        filters: { stage: 'Contacted' },
        content: 'Promo message',
      });
    expect(bulkPreviewRes.status).toBe(403);

    const bulkSendRes = await request(app)
      .post('/api/v1/sms/bulk')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({
        filters: { stage: 'Contacted' },
        content: 'Promo message',
      });
    expect(bulkSendRes.status).toBe(403);
  });

  it('Manager can preview and send personalized Bulk SMS with phone deduplication and timeline logging', async () => {
    // Create two leads with the same phone number sequentially to verify deduplication
    const dupPhone = '0551234567';
    const leadA = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        contactName: 'Ama Duplicate A',
        phone: dupPhone,
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
        stage: 'New Enquiry',
      });
    const leadB = await request(app)
      .post('/api/v1/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        contactName: 'Ama Duplicate B',
        phone: dupPhone,
        serviceInterest: 'Vehicle Tracking',
        channel: channelId,
        stage: 'New Enquiry',
      });

    expect(leadA.status).toBe(201);
    expect(leadB.status).toBe(201);
    const idA = leadA.body.data._id;
    const idB = leadB.body.data._id;

    const previewRes = await request(app)
      .post('/api/v1/sms/bulk/preview')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        leadIds: [idA, idB, abenaLeadId],
        content: 'Hello, our ODG Solutions GPS tracking promo is live this week!',
      });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.matchedLeadCount).toBe(3);
    expect(previewRes.body.data.recipientCount).toBe(2);
    expect(previewRes.body.data.skippedDuplicateCount).toBe(1);

    const bulkRes = await request(app)
      .post('/api/v1/sms/bulk')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        leadIds: [idA, idB, abenaLeadId],
        content: 'Hello, our ODG Solutions GPS tracking promo is live this week!',
      });

    expect(bulkRes.status).toBe(201);
    expect(bulkRes.body.data.recipientCount).toBe(2);
    expect(bulkRes.body.data.simulatedCount).toBe(2);
    expect(bulkRes.body.data.failedCount).toBe(0);

    // Officer SMS history is scoped — Kofi should NOT see Manager's SMS sent to Abena's lead
    const kofiHistory = await request(app)
      .get('/api/v1/sms/messages')
      .set('Authorization', `Bearer ${kofiToken}`);
    expect(kofiHistory.status).toBe(200);
    const kofiLeadIds = kofiHistory.body.data.messages.map((m: any) => m.lead?._id);
    expect(kofiLeadIds).not.toContain(abenaLeadId);

    const managerHistory = await request(app)
      .get('/api/v1/sms/messages')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(managerHistory.status).toBe(200);
    expect(managerHistory.body.data.summary.totalMessages).toBeGreaterThanOrEqual(3);
  });

  it('Hubtel Live gateway sends Basic Auth JSON payload to /send and logs failures cleanly with 502', async () => {
    const prevId = env.HUBTEL_CLIENT_ID;
    const prevSecret = env.HUBTEL_CLIENT_SECRET;
    const prevMode = env.HUBTEL_SMS_MODE;
    const originalFetch = global.fetch;

    try {
      (env as any).HUBTEL_CLIENT_ID = 'test_client_id';
      (env as any).HUBTEL_CLIENT_SECRET = 'test_client_secret';
      (env as any).HUBTEL_SMS_MODE = 'live';

      let capturedUrl = '';
      let capturedHeaders: Record<string, string> = {};
      let capturedBody: any = null;

      global.fetch = jest.fn(async (url: any, init: any) => {
        capturedUrl = String(url);
        capturedHeaders = (init?.headers || {}) as Record<string, string>;
        capturedBody = JSON.parse(init?.body || '{}');
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () =>
            JSON.stringify({
              rate: 0.031,
              messageId: 'hubtel-msg-123',
              status: 0,
              networkId: '62001',
              statusDescription: 'request submitted successfully',
            }),
        } as any;
      }) as any;

      const liveRes = await request(app)
        .post('/api/v1/sms/send')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          leadId: abenaLeadId,
          content: 'Live Hubtel confirmation SMS from ODG Solutions.',
        });

      expect(liveRes.status).toBe(201);
      expect(liveRes.body.data.mode).toBe('live');
      expect(liveRes.body.data.status).toBe('sent');
      expect(liveRes.body.data.providerMessageId).toBe('hubtel-msg-123');
      expect(liveRes.body.data.providerRate).toBe(0.031);
      expect(capturedUrl).toBe('https://sms.hubtel.com/v1/messages/send');
      expect(capturedHeaders.Authorization).toBe(
        `Basic ${Buffer.from('test_client_id:test_client_secret').toString('base64')}`
      );
      expect(capturedBody.From).toBe(env.HUBTEL_SENDER_ID || 'ODGHub');
      expect(capturedBody.To).toMatch(/^233\d{9}$/);

      // Now simulate Hubtel rejecting due to insufficient balance
      const actCountBeforeFail = await prisma.activity.count({
        where: { leadId: abenaLeadId, type: 'sms' },
      });
      global.fetch = jest.fn(async () => ({
        ok: false,
        status: 402,
        statusText: 'Payment Required',
        text: async () =>
          JSON.stringify({
            status: 102,
            statusDescription: 'Insufficient SMS balance',
          }),
      })) as any;

      const failRes = await request(app)
        .post('/api/v1/sms/send')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          leadId: abenaLeadId,
          content: 'Should record failed SMS without false activity.',
        });

      expect(failRes.status).toBe(502);
      expect(failRes.body.success).toBe(false);
      expect(failRes.body.message).toContain('Insufficient SMS balance');
      expect(failRes.body.data.status).toBe('failed');

      const actCountAfterFail = await prisma.activity.count({
        where: { leadId: abenaLeadId, type: 'sms' },
      });
      expect(actCountAfterFail).toBe(actCountBeforeFail);
    } finally {
      (env as any).HUBTEL_CLIENT_ID = prevId;
      (env as any).HUBTEL_CLIENT_SECRET = prevSecret;
      (env as any).HUBTEL_SMS_MODE = prevMode;
      global.fetch = originalFetch;
    }
  });

  it('PUT /api/v1/settings updates smsSenderId and validates Hubtel 11-character limit', async () => {
    const okRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ smsSenderId: 'ODGTrack' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.smsSenderId).toBe('ODGTrack');

    const badRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ smsSenderId: 'ThisSenderIdIsWayTooLong' });
    expect(badRes.status).toBe(422);
  });

  it('SMS Templates CRUD supports one-time default seeding, custom create/edit/delete, and Officer RBAC', async () => {
    // 1. Initial GET seeds the 4 default starters once
    const initialRes = await request(app)
      .get('/api/v1/sms/templates')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(initialRes.status).toBe(200);
    expect(initialRes.body.data).toHaveLength(4);
    const defaultTemplateId = initialRes.body.data[0]._id;

    // 2. Officer cannot edit or delete default starter templates (403)
    const officerEditDefault = await request(app)
      .patch(`/api/v1/sms/templates/${defaultTemplateId}`)
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({ name: 'Hijacked Default' });
    expect(officerEditDefault.status).toBe(403);

    const officerDeleteDefault = await request(app)
      .delete(`/api/v1/sms/templates/${defaultTemplateId}`)
      .set('Authorization', `Bearer ${kofiToken}`);
    expect(officerDeleteDefault.status).toBe(403);

    // 3. Officer can create, edit, and delete their own template
    const officerCreate = await request(app)
      .post('/api/v1/sms/templates')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({
        name: 'Kofi Callback',
        category: 'Follow-up',
        body: 'Hello, Kofi from ODG Solutions checking in on your request.',
      });
    expect(officerCreate.status).toBe(201);
    const kofiTplId = officerCreate.body.data._id;

    // Duplicate name blocked with 409
    const dupCreate = await request(app)
      .post('/api/v1/sms/templates')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'kofi callback',
        category: 'General',
        body: 'Duplicate name test.',
      });
    expect(dupCreate.status).toBe(409);

    const officerUpdateOwn = await request(app)
      .patch(`/api/v1/sms/templates/${kofiTplId}`)
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({ name: 'Kofi Quick Callback', body: 'Hello, calling you shortly!' });
    expect(officerUpdateOwn.status).toBe(200);
    expect(officerUpdateOwn.body.data.name).toBe('Kofi Quick Callback');

    const officerDeleteOwn = await request(app)
      .delete(`/api/v1/sms/templates/${kofiTplId}`)
      .set('Authorization', `Bearer ${kofiToken}`);
    expect(officerDeleteOwn.status).toBe(200);

    // 4. Manager can edit and delete default starter templates
    const managerEditDefault = await request(app)
      .patch(`/api/v1/sms/templates/${defaultTemplateId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'ODG Follow-up Check-in' });
    expect(managerEditDefault.status).toBe(200);
    expect(managerEditDefault.body.data.name).toBe('ODG Follow-up Check-in');

    // Deleting all templates should NOT resurrect defaults on subsequent GET
    const allNow = await request(app)
      .get('/api/v1/sms/templates')
      .set('Authorization', `Bearer ${managerToken}`);
    for (const tpl of allNow.body.data) {
      const del = await request(app)
        .delete(`/api/v1/sms/templates/${tpl._id}`)
        .set('Authorization', `Bearer ${managerToken}`);
      expect(del.status).toBe(200);
    }

    const afterDeleteAll = await request(app)
      .get('/api/v1/sms/templates')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(afterDeleteAll.status).toBe(200);
    expect(afterDeleteAll.body.data).toHaveLength(0);
  });

  it('DELETE /api/v1/sms/messages deletes SMS history by date range with RBAC, status filter, and audit logging', async () => {
    const adminUser = await prisma.user.findUnique({ where: { email: 'admin@odgmarketing.com' } });
    const activitiesBefore = await prisma.activity.count({ where: { type: 'sms' } });

    const [janSent, febSim, marFailed] = await Promise.all([
      prisma.smsMessage.create({
        data: {
          leadId: kofiLeadId,
          recipientName: 'Jan Customer',
          recipientPhone: '0241000001',
          msisdn: '233241000001',
          senderId: 'ODG',
          content: 'January sent SMS',
          segments: 1,
          encoding: 'GSM-7',
          sendType: 'single',
          provider: 'hubtel',
          mode: 'live',
          status: 'sent',
          sentById: adminUser!.id,
          createdAt: new Date('2025-01-10T10:00:00.000Z'),
        },
      }),
      prisma.smsMessage.create({
        data: {
          leadId: kofiLeadId,
          recipientName: 'Feb Customer',
          recipientPhone: '0241000002',
          msisdn: '233241000002',
          senderId: 'ODG',
          content: 'February simulated SMS',
          segments: 1,
          encoding: 'GSM-7',
          sendType: 'single',
          provider: 'hubtel',
          mode: 'sandbox',
          status: 'simulated',
          sentById: adminUser!.id,
          createdAt: new Date('2025-02-15T14:30:00.000Z'),
        },
      }),
      prisma.smsMessage.create({
        data: {
          leadId: abenaLeadId,
          recipientName: 'Mar Customer',
          recipientPhone: '0241000003',
          msisdn: '233241000003',
          senderId: 'ODG',
          content: 'March failed SMS',
          segments: 1,
          encoding: 'GSM-7',
          sendType: 'single',
          provider: 'hubtel',
          mode: 'live',
          status: 'failed',
          sentById: adminUser!.id,
          createdAt: new Date('2025-03-20T09:00:00.000Z'),
        },
      }),
    ]);

    // 1. GET /sms/messages date-range filter returns only messages in Jan–Feb 2025
    const rangeList = await request(app)
      .get('/api/v1/sms/messages')
      .query({ startDate: '2025-01-01', endDate: '2025-02-28' })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(rangeList.status).toBe(200);
    expect(rangeList.body.data.summary.totalMessages).toBe(2);

    // Invalid / reversed date range query rejected with 400
    const badRangeQuery = await request(app)
      .get('/api/v1/sms/messages')
      .query({ startDate: '2025-03-01', endDate: '2025-01-01' })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(badRangeQuery.status).toBe(400);

    // 2. Officer is blocked from deleting SMS history (403)
    const officerDel = await request(app)
      .delete('/api/v1/sms/messages')
      .set('Authorization', `Bearer ${kofiToken}`)
      .send({ startDate: '2025-01-01', endDate: '2025-02-28' });
    expect(officerDel.status).toBe(403);

    // 3. Reversed date range in DELETE body fails validation (422)
    const reversedDel = await request(app)
      .delete('/api/v1/sms/messages')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ startDate: '2025-02-28', endDate: '2025-01-01' });
    expect(reversedDel.status).toBe(422);

    // 4. Manager deletes only simulated messages in Jan–Feb 2025
    const delSim = await request(app)
      .delete('/api/v1/sms/messages')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ startDate: '2025-01-01', endDate: '2025-02-28', status: 'simulated' });
    expect(delSim.status).toBe(200);
    expect(delSim.body.data.deletedCount).toBe(1);

    expect(await prisma.smsMessage.findUnique({ where: { id: febSim.id } })).toBeNull();
    expect(await prisma.smsMessage.findUnique({ where: { id: janSent.id } })).not.toBeNull();
    expect(await prisma.smsMessage.findUnique({ where: { id: marFailed.id } })).not.toBeNull();

    // 5. Admin deletes remaining messages in Jan–Feb 2025 (all statuses); March stays intact
    const delAllJanFeb = await request(app)
      .delete('/api/v1/sms/messages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ startDate: '2025-01-01', endDate: '2025-02-28' });
    expect(delAllJanFeb.status).toBe(200);
    expect(delAllJanFeb.body.data.deletedCount).toBe(1);

    expect(await prisma.smsMessage.findUnique({ where: { id: janSent.id } })).toBeNull();
    expect(await prisma.smsMessage.findUnique({ where: { id: marFailed.id } })).not.toBeNull();

    // Lead CRM SMS activities remain completely untouched
    const activitiesAfter = await prisma.activity.count({ where: { type: 'sms' } });
    expect(activitiesAfter).toBe(activitiesBefore);

    // Audit log recorded the deletion
    const auditEntry = await prisma.auditLog.findFirst({
      where: { action: 'DELETE', entityType: 'SmsMessage' },
      orderBy: { createdAt: 'desc' },
    });
    expect(auditEntry).not.toBeNull();
    expect(auditEntry!.description).toContain('Deleted 1 SMS history record(s)');
  });
});
