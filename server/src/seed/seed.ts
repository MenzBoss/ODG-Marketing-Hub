import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { connectDatabase, disconnectDatabase, prisma } from '../config/db';
import {
  DEFAULT_CHANNELS,
  DEFAULT_LOSS_REASONS,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_SERVICE_TYPES,
} from '../constants/defaults';
import { env } from '../config/env';
import { logger } from '../config/logger';

const FIRST_NAMES = [
  'Kwame', 'Ama', 'Kofi', 'Abena', 'Yaw', 'Akosua', 'Kojo', 'Adwoa', 'Kwabena', 'Yaa',
  'Samuel', 'Grace', 'Ibrahim', 'Evelyn', 'Bernard', 'Linda', 'Richard', 'Patricia', 'Daniel', 'Priscilla',
  'Emmanuel', 'Beatrice', 'Joseph', 'Victoria', 'Michael', 'Cynthia', 'David', 'Gifty', 'Isaac', 'Comfort',
];

const LAST_NAMES = [
  'Mensah', 'Osei', 'Boateng', 'Asante', 'Danso', 'Adjei', 'Owusu', 'Mohammed', 'Tetteh', 'Koomson',
  'Boadu', 'Quaye', 'Nkrumah', 'Ofori', 'Appiah', 'Agyemang', 'Darko', 'Acheampong', 'Frimpong', 'Annan',
  'Baffour', 'Gyamfi', 'Sarpong', 'Amponsah', 'Opoku',
];

const COMPANIES = [
  'TransGhana Logistics Ltd', 'Apex Microfinance', 'Northern Haulage Co.', 'MedCare Diagnostics',
  'Koomson Car Rentals', 'Swift Courier Services', 'GoldCoast Construction', 'Ofori Haulage Ltd',
  'Volta River Transport', 'Savannah Agro Exports', 'Accra City Pharmacy Chain', 'Tema Port Clearing Agency',
  'Prime Star Security', 'WestCoast Cold Store', 'Kumasi Timber & Freight', 'Atlantic Oil & Gas Services',
  'Metro Express Delivery', 'Oasis Supermarkets', 'Horizon Engineering', 'Unity Rural Bank',
  'Royal Fleet Executive Cabs', 'BlueWave Telecoms', 'Crown Beverage Distributors', 'Zenith Mining Support',
];

const LOCATIONS = [
  'Accra Central', 'Tema Industrial Area', 'East Legon, Accra', 'Spintex Road, Accra',
  'Kumasi', 'Takoradi', 'Tamale', 'Cape Coast', 'Sunyani', 'Koforidua', 'Tarkwa', 'Ho',
];

const SERVICES = [
  'Vehicle Tracking',
  'Fleet Management',
  'IT Support',
  'Networking',
  'Software/Other',
];

const STAGES_WEIGHTED = [
  'New Enquiry', 'New Enquiry',
  'Contacted', 'Contacted',
  'Proposal / Negotiation', 'Proposal / Negotiation', 'Proposal / Negotiation',
  'Won (Converted)', 'Won (Converted)',
  'Lost',
];

const LOSS_REASONS = ['Price', 'Competitor', 'No Response', 'Not Ready', 'Other'];

export async function seedFullDemoData(resetExisting = false): Promise<{
  users: number;
  channels: number;
  campaigns: number;
  leads: number;
  activities: number;
  followUps: number;
  targets: number;
}> {
  if (resetExisting) {
    await prisma.$transaction([
      prisma.smsMessage.deleteMany(),
      prisma.activity.deleteMany(),
      prisma.followUp.deleteMany(),
      prisma.leadStageHistory.deleteMany(),
      prisma.plannerItem.deleteMany(),
      prisma.lead.deleteMany(),
      prisma.campaignSpend.deleteMany(),
      prisma.campaign.deleteMany(),
      prisma.target.deleteMany(),
      prisma.notification.deleteMany(),
      prisma.auditLog.deleteMany(),
    ]);
  }

  // 1. Settings
  await prisma.setting.upsert({
    where: { key: 'global' },
    create: {
      key: 'global',
      companyName: 'ODG Solutions & Tracking Hub',
      companyTagline: 'GPS Vehicle Tracking & Enterprise IT Support Services',
      currencyCode: env.DEFAULT_CURRENCY_CODE,
      currencySymbol: env.DEFAULT_CURRENCY_SYMBOL,
      timezone: env.DEFAULT_TIMEZONE,
      staleLeadDays: 7,
      smsSenderId: env.HUBTEL_SENDER_ID || 'ODGHub',
      pipelineStages: DEFAULT_PIPELINE_STAGES as unknown as Prisma.InputJsonValue,
      serviceTypes: DEFAULT_SERVICE_TYPES,
      lossReasons: DEFAULT_LOSS_REASONS,
      reportPresets: [] as unknown as Prisma.InputJsonValue,
    },
    update: {},
  });

  // 2. Users (Admin, Manager, 3 Officers)
  await prisma.user.deleteMany({ where: { email: 'executive@odgmarketing.com' } });
  let users = await prisma.user.findMany();
  if (users.length < 5) {
    const passwordHash = await bcrypt.hash('Password123!', 12);
    const desiredUsers = [
      { name: 'Kwame Mensah (Admin)', email: 'admin@odgmarketing.com', phone: '0240000001', role: 'admin' },
      { name: 'Ama Osei (Marketing Manager)', email: 'manager@odgmarketing.com', phone: '0240000002', role: 'manager' },
      { name: 'Kofi Boateng (Marketing Officer)', email: 'kofi@odgmarketing.com', phone: '0240000003', role: 'officer' },
      { name: 'Abena Asante (Marketing Officer)', email: 'abena@odgmarketing.com', phone: '0240000004', role: 'officer' },
      { name: 'Kwesi Appiah (Marketing Officer)', email: 'kwesi@odgmarketing.com', phone: '0240000006', role: 'officer' },
    ];
    for (const u of desiredUsers) {
      await prisma.user.upsert({
        where: { email: u.email },
        create: {
          ...u,
          passwordHash,
          isActive: true,
          approvalStatus: 'approved',
        },
        update: {},
      });
    }
    users = await prisma.user.findMany();
  }

  const manager = users.find((u) => u.role === 'manager') || users[0];
  const officers = users.filter((u) => u.role === 'officer');
  const activeOfficers = officers.length > 0 ? officers : [manager];

  // 3. Channels (17 Default Channels)
  let channels = await prisma.channel.findMany();
  if (channels.length < 17) {
    for (const ch of DEFAULT_CHANNELS) {
      await prisma.channel.upsert({
        where: { code: ch.code },
        create: {
          ...ch,
          status: 'active',
          isDefault: true,
        },
        update: {},
      });
    }
    channels = await prisma.channel.findMany();
  }

  const byCode = new Map(channels.map((c) => [c.code, c]));
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysAhead = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  // 4. Campaigns (10 campaigns across channels)
  const campaignSpecs = [
    { name: 'Commercial Fleet GPS Q3/Q4 Push', code: 'facebook', budget: 4200, status: 'active', start: 150, end: -20 },
    { name: 'Instagram Reels — Car Anti-Theft Cut-Off', code: 'instagram', budget: 2400, status: 'active', start: 120, end: -10 },
    { name: 'TikTok Fleet Fuel Theft Demos', code: 'tiktok', budget: 1900, status: 'active', start: 95, end: -15 },
    { name: 'WhatsApp Business Broadcast Offers', code: 'whatsapp', budget: 900, status: 'active', start: 140, end: -30 },
    { name: 'LinkedIn Corporate IT Retainers', code: 'linkedin', budget: 3500, status: 'active', start: 130, end: -25 },
    { name: 'Google Search — GPS Tracker & IT Support', code: 'google_seo', budget: 5400, status: 'active', start: 170, end: -30 },
    { name: 'Website Quote Landing Page CRO', code: 'website_form', budget: 1400, status: 'active', start: 160, end: -20 },
    { name: 'Accra DriveTime Radio Spots', code: 'radio_tv', budget: 2800, status: 'completed', start: 140, end: 20 },
    { name: 'Industrial Area Flyers & Billboards', code: 'flyers_billboards', budget: 2200, status: 'completed', start: 110, end: 15 },
    { name: 'West Africa Auto & Fleet Expo', code: 'events', budget: 3100, status: 'completed', start: 85, end: 75 },
  ];

  const createdCampaigns = await prisma.$transaction(
    campaignSpecs.map((spec, idx) => {
      const ch = byCode.get(spec.code) || channels[0];
      return prisma.campaign.create({
        data: {
          name: spec.name,
          channelId: ch.id,
          objective: `Drive qualified GPS & IT Support leads via ${ch.name}`,
          startDate: daysAgo(spec.start),
          endDate: spec.end < 0 ? daysAhead(Math.abs(spec.end)) : daysAgo(spec.end),
          budget: spec.budget,
          status: spec.status,
          ownerId: idx % 2 === 0 ? manager.id : activeOfficers[idx % activeOfficers.length].id,
          notes: `6-month growth campaign on ${ch.name}.`,
        },
      });
    })
  );

  // Spend logs across 6 months
  const spendRows: Prisma.CampaignSpendCreateManyInput[] = [];
  for (let m = 0; m < 6; m++) {
    createdCampaigns.forEach((camp, idx) => {
      const amount = Math.round((camp.budget / 6) * (0.75 + ((idx + m) % 4) * 0.1));
      spendRows.push({
        campaignId: camp.id,
        channelId: camp.channelId,
        date: daysAgo(m * 28 + 5 + (idx % 7)),
        amount,
        note: `Monthly ad spend cycle ${6 - m}`,
        loggedById: manager.id,
      });
    });
  }
  await prisma.campaignSpend.createMany({ data: spendRows });

  // 5. Generate 300 realistic leads across 6 months
  const totalLeadsToSeed = 300;
  const leadRows: Prisma.LeadCreateManyInput[] = [];
  const stageHistoryRows: Prisma.LeadStageHistoryCreateManyInput[] = [];
  const activityRows: Prisma.ActivityCreateManyInput[] = [];
  const followUpRows: Prisma.FollowUpCreateManyInput[] = [];

  for (let i = 0; i < totalLeadsToSeed; i++) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 3) % LAST_NAMES.length];
    const company = i % 4 === 0 ? '' : COMPANIES[i % COMPANIES.length];
    const ch = channels[i % channels.length];
    const matchingCamp = createdCampaigns.find((c) => c.channelId === ch.id);
    const officer = activeOfficers[i % activeOfficers.length];
    const service = SERVICES[i % SERVICES.length];
    const stage = STAGES_WEIGHTED[i % STAGES_WEIGHTED.length];
    const priority = i % 5 === 0 ? 'High' : i % 3 === 0 ? 'Low' : 'Medium';

    const ageDays = Math.floor((i / totalLeadsToSeed) * 175) + 1;
    const createdAt = daysAgo(ageDays);
    const estimatedValue =
      service === 'Fleet Management'
        ? 3000 + (i % 6) * 850
        : service === 'IT Support'
          ? 2400 + (i % 5) * 900
          : service === 'Networking'
            ? 2000 + (i % 4) * 700
            : 450 + (i % 7) * 280;

    const isQualified = stage === 'Proposal / Negotiation' || stage === 'Won (Converted)';
    const isWon = stage === 'Won (Converted)';
    const isLost = stage === 'Lost';

    const qualifiedAt = isQualified ? new Date(createdAt.getTime() + 2 * 86400000) : null;
    const wonAt = isWon ? new Date(createdAt.getTime() + (4 + (i % 10)) * 86400000) : null;
    const lostAt = isLost ? new Date(createdAt.getTime() + (3 + (i % 9)) * 86400000) : null;

    const leadId = `cseedlead${String(i + 1).padStart(15, '0')}`;
    const phonePrefix = ['024', '050', '020', '055', '027'][i % 5];
    const phone = `${phonePrefix}${String(1000000 + i * 317).slice(0, 7)}`;

    leadRows.push({
      id: leadId,
      leadNumber: `ODG-${String(2001 + i).padStart(4, '0')}`,
      contactName: `${first} ${last}`,
      company: company || null,
      phone,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.com`,
      location: LOCATIONS[i % LOCATIONS.length],
      serviceInterest: service,
      channelId: ch.id,
      campaignId: matchingCamp ? matchingCamp.id : null,
      assignedToId: officer.id,
      estimatedValue,
      actualValue: isWon ? estimatedValue : 0,
      priority,
      stage,
      lossReason: isLost ? LOSS_REASONS[i % LOSS_REASONS.length] : null,
      lossNote: isLost ? 'Selected alternative offer during review.' : null,
      tags: [service.replace(/\s+/g, '-')],
      notes: `Demo enquiry for ${service} via ${ch.name}.`,
      qualifiedAt,
      wonAt,
      lostAt,
      lastContactAt: new Date(createdAt.getTime() + 86400000),
      createdById: officer.id,
      createdAt,
      updatedAt: wonAt || lostAt || qualifiedAt || createdAt,
    });

    stageHistoryRows.push({
      leadId,
      fromStage: null,
      toStage: 'New Enquiry',
      changedById: officer.id,
      changedByName: officer.name,
      changedAt: createdAt,
      durationInPreviousStageDays: 0,
      note: 'Lead captured',
    });

    if (stage !== 'New Enquiry') {
      stageHistoryRows.push({
        leadId,
        fromStage: 'New Enquiry',
        toStage: stage,
        changedById: officer.id,
        changedByName: officer.name,
        changedAt: wonAt || lostAt || qualifiedAt || new Date(createdAt.getTime() + 86400000),
        durationInPreviousStageDays: 2,
        note: `Moved to ${stage}`,
      });
    }

    if (i < 120) {
      activityRows.push({
        leadId,
        type: i % 3 === 0 ? 'call' : i % 3 === 1 ? 'whatsapp' : 'demo',
        subject: `${service} consultation with ${first} ${last}`,
        outcome: isWon ? 'Approved quotation' : 'Scheduled next step',
        performedAt: new Date(createdAt.getTime() + 86400000),
        performedById: officer.id,
      });
    }

    if (i < 30 && !isWon && !isLost) {
      followUpRows.push({
        leadId,
        assignedToId: officer.id,
        dueDate: i % 3 === 0 ? daysAgo(1) : i % 3 === 1 ? now : daysAhead(2 + (i % 5)),
        type: i % 2 === 0 ? 'call' : 'whatsapp',
        priority,
        title: `Follow up with ${first} ${last} on ${service}`,
        status: 'pending',
        createdById: officer.id,
      });
    }
  }

  await prisma.lead.createMany({ data: leadRows });
  await prisma.leadStageHistory.createMany({ data: stageHistoryRows });
  await prisma.activity.createMany({ data: activityRows });
  await prisma.followUp.createMany({ data: followUpRows });

  // 6. Targets
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const targetRows: Prisma.TargetCreateManyInput[] = [
    {
      periodType: 'monthly',
      year: curYear,
      month: curMonth,
      quarter: null,
      scope: 'overall',
      totalLeadsTarget: 60,
      qualifiedLeadsTarget: 35,
      wonLeadsTarget: 15,
      revenueTarget: 35000,
      conversionRateTarget: 25,
      cplTarget: 45,
      updatedById: manager.id,
    },
    ...activeOfficers.map((off) => ({
      periodType: 'monthly',
      year: curYear,
      month: curMonth,
      quarter: null,
      scope: 'officer',
      officerId: off.id,
      totalLeadsTarget: 20,
      qualifiedLeadsTarget: 12,
      wonLeadsTarget: 5,
      revenueTarget: 12000,
      conversionRateTarget: 25,
      cplTarget: 0,
      updatedById: manager.id,
    })),
  ];
  await prisma.target.createMany({ data: targetRows });

  return {
    users: users.length,
    channels: channels.length,
    campaigns: createdCampaigns.length,
    leads: leadRows.length,
    activities: activityRows.length,
    followUps: followUpRows.length,
    targets: targetRows.length,
  };
}

if (require.main === module) {
  connectDatabase()
    .then(() => seedFullDemoData(true))
    .then((summary) => {
      logger.info('PostgreSQL demo seed complete:', summary);
      return disconnectDatabase();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error('Seed failed:', err);
      process.exit(1);
    });
}
