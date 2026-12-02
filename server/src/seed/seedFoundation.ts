import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import {
  DEFAULT_CHANNELS,
  DEFAULT_LOSS_REASONS,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_SERVICE_TYPES,
} from '../constants/defaults';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { seedFullDemoData } from './seed';

export async function ensureFoundationSeed(): Promise<void> {
  try {
    if (env.NODE_ENV !== 'test' && env.AUTO_SEED_DEMO_DATA) {
      const leadCount = await prisma.lead.count();
      if (leadCount < 50) {
        const summary = await seedFullDemoData(false);
        logger.info(
          `Auto-seeded ODG Marketing Hub demo dataset (${summary.leads} leads across 6 months, ${summary.channels} channels, ${summary.campaigns} campaigns).`
        );
        return;
      }
    }

    // 1. Ensure Global Settings exist
    const existingSettings = await prisma.setting.findUnique({ where: { key: 'global' } });
    if (!existingSettings) {
      await prisma.setting.create({
        data: {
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
      });
      logger.info('Default system settings initialized.');
    }

    // 2. Ensure Default Admin (and demo RBAC accounts in test/demo mode) exist if no users exist yet
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      const defaultPasswordHash = await bcrypt.hash('Password123!', 12);

      const adminAccount = {
        name: 'Kwame Mensah (Admin)',
        email: 'admin@odgmarketing.com',
        phone: '0240000001',
        passwordHash: defaultPasswordHash,
        role: 'admin',
        isActive: true,
        approvalStatus: 'approved',
      };

      const seedAccounts =
        env.NODE_ENV === 'test' || env.AUTO_SEED_DEMO_DATA
          ? [
              adminAccount,
              {
                name: 'Ama Osei (Marketing Manager)',
                email: 'manager@odgmarketing.com',
                phone: '0240000002',
                passwordHash: defaultPasswordHash,
                role: 'manager',
                isActive: true,
                approvalStatus: 'approved',
              },
              {
                name: 'Kofi Boateng (Marketing Officer)',
                email: 'kofi@odgmarketing.com',
                phone: '0240000003',
                passwordHash: defaultPasswordHash,
                role: 'officer',
                isActive: true,
                approvalStatus: 'approved',
              },
              {
                name: 'Abena Asante (Marketing Officer)',
                email: 'abena@odgmarketing.com',
                phone: '0240000004',
                passwordHash: defaultPasswordHash,
                role: 'officer',
                isActive: true,
                approvalStatus: 'approved',
              },
            ]
          : [adminAccount];

      const createdUsers = await prisma.$transaction(
        seedAccounts.map((acc) => prisma.user.create({ data: acc }))
      );

      await prisma.notification.createMany({
        data: createdUsers.map((u) => ({
          recipientId: u.id,
          type: 'system',
          title: 'Welcome to ODG Marketing Hub',
          message: `Your ${u.role.toUpperCase()} account is active and ready to track GPS & IT Support marketing performance.`,
          link: '/',
          isRead: false,
        })),
      });
      logger.info('Default RBAC users seeded.');
    } else {
      await prisma.user.deleteMany({ where: { email: 'executive@odgmarketing.com' } });
    }

    // 3. Ensure 17 Default Marketing Channels exist
    const channelCount = await prisma.channel.count();
    if (channelCount === 0) {
      await prisma.channel.createMany({
        data: DEFAULT_CHANNELS.map((c) => ({
          ...c,
          status: 'active',
          isDefault: true,
        })),
      });
      logger.info('17 default marketing channels seeded.');
    }

    // 4. Only seed starter demo campaigns, leads, activities, follow-ups & targets in test mode
    //    or when AUTO_SEED_DEMO_DATA=true so production databases stay clean.
    if (env.NODE_ENV !== 'test' && !env.AUTO_SEED_DEMO_DATA) {
      return;
    }

    const leadCount = await prisma.lead.count();
    if (leadCount === 0) {
      const [channels, users] = await Promise.all([
        prisma.channel.findMany(),
        prisma.user.findMany(),
      ]);
      const channelByCode = new Map(channels.map((c) => [c.code, c]));
      const manager = users.find((u) => u.role === 'manager') || users[0];
      const officers = users.filter((u) => u.role === 'officer');
      const officer1 = officers[0] || manager;
      const officer2 = officers[1] || officer1;

      const fbChannel = channelByCode.get('facebook')!;
      const googleChannel = channelByCode.get('google_seo')!;
      const waChannel = channelByCode.get('whatsapp')!;
      const liChannel = channelByCode.get('linkedin')!;
      const radioChannel = channelByCode.get('radio_tv')!;
      const referralChannel = channelByCode.get('referral')!;

      const now = new Date();
      const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
      const daysAhead = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

      const createdCampaigns = await prisma.$transaction([
        prisma.campaign.create({
          data: {
            name: 'Q4 Commercial Fleet GPS Promo',
            channelId: fbChannel.id,
            objective: 'Generate 80+ fleet management enquiries from logistics & transport SMEs',
            startDate: daysAgo(45),
            endDate: daysAhead(15),
            budget: 2500,
            status: 'active',
            ownerId: manager.id,
            notes: 'Targeting fleet owners with 5+ vehicles via Facebook & Messenger Lead Ads.',
          },
        }),
        prisma.campaign.create({
          data: {
            name: 'Google Search — Vehicle Tracker & IT Support',
            channelId: googleChannel.id,
            objective: 'Capture high-intent search queries for GPS car tracking and managed IT',
            startDate: daysAgo(60),
            budget: 3200,
            status: 'active',
            ownerId: manager.id,
            notes: 'High-converting search keywords for GPS installation & office networking.',
          },
        }),
        prisma.campaign.create({
          data: {
            name: 'LinkedIn Corporate IT Retainer Outreach',
            channelId: liChannel.id,
            objective: 'Sign 10 annual corporate IT support & networking contracts',
            startDate: daysAgo(30),
            budget: 1800,
            status: 'active',
            ownerId: officer1.id,
            notes: 'Sponsored InMail & lead forms targeting operations directors.',
          },
        }),
        prisma.campaign.create({
          data: {
            name: 'DriveTime Radio Jingle — Anti-Theft Car GPS',
            channelId: radioChannel.id,
            objective: 'Build mass awareness for personal vehicle anti-theft GPS cut-off',
            startDate: daysAgo(50),
            endDate: daysAgo(5),
            budget: 1500,
            status: 'completed',
            ownerId: manager.id,
            notes: 'Morning commute radio spots with dedicated hotline.',
          },
        }),
      ]);

      await prisma.campaignSpend.createMany({
        data: [
          {
            campaignId: createdCampaigns[0].id,
            channelId: fbChannel.id,
            date: daysAgo(30),
            amount: 850,
            note: 'Meta Ads Month 1 invoice',
            loggedById: manager.id,
          },
          {
            campaignId: createdCampaigns[0].id,
            channelId: fbChannel.id,
            date: daysAgo(10),
            amount: 720,
            note: 'Meta Ads Month 2 mid-cycle boost',
            loggedById: officer1.id,
          },
          {
            campaignId: createdCampaigns[1].id,
            channelId: googleChannel.id,
            date: daysAgo(25),
            amount: 1400,
            note: 'Google Ads CPC billing',
            loggedById: manager.id,
          },
          {
            campaignId: createdCampaigns[2].id,
            channelId: liChannel.id,
            date: daysAgo(15),
            amount: 950,
            note: 'LinkedIn Sponsored Messaging spend',
            loggedById: officer1.id,
          },
          {
            campaignId: createdCampaigns[3].id,
            channelId: radioChannel.id,
            date: daysAgo(40),
            amount: 1500,
            note: 'Full radio slot package',
            loggedById: manager.id,
          },
        ],
      });

      const starterLeads: Prisma.LeadUncheckedCreateInput[] = [
        {
          leadNumber: 'ODG-1001',
          contactName: 'Samuel Adjei',
          company: 'TransGhana Logistics Ltd',
          phone: '0244112233',
          email: 's.adjei@transghana.com',
          location: 'Tema Industrial Area',
          serviceInterest: 'Fleet Management',
          channelId: googleChannel.id,
          campaignId: createdCampaigns[1].id,
          assignedToId: officer1.id,
          estimatedValue: 4800,
          actualValue: 4800,
          priority: 'High',
          stage: 'Won (Converted)',
          tags: ['25-Trucks', 'Fuel-Sensor', 'VIP'],
          notes: 'Converted 25-truck GPS + fuel monitoring package.',
          qualifiedAt: daysAgo(18),
          wonAt: daysAgo(6),
          lastContactAt: daysAgo(6),
          createdById: manager.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: manager.id, changedByName: manager.name, changedAt: daysAgo(22), durationInPreviousStageDays: 0, note: 'Inbound Google Search lead' },
              { fromStage: 'New Enquiry', toStage: 'Contacted', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(18), durationInPreviousStageDays: 4, note: 'Confirmed 25 heavy duty trucks' },
              { fromStage: 'Contacted', toStage: 'Proposal / Negotiation', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(12), durationInPreviousStageDays: 6, note: 'Live dashboard demo & quote sent' },
              { fromStage: 'Proposal / Negotiation', toStage: 'Won (Converted)', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(6), durationInPreviousStageDays: 6, note: 'PO signed and 50% deposit paid' },
            ],
          },
        },
        {
          leadNumber: 'ODG-1002',
          contactName: 'Grace Owusu',
          company: 'Apex Microfinance',
          phone: '0509887766',
          email: 'grace.owusu@apexmf.com',
          location: 'Accra Central',
          serviceInterest: 'IT Support',
          channelId: liChannel.id,
          campaignId: createdCampaigns[2].id,
          assignedToId: officer2.id,
          estimatedValue: 6500,
          actualValue: 0,
          priority: 'High',
          stage: 'Proposal / Negotiation',
          tags: ['Annual-SLA', '3-Branches'],
          notes: 'Negotiating 12-month managed IT support & firewall setup for 3 branches.',
          qualifiedAt: daysAgo(10),
          lastContactAt: daysAgo(1),
          nextFollowUpAt: now,
          createdById: officer2.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(14), durationInPreviousStageDays: 0 },
              { fromStage: 'New Enquiry', toStage: 'Contacted', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(10), durationInPreviousStageDays: 4 },
              { fromStage: 'Contacted', toStage: 'Proposal / Negotiation', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(3), durationInPreviousStageDays: 7, note: 'Reviewing SLA terms with board' },
            ],
          },
        },
        {
          leadNumber: 'ODG-1003',
          contactName: 'Ibrahim Mohammed',
          company: 'Northern Haulage Co.',
          phone: '0205558899',
          email: 'ibrahim@northernhaulage.com',
          location: 'Kumasi',
          serviceInterest: 'Vehicle Tracking',
          channelId: fbChannel.id,
          campaignId: createdCampaigns[0].id,
          assignedToId: officer1.id,
          estimatedValue: 2200,
          actualValue: 0,
          priority: 'High',
          stage: 'Proposal / Negotiation',
          tags: ['10-Vans', 'Meta-Lead'],
          notes: 'Sent quotation for 10 delivery vans with remote engine immobilizer.',
          qualifiedAt: daysAgo(5),
          lastContactAt: daysAgo(2),
          nextFollowUpAt: daysAgo(1),
          createdById: officer1.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(8), durationInPreviousStageDays: 0 },
              { fromStage: 'New Enquiry', toStage: 'Contacted', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(5), durationInPreviousStageDays: 3 },
              { fromStage: 'Contacted', toStage: 'Proposal / Negotiation', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(2), durationInPreviousStageDays: 3 },
            ],
          },
        },
        {
          leadNumber: 'ODG-1004',
          contactName: 'Dr. Evelyn Tetteh',
          company: 'MedCare Diagnostics',
          phone: '0243334411',
          email: 'etetteh@medcaregh.org',
          location: 'East Legon, Accra',
          serviceInterest: 'Networking',
          channelId: referralChannel.id,
          campaignId: null,
          assignedToId: officer2.id,
          estimatedValue: 3400,
          actualValue: 3400,
          priority: 'Medium',
          stage: 'Won (Converted)',
          tags: ['Structured-Cabling', 'Referral'],
          notes: 'Referred by existing client; full clinic LAN & Wi-Fi 6 deployment.',
          qualifiedAt: daysAgo(15),
          wonAt: daysAgo(4),
          lastContactAt: daysAgo(4),
          createdById: officer2.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(16), durationInPreviousStageDays: 0 },
              { fromStage: 'New Enquiry', toStage: 'Proposal / Negotiation', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(15), durationInPreviousStageDays: 1 },
              { fromStage: 'Proposal / Negotiation', toStage: 'Won (Converted)', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(4), durationInPreviousStageDays: 11 },
            ],
          },
        },
        {
          leadNumber: 'ODG-1005',
          contactName: 'Bernard Koomson',
          company: 'Koomson Car Rentals',
          phone: '0557771212',
          email: 'bernard@koomsonrentals.com',
          location: 'Takoradi',
          serviceInterest: 'Vehicle Tracking',
          channelId: waChannel.id,
          campaignId: null,
          assignedToId: officer1.id,
          estimatedValue: 1800,
          actualValue: 0,
          priority: 'Medium',
          stage: 'Proposal / Negotiation',
          tags: ['Car-Rental', 'Geofencing'],
          notes: 'Needs geofencing alerts when rental vehicles cross regional borders.',
          qualifiedAt: daysAgo(3),
          lastContactAt: daysAgo(3),
          nextFollowUpAt: daysAhead(2),
          createdById: officer1.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(6), durationInPreviousStageDays: 0 },
              { fromStage: 'New Enquiry', toStage: 'Contacted', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(5), durationInPreviousStageDays: 1 },
              { fromStage: 'Contacted', toStage: 'Proposal / Negotiation', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(3), durationInPreviousStageDays: 2 },
            ],
          },
        },
        {
          leadNumber: 'ODG-1006',
          contactName: 'Linda Boadu',
          company: 'Swift Courier Services',
          phone: '0278901122',
          email: 'linda@swiftcourier.com',
          location: 'Spintex Road, Accra',
          serviceInterest: 'Fleet Management',
          channelId: fbChannel.id,
          campaignId: createdCampaigns[0].id,
          assignedToId: officer2.id,
          estimatedValue: 1500,
          actualValue: 0,
          priority: 'Medium',
          stage: 'Contacted',
          tags: ['Motorbikes', 'Courier'],
          notes: 'Interested in waterproof GPS trackers for 12 dispatch motorbikes.',
          lastContactAt: daysAgo(2),
          nextFollowUpAt: now,
          createdById: officer2.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(4), durationInPreviousStageDays: 0 },
              { fromStage: 'New Enquiry', toStage: 'Contacted', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(2), durationInPreviousStageDays: 2 },
            ],
          },
        },
        {
          leadNumber: 'ODG-1007',
          contactName: 'Richard Quaye',
          company: '',
          phone: '0246009090',
          email: 'rquaye@gmail.com',
          location: 'Dansoman, Accra',
          serviceInterest: 'Vehicle Tracking',
          channelId: radioChannel.id,
          campaignId: createdCampaigns[3].id,
          assignedToId: officer1.id,
          estimatedValue: 350,
          actualValue: 0,
          priority: 'Low',
          stage: 'New Enquiry',
          tags: ['Personal-SUV', 'Radio-Promo'],
          notes: 'Heard DriveTime radio spot; wants anti-theft tracker for Toyota Prado.',
          createdById: officer1.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer1.id, changedByName: officer1.name, changedAt: daysAgo(1), durationInPreviousStageDays: 0 },
            ],
          },
        },
        {
          leadNumber: 'ODG-1008',
          contactName: 'Patrick Nkrumah',
          company: 'GoldCoast Construction',
          phone: '0209113344',
          email: 'pnkrumah@gcconstruction.com',
          location: 'Tarkwa',
          serviceInterest: 'Fleet Management',
          channelId: googleChannel.id,
          campaignId: createdCampaigns[1].id,
          assignedToId: officer2.id,
          estimatedValue: 5200,
          actualValue: 0,
          priority: 'High',
          stage: 'Lost',
          lossReason: 'Price',
          lossNote: 'Went with cheaper basic tracker without fuel telemetry.',
          tags: ['Excavators', 'Mining'],
          qualifiedAt: daysAgo(20),
          lostAt: daysAgo(7),
          lastContactAt: daysAgo(7),
          createdById: officer2.id,
          stageHistory: {
            create: [
              { fromStage: null, toStage: 'New Enquiry', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(25), durationInPreviousStageDays: 0 },
              { fromStage: 'New Enquiry', toStage: 'Proposal / Negotiation', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(20), durationInPreviousStageDays: 5 },
              { fromStage: 'Proposal / Negotiation', toStage: 'Lost', changedById: officer2.id, changedByName: officer2.name, changedAt: daysAgo(7), durationInPreviousStageDays: 13, note: 'Lost on price comparison' },
            ],
          },
        },
      ];

      const insertedLeads = await prisma.$transaction(
        starterLeads.map((data) => prisma.lead.create({ data }))
      );

      await prisma.activity.createMany({
        data: [
          {
            leadId: insertedLeads[0].id,
            type: 'demo',
            subject: 'Live Fleet Tracking Portal Demo',
            description: 'Walked operations team through live GPS map, geofencing, and fuel theft alerts.',
            outcome: 'Client requested formal pro-forma invoice for 25 trucks.',
            performedAt: daysAgo(12),
            performedById: officer1.id,
          },
          {
            leadId: insertedLeads[1].id,
            type: 'meeting',
            subject: 'IT Infrastructure Site Audit at Head Office',
            description: 'Inspected server rack, firewall, and branch VPN links.',
            outcome: 'Submitted annual SLA proposal; follow-up scheduled for today.',
            performedAt: daysAgo(3),
            performedById: officer2.id,
          },
          {
            leadId: insertedLeads[2].id,
            type: 'quotation_sent',
            subject: 'Sent Quotation #QT-2026-089 for 10 Delivery Vans',
            description: 'Included bulk installation discount and 1-year mobile app subscription.',
            outcome: 'Awaiting MD sign-off.',
            performedAt: daysAgo(2),
            performedById: officer1.id,
          },
        ],
      });

      await prisma.followUp.createMany({
        data: [
          {
            leadId: insertedLeads[2].id,
            assignedToId: officer1.id,
            dueDate: daysAgo(1),
            type: 'call',
            priority: 'High',
            title: 'Follow up with Ibrahim on 10-van quotation approval',
            notes: 'Confirm installation schedule for Kumasi depot.',
            status: 'pending',
            createdById: officer1.id,
          },
          {
            leadId: insertedLeads[1].id,
            assignedToId: officer2.id,
            dueDate: now,
            type: 'meeting',
            priority: 'High',
            title: 'Final SLA review call with Grace Owusu (Apex Microfinance)',
            notes: 'Address response-time SLA question.',
            status: 'pending',
            createdById: officer2.id,
          },
          {
            leadId: insertedLeads[5].id,
            assignedToId: officer2.id,
            dueDate: now,
            type: 'whatsapp',
            priority: 'Medium',
            title: 'Send motorbike GPS brochure & pricing via WhatsApp',
            notes: 'Include sample tracking video.',
            status: 'pending',
            createdById: officer2.id,
          },
          {
            leadId: insertedLeads[4].id,
            assignedToId: officer1.id,
            dueDate: daysAhead(2),
            type: 'demo',
            priority: 'Medium',
            title: 'Online demo of regional geofence alerts for Koomson Car Rentals',
            notes: 'Zoom link to be shared.',
            status: 'pending',
            createdById: officer1.id,
          },
        ],
      });

      logger.info('Starter campaigns, spend logs, leads, activities, and follow-ups seeded.');
    }

    // 5. Ensure Default KPI Targets exist
    const targetCount = await prisma.target.count();
    if (targetCount === 0) {
      const [users, channels] = await Promise.all([
        prisma.user.findMany(),
        prisma.channel.findMany(),
      ]);
      const manager = users.find((u) => u.role === 'manager') || users[0];
      const officers = users.filter((u) => u.role === 'officer');
      const fbChannel = channels.find((c) => c.code === 'facebook') || channels[0];
      const googleChannel = channels.find((c) => c.code === 'google_seo') || channels[1];

      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const curQuarter = Math.floor(now.getMonth() / 3) + 1;

      const defaultTargets: Prisma.TargetCreateManyInput[] = [
        {
          periodType: 'monthly',
          year: curYear,
          month: curMonth,
          quarter: null,
          scope: 'overall',
          channelId: null,
          officerId: null,
          totalLeadsTarget: 60,
          qualifiedLeadsTarget: 35,
          wonLeadsTarget: 15,
          revenueTarget: 28000,
          conversionRateTarget: 25,
          cplTarget: 45,
          notes: 'Company-wide monthly GPS & IT Support acquisition target',
          updatedById: manager.id,
        },
        {
          periodType: 'quarterly',
          year: curYear,
          month: null,
          quarter: curQuarter,
          scope: 'overall',
          channelId: null,
          officerId: null,
          totalLeadsTarget: 180,
          qualifiedLeadsTarget: 105,
          wonLeadsTarget: 45,
          revenueTarget: 85000,
          conversionRateTarget: 25,
          cplTarget: 42,
          notes: 'Quarterly growth target across all channels',
          updatedById: manager.id,
        },
      ];

      if (fbChannel) {
        defaultTargets.push({
          periodType: 'monthly',
          year: curYear,
          month: curMonth,
          quarter: null,
          scope: 'channel',
          channelId: fbChannel.id,
          officerId: null,
          totalLeadsTarget: 20,
          qualifiedLeadsTarget: 12,
          wonLeadsTarget: 5,
          revenueTarget: 9000,
          conversionRateTarget: 25,
          cplTarget: 40,
          notes: 'Facebook & Messenger Lead Ads monthly target',
          updatedById: manager.id,
        });
      }

      if (googleChannel) {
        defaultTargets.push({
          periodType: 'monthly',
          year: curYear,
          month: curMonth,
          quarter: null,
          scope: 'channel',
          channelId: googleChannel.id,
          officerId: null,
          totalLeadsTarget: 18,
          qualifiedLeadsTarget: 12,
          wonLeadsTarget: 6,
          revenueTarget: 12000,
          conversionRateTarget: 33,
          cplTarget: 50,
          notes: 'Google Search & SEO high-intent target',
          updatedById: manager.id,
        });
      }

      for (const off of officers) {
        defaultTargets.push({
          periodType: 'monthly',
          year: curYear,
          month: curMonth,
          quarter: null,
          scope: 'officer',
          channelId: null,
          officerId: off.id,
          totalLeadsTarget: 25,
          qualifiedLeadsTarget: 15,
          wonLeadsTarget: 7,
          revenueTarget: 14000,
          conversionRateTarget: 28,
          cplTarget: 0,
          notes: `Monthly sales & conversion target for ${off.name}`,
          updatedById: manager.id,
        });
      }

      await prisma.target.createMany({ data: defaultTargets });
      logger.info('Default monthly & quarterly KPI targets seeded.');
    }
  } catch (err) {
    logger.error('Failed to run foundation seed:', err);
  }
}
