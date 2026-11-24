export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ODG Marketing Hub — KPI & Lead Pipeline Tracking API',
    version: '1.0.0',
    description:
      'RESTful API for the ODG Vehicle Tracking (GPS) & IT Support Marketing KPI & Lead Pipeline Tracking System. All responses follow the standard envelope `{ success, data, message, meta }`.',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'Version 1 REST API',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'accessToken',
      },
    },
    schemas: {
      StandardResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { type: 'object', nullable: true },
          message: { type: 'string', example: 'Success' },
          meta: {
            type: 'object',
            nullable: true,
            properties: {
              page: { type: 'integer', example: 1 },
              limit: { type: 'integer', example: 25 },
              total: { type: 'integer', example: 300 },
              totalPages: { type: 'integer', example: 12 },
            },
          },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', example: 'admin@odgmarketing.com' },
          password: { type: 'string', example: 'Password123!' },
        },
      },
      CreateLeadRequest: {
        type: 'object',
        required: ['contactName', 'phone', 'serviceInterest', 'channel'],
        properties: {
          contactName: { type: 'string', example: 'Samuel Adjei' },
          company: { type: 'string', example: 'TransGhana Logistics Ltd' },
          phone: { type: 'string', example: '+233 24 411 2233' },
          email: { type: 'string', example: 's.adjei@transghana.com' },
          location: { type: 'string', example: 'Tema Industrial Area' },
          serviceInterest: {
            type: 'string',
            example: 'Fleet Management',
            enum: [
              'Vehicle Tracking',
              'Fleet Management',
              'IT Support',
              'Networking',
              'Software/Other',
            ],
          },
          channel: { type: 'string', description: 'MongoDB ObjectId of source Channel' },
          campaign: {
            type: 'string',
            nullable: true,
            description: 'Optional MongoDB ObjectId of Campaign',
          },
          assignedTo: {
            type: 'string',
            nullable: true,
            description: 'Optional MongoDB ObjectId of assigned Marketing Officer',
          },
          estimatedValue: { type: 'number', example: 4800 },
          priority: { type: 'string', enum: ['Low', 'Medium', 'High'], default: 'Medium' },
          stage: { type: 'string', default: 'New Enquiry' },
          tags: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
        },
      },
      StageChangeRequest: {
        type: 'object',
        required: ['toStage'],
        properties: {
          toStage: {
            type: 'string',
            example: 'Qualified',
            enum: [
              'New Enquiry',
              'Contacted',
              'Qualified',
              'Demo/Quotation Sent',
              'Negotiation',
              'Won (Converted)',
              'Lost',
            ],
          },
          note: { type: 'string', example: 'Confirmed 20-vehicle fleet requirement' },
          lossReason: {
            type: 'string',
            nullable: true,
            description: 'Required when toStage is Lost',
            enum: ['Price', 'Competitor', 'No Response', 'Not Ready', 'Other'],
          },
          actualValue: {
            type: 'number',
            description: 'Final deal value when toStage is Won (Converted)',
          },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }, { cookieAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'API Healthcheck',
        security: [],
        responses: {
          '200': { description: 'Service is operational' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Sign in with email and password (returns JWT & sets httpOnly cookies)',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Authenticated user and access token' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Refresh access token using httpOnly refresh cookie',
        responses: { '200': { description: 'New access token issued' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Clear session cookies and revoke refresh token',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Authentication'],
        summary: 'Get current authenticated user profile',
        responses: { '200': { description: 'Current user profile' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users (RBAC)'],
        summary: 'List team members with role and status filtering',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          {
            name: 'role',
            in: 'query',
            schema: { type: 'string', enum: ['admin', 'manager', 'officer', 'viewer'] },
          },
          { name: 'isActive', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: { '200': { description: 'Paginated user list' } },
      },
      post: {
        tags: ['Users (RBAC)'],
        summary: 'Create new team user (Admin only)',
        responses: { '201': { description: 'User created' }, '403': { description: 'Forbidden' } },
      },
    },
    '/channels': {
      get: {
        tags: ['Marketing Channels'],
        summary: 'List all 17+ marketing channels with aggregated lead, conversion, revenue & spend metrics',
        responses: { '200': { description: 'Channels list with live metrics' } },
      },
      post: {
        tags: ['Marketing Channels'],
        summary: 'Create custom marketing channel (Admin/Manager)',
        responses: { '201': { description: 'Channel created' } },
      },
    },
    '/campaigns': {
      get: {
        tags: ['Campaigns & Spend'],
        summary: 'List marketing campaigns with budget utilization, CPL, CPA, and ROI metrics',
        responses: { '200': { description: 'Campaigns list with KPIs' } },
      },
      post: {
        tags: ['Campaigns & Spend'],
        summary: 'Create a marketing campaign linked to a channel (Admin/Manager)',
        responses: { '201': { description: 'Campaign created' } },
      },
    },
    '/campaigns/{id}/spend': {
      post: {
        tags: ['Campaigns & Spend'],
        summary: 'Log a spend entry against a campaign (Admin/Manager/Officer)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '201': { description: 'Spend entry logged' } },
      },
    },
    '/leads': {
      get: {
        tags: ['Leads & Pipeline'],
        summary: 'List leads with search, channel, stage, officer, service, priority, date range, stale filter & sorting',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'channel', in: 'query', schema: { type: 'string' } },
          { name: 'stage', in: 'query', schema: { type: 'string' } },
          { name: 'assignedTo', in: 'query', schema: { type: 'string' } },
          { name: 'serviceInterest', in: 'query', schema: { type: 'string' } },
          { name: 'priority', in: 'query', schema: { type: 'string' } },
          { name: 'staleOnly', in: 'query', schema: { type: 'boolean' } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'Paginated leads list' } },
      },
      post: {
        tags: ['Leads & Pipeline'],
        summary: 'Create a new lead enquiry with initial stageHistory',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateLeadRequest' },
            },
          },
        },
        responses: { '201': { description: 'Lead created' } },
      },
    },
    '/leads/check-duplicate': {
      get: {
        tags: ['Leads & Pipeline'],
        summary: 'Check for existing leads with matching phone or email',
        parameters: [
          { name: 'phone', in: 'query', schema: { type: 'string' } },
          { name: 'email', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Matching duplicate leads' } },
      },
    },
    '/leads/{id}/stage': {
      patch: {
        tags: ['Leads & Pipeline'],
        summary: 'Transition lead pipeline stage, record stageHistory duration, and enforce lossReason when Lost',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/StageChangeRequest' },
            },
          },
        },
        responses: { '200': { description: 'Lead stage updated' } },
      },
    },
    '/leads/import/preview': {
      post: {
        tags: ['Leads & Pipeline'],
        summary: 'Preview and validate CSV bulk lead import with column mapping and duplicate detection',
        responses: { '200': { description: 'CSV validation preview' } },
      },
    },
    '/leads/import/commit': {
      post: {
        tags: ['Leads & Pipeline'],
        summary: 'Commit validated CSV bulk lead import',
        responses: { '201': { description: 'Bulk import summary' } },
      },
    },
    '/follow-ups': {
      get: {
        tags: ['Activities & Follow-ups'],
        summary: 'List follow-up tasks filtered by bucket (overdue, today, upcoming, completed)',
        parameters: [
          {
            name: 'bucket',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['overdue', 'today', 'upcoming', 'completed', 'all'],
            },
          },
        ],
        responses: { '200': { description: 'Follow-ups and bucket counters' } },
      },
      post: {
        tags: ['Activities & Follow-ups'],
        summary: 'Schedule a new follow-up reminder for a lead',
        responses: { '201': { description: 'Follow-up scheduled' } },
      },
    },
    '/kpis/executive': {
      get: {
        tags: ['KPI Engine & Dashboards'],
        summary: 'Executive KPI Dashboard (12 KPIs + period deltas, channel ranking, trend series, funnel, top officers/campaigns, alerts)',
        parameters: [
          {
            name: 'preset',
            in: 'query',
            schema: {
              type: 'string',
              enum: [
                'today',
                '7d',
                '30d',
                'this_month',
                'last_month',
                'this_quarter',
                'this_year',
                'all',
                'custom',
              ],
            },
          },
          {
            name: 'granularity',
            in: 'query',
            schema: { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
          },
        ],
        responses: { '200': { description: 'Executive dashboard payload' } },
      },
    },
    '/kpis/officer': {
      get: {
        tags: ['KPI Engine & Dashboards'],
        summary: 'Marketing Officer personal KPI dashboard and follow-up queue',
        responses: { '200': { description: 'Officer dashboard payload' } },
      },
    },
    '/targets': {
      get: {
        tags: ['KPI Targets'],
        summary: 'List monthly and quarterly targets with live Actual vs. Target attainment %',
        responses: { '200': { description: 'Targets with live attainment' } },
      },
      post: {
        tags: ['KPI Targets'],
        summary: 'Create or update a monthly/quarterly target (overall, channel, or officer scope)',
        responses: { '201': { description: 'Target saved' } },
      },
    },
    '/reports/{reportType}': {
      get: {
        tags: ['Reports & Exports'],
        summary: 'Generate JSON preview for any of the 9 system reports',
        parameters: [
          {
            name: 'reportType',
            in: 'path',
            required: true,
            schema: {
              type: 'string',
              enum: [
                'summary',
                'channel-performance',
                'campaign-performance',
                'pipeline-funnel',
                'officer-performance',
                'source-trends',
                'lost-leads',
                'activity-followup',
                'master-leads',
              ],
            },
          },
        ],
        responses: { '200': { description: 'Structured report payload' } },
      },
    },
    '/reports/{reportType}/export': {
      get: {
        tags: ['Reports & Exports'],
        summary: 'Export any of the 9 reports as PDF, Excel (.xlsx), or CSV',
        parameters: [
          {
            name: 'reportType',
            in: 'path',
            required: true,
            schema: {
              type: 'string',
              enum: [
                'summary',
                'channel-performance',
                'campaign-performance',
                'pipeline-funnel',
                'officer-performance',
                'source-trends',
                'lost-leads',
                'activity-followup',
                'master-leads',
              ],
            },
          },
          {
            name: 'format',
            in: 'query',
            required: true,
            schema: { type: 'string', enum: ['pdf', 'xlsx', 'csv'] },
          },
        ],
        responses: { '200': { description: 'Streamed binary file download' } },
      },
    },
  },
};
