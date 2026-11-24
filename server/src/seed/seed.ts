import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { User } from '../models/User';
import {
  Setting,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_SERVICE_TYPES,
  DEFAULT_LOSS_REASONS,
} from '../models/Setting';
import { Channel, DEFAULT_CHANNELS } from '../models/Channel';
import { Campaign } from '../models/Campaign';
import { CampaignSpend } from '../models/CampaignSpend';
import { Lead } from '../models/Lead';
import { Activity } from '../models/Activity';
import { FollowUp } from '../models/FollowUp';
import { Target } from '../models/Target';
import { PlannerItem } from '../models/PlannerItem';
import { Notification } from '../models/Notification';
import { AuditLog } from '../models/AuditLog';
import { env } from '../config/env';
import { logger } from '../config/logger';

const FIRST_NAMES = [
  'Kwame', 'Ama', 'Kofi', 'Abena', 'Yaw', 'Akosua', 'Kojo', 'Adwoa', 'Kwabena', 'Yaa',
  'Samuel', 'Grace', 'Ibrahim', 'Evelyn', 'Bernard', 'Linda', 'Richard', 'Patricia', 'Daniel', 'Priscilla',
  'Emmanuel', 'Beatrice', 'Joseph', 'Victoria', 'Michael', 'cynthia', 'David', 'Gifty', 'Isaac', 'comfort',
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
    await Promise.all([
      Lead.deleteMany({}),
      Activity.deleteMany({}),
      FollowUp.deleteMany({}),
      CampaignSpend.deleteMany({}),
      Campaign.deleteMany({}),
      Target.deleteMany({}),
      PlannerItem.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  // 1. Settings
  await Setting.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        companyName: 'ODG Solutions & Tracking Hub',
        companyTagline: 'GPS Vehicle Tracking & Enterprise IT Support Services',
        currencyCode: env.DEFAULT_CURRENCY_CODE,
        currencySymbol: env.DEFAULT_CURRENCY_SYMBOL,
        timezone: env.DEFAULT_TIMEZONE,
        staleLeadDays: 7,
        pipelineStages: DEFAULT_PIPELINE_STAGES,
        serviceTypes: DEFAULT_SERVICE_TYPES,
        lossReasons: DEFAULT_LOSS_REASONS,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Users (Admin, Manager, 3 Officers)
  await User.deleteOne({ email: 'executive@odgmarketing.com' });
  let users = await User.find().lean();
  if (users.length < 5) {
    await User.deleteMany({});
    const passwordHash = await bcrypt.hash('Password123!', 12);
    await User.insertMany([
      {
        name: 'Kwame Mensah (Admin)',
        email: 'admin@odgmarketing.com',
        phone: '+233 24 000 0001',
        passwordHash,
        role: 'admin',
        isActive: true,
      },
      {
        name: 'Ama Osei (Marketing Manager)',
        email: 'manager@odgmarketing.com',
        phone: '+233 24 000 0002',
        passwordHash,
        role: 'manager',
        isActive: true,
      },
      {
        name: 'Kofi Boateng (Marketing Officer)',
        email: 'kofi@odgmarketing.com',
        phone: '+233 24 000 0003',
        passwordHash,
        role: 'officer',
        isActive: true,
      },
      {
        name: 'Abena Asante (Marketing Officer)',
        email: 'abena@odgmarketing.com',
        phone: '+233 24 000 0004',
        passwordHash,
        role: 'officer',
        isActive: true,
      },
      {
        name: 'Kwesi Appiah (Marketing Officer)',
        email: 'kwesi@odgmarketing.com',
        phone: '+233 24 000 0006',
        passwordHash,
        role: 'officer',
        isActive: true,
      },
    ]);
    users = await User.find().lean();
  }

  const manager = users.find((u) => u.role === 'manager') || users[0];
  const officers = users.filter((u) => u.role === 'officer');

  // 3. Channels (17 Default Channels)
  let channels = await Channel.find().lean();
  if (channels.length < 17) {
    for (const ch of DEFAULT_CHANNELS) {
      await Channel.findOneAndUpdate(
        { code: ch.code },
        { $setOnInsert: { ...ch, status: 'active', isDefault: true } },
        { upsert: true }
      );
    }
    channels = await Channel.find().lean();
  }
  const channelByCode = new Map(channels.map((c) => [c.code, c]));

  // 4. Campaigns & 6-Month Spend Entries
  let campaigns = await Campaign.find().lean();
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysAhead = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  if (campaigns.length < 6) {
    await Campaign.deleteMany({});
    await CampaignSpend.deleteMany({});

    const fb = channelByCode.get('facebook')!;
    const ig = channelByCode.get('instagram')!;
    const google = channelByCode.get('google_seo')!;
    const wa = channelByCode.get('whatsapp')!;
    const li = channelByCode.get('linkedin')!;
    const radio = channelByCode.get('radio_tv')!;
    const events = channelByCode.get('events')!;
    const flyers = channelByCode.get('flyers_billboards')!;

    const createdCampaigns = await Campaign.insertMany([
      {
        name: 'Commercial Fleet GPS & Fuel Telemetry Promo',
        channel: fb._id,
        objective: 'Generate 90+ commercial fleet enquiries from haulage & logistics SMEs',
        startDate: daysAgo(150),
        endDate: daysAhead(30),
        budget: 4500,
        status: 'active',
        owner: manager._id,
        notes: 'Facebook & Messenger Lead Ads targeting transport owners.',
      },
      {
        name: 'Google Search High-Intent GPS & IT Support',
        channel: google._id,
        objective: 'Capture top-of-page search demand for car trackers and managed IT SLAs',
        startDate: daysAgo(170),
        budget: 5800,
        status: 'active',
        owner: manager._id,
        notes: 'High-ROI search campaign for commercial fleet & corporate IT keywords.',
      },
      {
        name: 'LinkedIn B2B Managed IT & Networking Outreach',
        channel: li._id,
        objective: 'Acquire 15 corporate annual IT support & structured cabling contracts',
        startDate: daysAgo(120),
        budget: 3400,
        status: 'active',
        owner: officers[0]._id,
        notes: 'Sponsored InMail targeting COOs and IT managers.',
      },
      {
        name: 'Instagram Reels — Smart Car Anti-Theft Cut-Off',
        channel: ig._id,
        objective: 'Drive personal & ride-hailing vehicle owner enquiries via video demos',
        startDate: daysAgo(110),
        budget: 2200,
        status: 'active',
        owner: officers[1]._id,
        notes: 'Short demo reels showing smartphone engine cut-off.',
      },
      {
        name: 'WhatsApp Broadcast — Existing Customer Fleet Upgrade',
        channel: wa._id,
        objective: 'Upsell dashcams & fuel sensors to existing vehicle tracking contacts',
        startDate: daysAgo(90),
        budget: 800,
        status: 'active',
        owner: officers[0]._id,
        notes: 'Direct WhatsApp Business catalog & broadcast campaign.',
      },
      {
        name: 'Morning DriveTime Radio Jingle',
        channel: radio._id,
        objective: 'Mass awareness for vehicle recovery & GPS tracking',
        startDate: daysAgo(140),
        endDate: daysAgo(20),
        budget: 2600,
        status: 'completed',
        owner: manager._id,
      },
      {
        name: 'West Africa Transport & Logistics Expo Booth',
        channel: events._id,
        objective: 'Live fleet dashboard demonstrations at annual trade exhibition',
        startDate: daysAgo(75),
        endDate: daysAgo(68),
        budget: 3000,
        status: 'completed',
        owner: manager._id,
      },
      {
        name: 'Tema Motorway Billboard & Flyer Drive',
        channel: flyers._id,
        objective: 'Target heavy-duty truck corridors entering Tema Port',
        startDate: daysAgo(100),
        budget: 1900,
        status: 'active',
        owner: officers[1]._id,
      },
    ]);

    campaigns = await Campaign.find().lean();

    // Log 24 dated spend entries across the last 6 months
    const spendDocs: any[] = [];
    for (let m = 5; m >= 0; m--) {
      const spendDate = new Date(now.getFullYear(), now.getMonth() - m, 12, 10, 0, 0);
      spendDocs.push(
        {
          campaign: createdCampaigns[0]._id,
          channel: fb._id,
          date: spendDate,
          amount: 550 + (5 - m) * 40,
          note: `Meta Lead Ads monthly billing (Month -${m})`,
          loggedBy: manager._id,
        },
        {
          campaign: createdCampaigns[1]._id,
          channel: google._id,
          date: spendDate,
          amount: 720 + (5 - m) * 55,
          note: `Google Search Ads invoice (Month -${m})`,
          loggedBy: manager._id,
        },
        {
          campaign: createdCampaigns[2]._id,
          channel: li._id,
          date: spendDate,
          amount: 420 + (5 - m) * 25,
          note: `LinkedIn Sponsored Ads (Month -${m})`,
          loggedBy: officers[0]._id,
        },
        {
          campaign: createdCampaigns[3]._id,
          channel: ig._id,
          date: spendDate,
          amount: 280 + (5 - m) * 20,
          note: `Instagram Reels boost (Month -${m})`,
          loggedBy: officers[1]._id,
        }
      );
    }
    await CampaignSpend.insertMany(spendDocs);
  }

  // 5. Generate ~300 Realistic Leads Across 6 Months (showing MoM marketing improvement!)
  const existingLeadCount = await Lead.countDocuments();
  if (existingLeadCount < 50) {
    await Lead.deleteMany({});
    await Activity.deleteMany({});
    await FollowUp.deleteMany({});

    // Weighted channels so top digital/social/referral channels stand out realistically
    const weightedChannelCodes = [
      'google_seo', 'google_seo', 'google_seo',
      'facebook', 'facebook', 'facebook',
      'whatsapp', 'whatsapp', 'whatsapp',
      'referral', 'referral',
      'linkedin', 'linkedin',
      'instagram', 'instagram',
      'website_form', 'website_form',
      'phone_inbound', 'phone_inbound',
      'tiktok',
      'youtube',
      'cold_call',
      'walk_in',
      'flyers_billboards',
      'radio_tv',
      'events',
      'twitter',
      'other',
    ];

    // Monthly lead counts over 6 months (total = 300 leads, growing MoM: 36 -> 42 -> 48 -> 52 -> 58 -> 64)
    const monthlyCounts = [
      { monthsBack: 5, count: 36, winRate: 0.19, qualRate: 0.52 },
      { monthsBack: 4, count: 42, winRate: 0.21, qualRate: 0.56 },
      { monthsBack: 3, count: 48, winRate: 0.25, qualRate: 0.60 },
      { monthsBack: 2, count: 52, winRate: 0.27, qualRate: 0.63 },
      { monthsBack: 1, count: 58, winRate: 0.31, qualRate: 0.67 },
      { monthsBack: 0, count: 64, winRate: 0.34, qualRate: 0.72 },
    ];

    const leadsToInsert: any[] = [];
    let seq = 1001;

    for (const bucket of monthlyCounts) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - bucket.monthsBack, 1);
      const year = mDate.getFullYear();
      const month = mDate.getMonth();
      const maxDay =
        bucket.monthsBack === 0
          ? Math.max(1, now.getDate())
          : new Date(year, month + 1, 0).getDate();

      for (let i = 0; i < bucket.count; i++) {
        const idx = seq - 1001;
        const firstName = FIRST_NAMES[idx % FIRST_NAMES.length];
        const lastName = LAST_NAMES[(idx * 3) % LAST_NAMES.length];
        const contactName = `${firstName} ${lastName}`;
        const hasCompany = idx % 4 !== 0;
        const company = hasCompany ? COMPANIES[idx % COMPANIES.length] : undefined;
        const location = LOCATIONS[idx % LOCATIONS.length];
        const serviceInterest =
          DEFAULT_SERVICE_TYPES[idx % DEFAULT_SERVICE_TYPES.length];

        const chCode = weightedChannelCodes[idx % weightedChannelCodes.length];
        const channelDoc = channelByCode.get(chCode) || channels[0];

        const matchingCampaign = campaigns.find(
          (c) => String(c.channel) === String(channelDoc._id)
        );
        const officer = officers[idx % officers.length];

        const day = 1 + (i % maxDay);
        const createdAt = new Date(year, month, day, 9 + (i % 8), (i * 7) % 60, 0);

        // Realistic deal values by service line
        const baseValues: Record<string, number> = {
          'Fleet Management': 3800,
          'IT Support': 4500,
          Networking: 3200,
          'Vehicle Tracking': 950,
          'Software/Other': 2800,
        };
        const estimatedValue =
          (baseValues[serviceInterest] || 1500) + ((idx * 130) % 2400);

        // Determine pipeline stage based on month's winRate & qualRate
        const ratio = (i + 0.5) / bucket.count;
        let stage = 'New Enquiry';
        if (ratio < bucket.winRate) {
          stage = 'Won (Converted)';
        } else if (ratio < bucket.winRate + 0.12) {
          stage = 'Negotiation';
        } else if (ratio < bucket.winRate + 0.24) {
          stage = 'Demo/Quotation Sent';
        } else if (ratio < bucket.qualRate) {
          stage = 'Qualified';
        } else if (ratio < bucket.qualRate + 0.14) {
          stage = 'Contacted';
        } else if (ratio < 0.90) {
          stage = 'Lost';
        } else {
          stage = 'New Enquiry';
        }

        const isQualified = [
          'Qualified',
          'Demo/Quotation Sent',
          'Negotiation',
          'Won (Converted)',
        ].includes(stage);
        const isWon = stage === 'Won (Converted)';
        const isLost = stage === 'Lost';

        const cycleDays = 4 + (idx % 14);
        const qualifiedAt = isQualified
          ? new Date(Math.min(now.getTime(), createdAt.getTime() + 2 * 86400000))
          : null;
        const wonAt = isWon
          ? new Date(Math.min(now.getTime(), createdAt.getTime() + cycleDays * 86400000))
          : null;
        const lostAt = isLost
          ? new Date(Math.min(now.getTime(), createdAt.getTime() + 6 * 86400000))
          : null;

        const lossReason = isLost
          ? DEFAULT_LOSS_REASONS[idx % DEFAULT_LOSS_REASONS.length]
          : null;

        const stageHistory: any[] = [
          {
            fromStage: null,
            toStage: 'New Enquiry',
            changedBy: officer._id,
            changedByName: officer.name,
            changedAt: createdAt,
            durationInPreviousStageDays: 0,
            note: `Inbound enquiry via ${channelDoc.name}`,
          },
        ];

        if (isQualified && qualifiedAt) {
          stageHistory.push({
            fromStage: 'New Enquiry',
            toStage: 'Qualified',
            changedBy: officer._id,
            changedByName: officer.name,
            changedAt: qualifiedAt,
            durationInPreviousStageDays: 2,
            note: `Validated ${serviceInterest} requirements`,
          });
        }

        if (isWon && wonAt) {
          stageHistory.push({
            fromStage: 'Qualified',
            toStage: 'Won (Converted)',
            changedBy: officer._id,
            changedByName: officer.name,
            changedAt: wonAt,
            durationInPreviousStageDays: Math.max(1, cycleDays - 2),
            note: 'Contract signed and payment received',
          });
        } else if (isLost && lostAt) {
          stageHistory.push({
            fromStage: 'New Enquiry',
            toStage: 'Lost',
            changedBy: officer._id,
            changedByName: officer.name,
            changedAt: lostAt,
            durationInPreviousStageDays: 6,
            note: `Marked lost (${lossReason})`,
          });
        }

        const phoneSuffix = String(1000000 + idx * 17).slice(-7);
        const phone = `+233 24 ${phoneSuffix.slice(0, 3)} ${phoneSuffix.slice(3)}`;
        const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${idx}@${
          company
            ? company.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)
            : 'gmail'
        }.com`;

        leadsToInsert.push({
          leadNumber: `ODG-${String(seq++).padStart(4, '0')}`,
          contactName,
          company,
          phone,
          email,
          location,
          serviceInterest,
          channel: channelDoc._id,
          campaign: matchingCampaign ? matchingCampaign._id : null,
          assignedTo: officer._id,
          estimatedValue,
          actualValue: isWon ? estimatedValue : 0,
          priority: idx % 3 === 0 ? 'High' : idx % 2 === 0 ? 'Medium' : 'Low',
          stage,
          lossReason,
          lossNote: isLost ? `Lost due to ${lossReason?.toLowerCase()} comparison` : null,
          tags: [serviceInterest.split(' ')[0], channelDoc.code],
          notes: `${serviceInterest} enquiry from ${location} via ${channelDoc.name}.`,
          stageHistory,
          qualifiedAt,
          wonAt,
          lostAt,
          lastContactAt: wonAt || qualifiedAt || createdAt,
          createdBy: officer._id,
          createdAt,
          updatedAt: wonAt || lostAt || qualifiedAt || createdAt,
        });
      }
    }

    const insertedLeads = await Lead.insertMany(leadsToInsert);

    // Seed Activities for the most recent 60 leads
    const recentLeads = insertedLeads.slice(-60);
    const activityTypes = [
      'call',
      'whatsapp',
      'demo',
      'quotation_sent',
      'meeting',
      'site_visit',
      'email',
    ] as const;

    const activitiesToInsert = recentLeads.map((l, idx) => ({
      lead: l._id,
      type: activityTypes[idx % activityTypes.length],
      subject: `${activityTypes[idx % activityTypes.length].toUpperCase()}: Discussed ${
        l.serviceInterest
      } package with ${l.contactName}`,
      description: `walked through GPS tracking portal and IT SLA pricing options.`,
      outcome:
        l.stage === 'Won (Converted)'
          ? 'Deal closed and installation scheduled'
          : 'Client reviewing proposal with management',
      performedAt: l.lastContactAt || l.createdAt,
      performedBy: l.assignedTo || officers[0]._id,
    }));

    await Activity.insertMany(activitiesToInsert);

    // Seed Follow-ups (Overdue, Due Today, Upcoming, Completed)
    const activeRecent = insertedLeads
      .filter((l) => !['Won (Converted)', 'Lost'].includes(l.stage))
      .slice(-16);

    const followUpsToInsert = activeRecent.map((l, idx) => {
      const dueDate =
        idx < 4
          ? daysAgo(1 + (idx % 3)) // Overdue
          : idx < 9
          ? now // Due Today
          : daysAhead(1 + (idx % 5)); // Upcoming

      return {
        lead: l._id,
        assignedTo: l.assignedTo || officers[0]._id,
        dueDate,
        type: idx % 2 === 0 ? 'call' : 'whatsapp',
        priority: idx < 6 ? 'High' : 'Medium',
        title: `Follow up with ${l.contactName} on ${l.serviceInterest} quote`,
        notes: `Confirm fleet size and installation date in ${l.location}.`,
        status: idx >= 13 ? 'completed' : 'pending',
        completedAt: idx >= 13 ? now : null,
        createdBy: l.assignedTo || officers[0]._id,
      };
    });

    await FollowUp.insertMany(followUpsToInsert);
  }

  // 6. Targets
  const targetCount = await Target.countDocuments();
  if (targetCount === 0) {
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const curQuarter = Math.floor(now.getMonth() / 3) + 1;
    const fb = channelByCode.get('facebook') || channels[0];
    const google = channelByCode.get('google_seo') || channels[1];

    const targets: any[] = [
      {
        periodType: 'monthly',
        year: curYear,
        month: curMonth,
        quarter: null,
        scope: 'overall',
        channel: null,
        officer: null,
        totalLeadsTarget: 65,
        qualifiedLeadsTarget: 42,
        wonLeadsTarget: 20,
        revenueTarget: 55000,
        conversionRateTarget: 30,
        cplTarget: 45,
        notes: 'Company-wide monthly GPS & IT Support acquisition target',
        updatedBy: manager._id,
      },
      {
        periodType: 'quarterly',
        year: curYear,
        month: null,
        quarter: curQuarter,
        scope: 'overall',
        channel: null,
        officer: null,
        totalLeadsTarget: 180,
        qualifiedLeadsTarget: 115,
        wonLeadsTarget: 55,
        revenueTarget: 160000,
        conversionRateTarget: 30,
        cplTarget: 42,
        notes: 'Quarterly marketing growth target',
        updatedBy: manager._id,
      },
      {
        periodType: 'monthly',
        year: curYear,
        month: curMonth,
        quarter: null,
        scope: 'channel',
        channel: fb._id,
        officer: null,
        totalLeadsTarget: 16,
        qualifiedLeadsTarget: 10,
        wonLeadsTarget: 5,
        revenueTarget: 14000,
        conversionRateTarget: 30,
        cplTarget: 45,
        updatedBy: manager._id,
      },
      {
        periodType: 'monthly',
        year: curYear,
        month: curMonth,
        quarter: null,
        scope: 'channel',
        channel: google._id,
        officer: null,
        totalLeadsTarget: 18,
        qualifiedLeadsTarget: 12,
        wonLeadsTarget: 6,
        revenueTarget: 18000,
        conversionRateTarget: 33,
        cplTarget: 50,
        updatedBy: manager._id,
      },
      ...officers.map((off) => ({
        periodType: 'monthly',
        year: curYear,
        month: curMonth,
        quarter: null,
        scope: 'officer',
        channel: null,
        officer: off._id,
        totalLeadsTarget: 22,
        qualifiedLeadsTarget: 14,
        wonLeadsTarget: 7,
        revenueTarget: 20000,
        conversionRateTarget: 30,
        cplTarget: 0,
        updatedBy: manager._id,
      })),
    ];

    await Target.insertMany(targets);
  }

  // 7. Content & Meeting Planner Sample Schedule
  const plannerCount = await PlannerItem.countDocuments();
  if (plannerCount === 0) {
    const fb = channelByCode.get('facebook');
    const ig = channelByCode.get('instagram');
    const li = channelByCode.get('linkedin');
    const wa = channelByCode.get('whatsapp');
    const sampleLead = await Lead.findOne({ isDeleted: false, stage: { $nin: ['Won (Converted)', 'Lost'] } }).lean();

    const atOffset = (dayOffset: number, hour: number, minute = 0) => {
      const d = new Date(now);
      d.setDate(d.getDate() + dayOffset);
      d.setHours(hour, minute, 0, 0);
      return d;
    };

    await PlannerItem.insertMany([
      {
        itemType: 'content',
        title: 'Instagram Reel: Live Fuel Theft Alert Demo',
        description:
          '30-second clip showing instant mobile fuel-drop alert and remote immobilizer cut-off for commercial vans. CTA: DM "FLEET" for free quote.',
        scheduledAt: atOffset(0, 11, 0),
        status: 'planned',
        assignedTo: officers[1]?._id || manager._id,
        createdBy: manager._id,
        channel: ig?._id || null,
        campaign: campaigns[3]?._id || null,
        contentFormat: 'reel_video',
      },
      {
        itemType: 'meeting',
        title: 'Weekly Marketing & Pipeline Review',
        description:
          'Review channel ROI, follow-up backlog, upcoming promo calendar, and monthly target attainment.',
        scheduledAt: atOffset(0, 15, 0),
        endAt: atOffset(0, 16, 0),
        status: 'planned',
        assignedTo: manager._id,
        createdBy: manager._id,
        meetingType: 'team_sync',
        location: 'Accra Office Boardroom / Google Meet',
        meetingLink: 'https://meet.google.com/odg-weekly-sync',
        attendees: ['Kwame Mensah', 'Ama Osei', 'Kofi Boateng', 'Abena Asante'],
      },
      {
        itemType: 'meeting',
        title: 'GPS Fleet Tracking Live Demo',
        description:
          'Walk through real-time route playback, geofencing alerts, and installation pricing for 12 delivery vans.',
        scheduledAt: atOffset(1, 10, 30),
        endAt: atOffset(1, 11, 30),
        status: 'planned',
        assignedTo: officers[0]?._id || manager._id,
        createdBy: officers[0]?._id || manager._id,
        meetingType: 'client_demo',
        location: 'Tema Industrial Area / Online',
        meetingLink: 'https://meet.google.com/odg-fleet-demo',
        attendees: [sampleLead?.contactName || 'Fleet Operations Lead', 'Kofi Boateng'],
        lead: sampleLead?._id || null,
      },
      {
        itemType: 'content',
        title: 'LinkedIn Carousel: 5 Ways SMEs Cut Fleet Fuel Costs by 20%',
        description:
          'B2B educational carousel targeting logistics managers and corporate transport leads in Ghana.',
        scheduledAt: atOffset(2, 9, 0),
        status: 'in_progress',
        assignedTo: officers[0]?._id || manager._id,
        createdBy: manager._id,
        channel: li?._id || null,
        campaign: campaigns[2]?._id || null,
        contentFormat: 'carousel',
      },
      {
        itemType: 'content',
        title: 'WhatsApp Broadcast: End-of-Month Fleet GPS Promo',
        description:
          'Broadcast special 10% bundle offer on 5+ vehicle GPS installations to warm enquiries.',
        scheduledAt: atOffset(4, 10, 0),
        status: 'planned',
        assignedTo: officers[2]?._id || officers[0]?._id || manager._id,
        createdBy: manager._id,
        channel: wa?._id || null,
        campaign: campaigns[4]?._id || null,
        contentFormat: 'broadcast',
      },
      {
        itemType: 'content',
        title: 'Facebook Customer Story: 24/7 IT Support SLA',
        description:
          'Highlight uptime improvements and rapid on-site response for our managed IT corporate clients.',
        scheduledAt: atOffset(-2, 13, 0),
        status: 'completed',
        completedAt: atOffset(-2, 13, 5),
        assignedTo: manager._id,
        createdBy: manager._id,
        channel: fb?._id || null,
        campaign: campaigns[0]?._id || null,
        contentFormat: 'post',
      },
    ]);
  }

  return {
    users: await User.countDocuments(),
    channels: await Channel.countDocuments(),
    campaigns: await Campaign.countDocuments(),
    leads: await Lead.countDocuments(),
    activities: await Activity.countDocuments(),
    followUps: await FollowUp.countDocuments(),
    targets: await Target.countDocuments(),
  };
}

// Allow running directly via `npm --prefix server run seed`
if (require.main === module) {
  (async () => {
    try {
      await connectDatabase();
      const summary = await seedFullDemoData(true);
      logger.info(
        `Seed complete! Created: ${summary.users} users, ${summary.channels} channels, ${summary.campaigns} campaigns, ${summary.leads} leads, ${summary.activities} activities, ${summary.followUps} follow-ups, ${summary.targets} targets.`
      );
      await disconnectDatabase();
      process.exit(0);
    } catch (err) {
      logger.error('Seed script failed:', err);
      process.exit(1);
    }
  })();
}
