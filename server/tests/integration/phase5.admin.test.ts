import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';
import { seedFullDemoData } from '../../src/seed/seed';

describe('Phase 5: Admin Settings, Audit Logs, Soft-Delete Restore, CSV Bulk Import & 300-Lead Seed', () => {
  let adminToken = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureFoundationSeed();

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@odgmarketing.com',
      password: 'Password123!',
    });
    adminToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('PUT /api/v1/settings updates currency, staleLeadDays, and custom service types', async () => {
    const res = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        companyName: 'ODG GPS & Enterprise IT Hub',
        currencyCode: 'GHS',
        currencySymbol: '₵',
        staleLeadDays: 10,
        serviceTypes: [
          'Vehicle Tracking',
          'Fleet Management',
          'IT Support',
          'Networking',
          'Software/Other',
          'CCTV & Access Control',
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.currencyCode).toBe('GHS');
    expect(res.body.data.staleLeadDays).toBe(10);
    expect(res.body.data.serviceTypes).toContain('CCTV & Access Control');
  });

  it('POST /api/v1/leads/import/preview and /import/commit bulk-imports CSV leads and skips duplicates', async () => {
    const sampleCsv = [
      'Contact Name,Company,Phone,Email,Location,Service Interest,Channel,Estimated Value,Priority,Stage',
      'Kofi Annan,Annan Logistics,0247019001,kofi@annanlogistics.com,Tema,Fleet Management,Google/SEO,4500,High,Proposal / Negotiation',
      'Efua Sutherland,Sutherland Legal,0507019002,efua@sutherland.com,Accra,IT Support,LinkedIn,3200,Medium,New Enquiry',
      'Duplicate Kofi,Annan Logistics,0247019001,kofi@annanlogistics.com,Tema,Fleet Management,Google/SEO,4500,High,Proposal / Negotiation',
    ].join('\n');

    const previewRes = await request(app)
      .post('/api/v1/leads/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: sampleCsv });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.totalRows).toBe(3);
    expect(previewRes.body.data.validRowsCount).toBe(3);
    expect(previewRes.body.data.duplicateRowsCount).toBe(1);

    const commitRes = await request(app)
      .post('/api/v1/leads/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: sampleCsv, skipDuplicates: true });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.data.importedCount).toBe(2);
    expect(commitRes.body.data.skippedDuplicatesCount).toBe(1);
  });

  it('DELETE /api/v1/leads/:id soft-deletes a lead and POST /:id/restore restores it from Trash', async () => {
    const listRes = await request(app)
      .get('/api/v1/leads')
      .set('Authorization', `Bearer ${adminToken}`);
    const leadId = listRes.body.data[0]._id;

    const delRes = await request(app)
      .delete(`/api/v1/leads/${leadId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.isDeleted).toBe(true);

    const trashRes = await request(app)
      .get('/api/v1/leads/trash')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(trashRes.status).toBe(200);
    expect(trashRes.body.data.some((l: any) => l._id === leadId)).toBe(true);

    const restoreRes = await request(app)
      .post(`/api/v1/leads/${leadId}/restore`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.isDeleted).toBe(false);
  });

  it('GET /api/v1/audit-logs returns paginated audit log trail', async () => {
    const res = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(3);
  });

  it('seedFullDemoData generates ~300 realistic leads across 6 months', async () => {
    const summary = await seedFullDemoData(true);
    expect(summary.channels).toBeGreaterThanOrEqual(17);
    expect(summary.leads).toBe(300);
    expect(summary.campaigns).toBeGreaterThanOrEqual(8);
  });
});
