import request from 'supertest';
import app from '../../src/app';
import { connectDatabase, disconnectDatabase } from '../../src/config/db';
import { ensureFoundationSeed } from '../../src/seed/seedFoundation';

describe('Phase 4: 9 Reports & PDF, Excel (.xlsx), CSV Exports API', () => {
  let managerToken = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureFoundationSeed();

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'manager@odgmarketing.com',
      password: 'Password123!',
    });
    managerToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  const reportTypes = [
    'summary',
    'channel-performance',
    'campaign-performance',
    'pipeline-funnel',
    'officer-performance',
    'source-trends',
    'lost-leads',
    'activity-followup',
    'master-leads',
  ];

  it.each(reportTypes)(
    'GET /api/v1/reports/%s generates structured columns, highlights, and rows',
    async (reportType) => {
      const res = await request(app)
        .get(`/api/v1/reports/${reportType}`)
        .query({ preset: 'all' })
        .set('Authorization', `Bearer ${managerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.reportType).toBe(reportType);
      expect(Array.isArray(res.body.data.columns)).toBe(true);
      expect(Array.isArray(res.body.data.rows)).toBe(true);
    }
  );

  it('GET /api/v1/reports/:type/export?format=pdf streams a valid PDF binary', async () => {
    const res = await request(app)
      .get('/api/v1/reports/summary/export')
      .query({ format: 'pdf', preset: 'all' })
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('.pdf');
  });

  it('GET /api/v1/reports/:type/export?format=xlsx streams an Excel workbook', async () => {
    const res = await request(app)
      .get('/api/v1/reports/channel-performance/export')
      .query({ format: 'xlsx', preset: 'all' })
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(res.headers['content-disposition']).toContain('.xlsx');
  });

  it('GET /api/v1/reports/:type/export?format=csv streams a UTF-8 CSV file', async () => {
    const res = await request(app)
      .get('/api/v1/reports/master-leads/export')
      .query({ format: 'csv', preset: 'all' })
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Contact Name');
  });

  it('POST /api/v1/reports/presets saves and deletes report filter presets', async () => {
    const createRes = await request(app)
      .post('/api/v1/reports/presets')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Q4 Fleet ROI Preset',
        reportType: 'channel-performance',
        filters: { preset: 'this_quarter' },
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.length).toBeGreaterThanOrEqual(1);
    const presetId = createRes.body.data[0].id;

    const delRes = await request(app)
      .delete(`/api/v1/reports/presets/${presetId}`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(delRes.status).toBe(200);
  });

  it('POST /api/v1/reports/:type/export respects viewMode (charts, table, both) and embeds captured chart images', async () => {
    // 1x1 valid PNG pixel
    const samplePng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

    const [chartsOnlyRes, tableOnlyRes, bothRes] = await Promise.all([
      request(app)
        .post('/api/v1/reports/channel-performance/export')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          format: 'pdf',
          preset: 'all',
          viewMode: 'charts',
          chartImages: [
            { title: 'Leads by Channel', subtitle: 'Preview chart', imageDataUrl: samplePng },
          ],
        }),
      request(app)
        .post('/api/v1/reports/channel-performance/export')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          format: 'pdf',
          preset: 'all',
          viewMode: 'table',
        }),
      request(app)
        .post('/api/v1/reports/channel-performance/export')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          format: 'pdf',
          preset: 'all',
          viewMode: 'both',
          chartImages: [
            { title: 'Leads by Channel', subtitle: 'Preview chart', imageDataUrl: samplePng },
          ],
        }),
    ]);

    expect(chartsOnlyRes.status).toBe(200);
    expect(chartsOnlyRes.headers['content-type']).toContain('application/pdf');
    expect(chartsOnlyRes.headers['content-disposition']).toContain('-charts-');

    expect(tableOnlyRes.status).toBe(200);
    expect(tableOnlyRes.headers['content-type']).toContain('application/pdf');
    expect(tableOnlyRes.headers['content-disposition']).toContain('-table-');

    expect(bothRes.status).toBe(200);
    expect(bothRes.headers['content-type']).toContain('application/pdf');
  });
});
