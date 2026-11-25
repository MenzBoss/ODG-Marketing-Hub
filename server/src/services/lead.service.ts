import mongoose, { FilterQuery } from 'mongoose';
import { parse } from 'csv-parse/sync';
import { Lead, ILead } from '../models/Lead';
import { Channel } from '../models/Channel';
import { Activity } from '../models/Activity';
import { FollowUp } from '../models/FollowUp';
import { Setting } from '../models/Setting';
import { Notification } from '../models/Notification';
import { NotificationService } from './notification.service';
import { AppError } from '../utils/AppError';
import { escapeRegex } from '../utils/regex';
import { parseDateInput } from '../utils/kpiFormulas';

const QUALIFIED_STAGES = new Set([
  'Qualified',
  'Demo/Quotation Sent',
  'Negotiation',
  'Won (Converted)',
]);

export interface ListLeadsQuery {
  search?: string;
  channel?: string;
  campaign?: string;
  stage?: string;
  assignedTo?: string;
  serviceInterest?: string;
  priority?: string;
  startDate?: string;
  endDate?: string;
  staleOnly?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: string | number;
  limit?: string | number;
}

export class LeadService {
  static async getNextLeadSequence(): Promise<number> {
    const agg = await Lead.aggregate([
      { $match: { leadNumber: /^ODG-\d+$/ } },
      {
        $project: {
          num: { $toInt: { $substrCP: ['$leadNumber', 4, 20] } },
        },
      },
      { $sort: { num: -1 } },
      { $limit: 1 },
    ]);
    if (agg.length > 0 && Number.isFinite(agg[0].num)) {
      return agg[0].num + 1;
    }
    const count = await Lead.countDocuments();
    return 1001 + count;
  }

  static async generateLeadNumber(): Promise<string> {
    const nextNum = await this.getNextLeadSequence();
    return `ODG-${String(nextNum).padStart(4, '0')}`;
  }

  static async checkDuplicates(phone?: string, email?: string, excludeId?: string) {
    const conditions: Record<string, unknown>[] = [];
    if (phone && phone.trim().length >= 5) {
      const digitsOnly = phone.replace(/\D/g, '');
      if (digitsOnly.length >= 6) {
        const tail = digitsOnly.slice(-7);
        const flexiblePattern = tail.split('').join('[\\s\\-()]*');
        conditions.push({ phone: new RegExp(flexiblePattern, 'i') });
      } else {
        conditions.push({
          phone: new RegExp(phone.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
        });
      }
    }
    if (email && email.trim().length >= 4) {
      conditions.push({ email: email.trim().toLowerCase() });
    }

    if (conditions.length === 0) {
      return [];
    }

    const filter: FilterQuery<ILead> = {
      isDeleted: false,
      $or: conditions,
    };

    if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
      filter._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
    }

    return Lead.find(filter)
      .select('leadNumber contactName company phone email stage createdAt')
      .populate('channel', 'name')
      .populate('assignedTo', 'name')
      .limit(5)
      .lean();
  }

  static async listLeads(query: ListLeadsQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const filter: FilterQuery<ILead> = { isDeleted: false };

    if (query.channel) filter.channel = query.channel as any;
    if (query.campaign) filter.campaign = query.campaign as any;
    if (query.stage) filter.stage = query.stage;
    if (query.assignedTo) {
      filter.assignedTo =
        query.assignedTo === 'unassigned' ? null : (query.assignedTo as any);
    }
    if (query.serviceInterest) filter.serviceInterest = query.serviceInterest;
    if (query.priority) filter.priority = query.priority as any;

    if (query.startDate || query.endDate) {
      filter.createdAt = {};
      if (query.startDate) {
        (filter.createdAt as any).$gte = parseDateInput(query.startDate, 'start');
      }
      if (query.endDate) {
        (filter.createdAt as any).$lte = parseDateInput(query.endDate, 'end');
      }
    }

    if (query.staleOnly === 'true') {
      if (query.stage === 'Won (Converted)' || query.stage === 'Lost') {
        return {
          leads: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        };
      }
      const settings = await Setting.findOne({ key: 'global' }).lean();
      const staleDays = settings?.staleLeadDays || 7;
      const cutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
      if (!query.stage) {
        filter.stage = { $nin: ['Won (Converted)', 'Lost'] };
      }
      filter.$or = [
        { lastContactAt: { $lt: cutoff } },
        { lastContactAt: null, createdAt: { $lt: cutoff } },
      ];
    }

    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      const searchOr = [
        { leadNumber: regex },
        { contactName: regex },
        { company: regex },
        { phone: regex },
        { email: regex },
        { location: regex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
        delete filter.$or;
      } else {
        filter.$or = searchOr;
      }
    }

    const allowedSortFields: Record<string, string> = {
      createdAt: 'createdAt',
      contactName: 'contactName',
      estimatedValue: 'estimatedValue',
      actualValue: 'actualValue',
      lastContactAt: 'lastContactAt',
      nextFollowUpAt: 'nextFollowUpAt',
      priority: 'priority',
      stage: 'stage',
    };

    const sortField = allowedSortFields[query.sortBy || 'createdAt'] || 'createdAt';
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [leads, total] = await Promise.all([
      Lead.find(filter)
        .populate('channel', 'name category color icon')
        .populate('campaign', 'name status')
        .populate('assignedTo', 'name email role')
        .populate('createdBy', 'name email')
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Lead.countDocuments(filter),
    ]);

    return {
      leads,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  static async getLeadById(id: string) {
    const lead = await Lead.findOne({ _id: id, isDeleted: false })
      .populate('channel', 'name category color icon')
      .populate('campaign', 'name status budget')
      .populate('assignedTo', 'name email phone role')
      .populate('createdBy', 'name email')
      .lean();

    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    const [activities, followUps] = await Promise.all([
      Activity.find({ lead: id })
        .populate('performedBy', 'name email role')
        .sort({ performedAt: -1, createdAt: -1 })
        .lean(),
      FollowUp.find({ lead: id })
        .populate('assignedTo', 'name email')
        .populate('createdBy', 'name email')
        .sort({ status: -1, dueDate: 1 })
        .lean(),
    ]);

    return {
      lead,
      activities,
      followUps,
    };
  }

  static async createLead(
    input: Record<string, any>,
    actor: { userId: string; name: string; role?: string }
  ) {
    const stage = input.stage || 'New Enquiry';
    if (stage === 'Lost' && !input.lossReason) {
      throw new AppError('A loss reason is required when marking a lead as Lost.', 400);
    }

    if (
      actor.role === 'officer' &&
      input.assignedTo &&
      String(input.assignedTo) !== String(actor.userId)
    ) {
      throw new AppError(
        'Only admins or managers can assign a lead to another team member.',
        403
      );
    }

    const leadNumber = await this.generateLeadNumber();
    const now = new Date();

    const isQualified = QUALIFIED_STAGES.has(stage);
    const isWon = stage === 'Won (Converted)';
    const isLost = stage === 'Lost';

    const assignedTo =
      actor.role === 'officer'
        ? actor.userId
        : input.assignedTo === undefined
        ? actor.userId
        : input.assignedTo && input.assignedTo !== ''
        ? input.assignedTo
        : null;

    const nextFollowUpDate =
      input.nextFollowUpAt && String(input.nextFollowUpAt).trim() !== ''
        ? parseDateInput(String(input.nextFollowUpAt), 'noon')
        : null;

    const lead = await Lead.create({
      leadNumber,
      contactName: input.contactName,
      company: input.company || undefined,
      phone: input.phone,
      email: input.email || undefined,
      location: input.location || undefined,
      serviceInterest: input.serviceInterest,
      channel: input.channel,
      campaign: input.campaign && input.campaign !== '' ? input.campaign : null,
      assignedTo,
      estimatedValue: Number(input.estimatedValue) || 0,
      actualValue: isWon
        ? Number(input.actualValue ?? input.estimatedValue) || 0
        : Number(input.actualValue) || 0,
      priority: input.priority || 'Medium',
      stage,
      lossReason: isLost ? input.lossReason : null,
      lossNote: isLost ? input.lossNote : null,
      tags: Array.isArray(input.tags) ? input.tags : [],
      notes: input.notes || undefined,
      nextFollowUpAt: nextFollowUpDate,
      qualifiedAt: isQualified ? now : null,
      wonAt: isWon ? now : null,
      lostAt: isLost ? now : null,
      createdBy: actor.userId,
      stageHistory: [
        {
          fromStage: null,
          toStage: stage,
          changedBy: new mongoose.Types.ObjectId(actor.userId),
          changedByName: actor.name,
          changedAt: now,
          durationInPreviousStageDays: 0,
          note: 'Initial lead creation',
        },
      ],
    });

    if (nextFollowUpDate) {
      await FollowUp.create({
        lead: lead._id,
        assignedTo: assignedTo || actor.userId,
        dueDate: nextFollowUpDate,
        type: 'call',
        priority: lead.priority || 'Medium',
        title: `Follow up with ${lead.contactName} (${lead.serviceInterest})`,
        notes: lead.notes || undefined,
        status: 'pending',
        createdBy: actor.userId,
      });
    }

    if (isWon) {
      await NotificationService.notifyDealWon(lead, actor);
    }

    if (assignedTo && String(assignedTo) !== String(actor.userId)) {
      await Notification.create({
        recipient: assignedTo,
        type: 'lead_assigned',
        title: `New Lead Assigned: ${lead.contactName}`,
        message: `${actor.name} assigned lead ${lead.leadNumber} (${lead.serviceInterest}) to you.`,
        link: `/leads/${lead._id}`,
      });
    }

    return Lead.findById(lead._id)
      .populate('channel', 'name category color icon')
      .populate('campaign', 'name status')
      .populate('assignedTo', 'name email role');
  }

  static async updateLead(
    id: string,
    input: Record<string, any>,
    actor: { userId: string; name: string; role: string }
  ) {
    const lead = await Lead.findOne({ _id: id, isDeleted: false });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    // Officers can only edit leads assigned to them (or unassigned leads)
    if (
      actor.role === 'officer' &&
      lead.assignedTo &&
      String(lead.assignedTo) !== actor.userId
    ) {
      throw new AppError('Officers can only update leads assigned to themselves.', 403);
    }

    const prevAssignedTo = lead.assignedTo ? String(lead.assignedTo) : null;
    const stageChanged = Boolean(input.stage && input.stage !== lead.stage);

    if (
      actor.role === 'officer' &&
      input.assignedTo !== undefined &&
      String(input.assignedTo || '') !== (prevAssignedTo || '')
    ) {
      if (input.assignedTo && String(input.assignedTo) !== actor.userId) {
        throw new AppError('Only admins or managers can reassign leads to another team member.', 403);
      }
    }

    if (stageChanged && input.stage === 'Lost' && !input.lossReason && !lead.lossReason) {
      throw new AppError('A loss reason is required when marking a lead as Lost.', 400);
    }

    if (input.campaign && !mongoose.Types.ObjectId.isValid(String(input.campaign))) {
      throw new AppError('Invalid campaign identifier.', 400);
    }
    if (input.assignedTo && !mongoose.Types.ObjectId.isValid(String(input.assignedTo))) {
      throw new AppError('Invalid assigned user identifier.', 400);
    }

    const fields = [
      'contactName',
      'company',
      'phone',
      'email',
      'location',
      'serviceInterest',
      'channel',
      'priority',
      'estimatedValue',
      'actualValue',
      'tags',
      'notes',
    ] as const;

    for (const f of fields) {
      if (input[f] !== undefined) {
        (lead as any)[f] = input[f];
      }
    }

    const prevNextFollowUpDay = lead.nextFollowUpAt
      ? new Date(lead.nextFollowUpAt).toISOString().slice(0, 10)
      : null;

    if (input.campaign !== undefined) {
      lead.campaign = input.campaign ? new mongoose.Types.ObjectId(input.campaign) : null;
    }
    if (input.assignedTo !== undefined) {
      lead.assignedTo = input.assignedTo ? new mongoose.Types.ObjectId(input.assignedTo) : null;
    }
    if (input.nextFollowUpAt !== undefined) {
      lead.nextFollowUpAt =
        input.nextFollowUpAt && String(input.nextFollowUpAt).trim() !== ''
          ? parseDateInput(String(input.nextFollowUpAt), 'noon')
          : null;
    }
    if (!stageChanged && lead.stage === 'Lost') {
      if (input.lossReason !== undefined) {
        lead.lossReason = input.lossReason || lead.lossReason || 'Other';
      }
      if (input.lossNote !== undefined) {
        lead.lossNote = input.lossNote || null;
      }
    }

    await lead.save();

    // Sync FollowUp reminder when nextFollowUpAt is added, changed, or cleared on a lead
    if (input.nextFollowUpAt !== undefined) {
      if (lead.nextFollowUpAt) {
        const nextDay = new Date(lead.nextFollowUpAt).toISOString().slice(0, 10);
        const existingPending = await FollowUp.findOne({
          lead: lead._id,
          status: 'pending',
        }).sort({ dueDate: 1 });

        if (!existingPending) {
          await FollowUp.create({
            lead: lead._id,
            assignedTo: lead.assignedTo || actor.userId,
            dueDate: lead.nextFollowUpAt,
            type: 'call',
            priority: lead.priority || 'Medium',
            title: `Follow up with ${lead.contactName} (${lead.serviceInterest})`,
            notes: lead.notes || undefined,
            status: 'pending',
            createdBy: actor.userId,
          });
        } else if (nextDay !== prevNextFollowUpDay) {
          existingPending.dueDate = lead.nextFollowUpAt;
          if (lead.assignedTo) {
            existingPending.assignedTo = lead.assignedTo;
          }
          await existingPending.save();
        }
      } else if (prevNextFollowUpDay) {
        // Explicitly cleared nextFollowUpAt: cancel pending follow-ups for this lead
        await FollowUp.updateMany(
          { lead: lead._id, status: 'pending' },
          { $set: { status: 'cancelled' } }
        );
      }
    }

    const newAssignedTo = lead.assignedTo ? String(lead.assignedTo) : null;
    if (newAssignedTo && newAssignedTo !== prevAssignedTo) {
      await FollowUp.updateMany(
        { lead: lead._id, status: 'pending' },
        { $set: { assignedTo: lead.assignedTo } }
      );
    }

    if (stageChanged) {
      await this.changeStage(
        id,
        {
          toStage: input.stage,
          lossReason: input.lossReason,
          lossNote: input.lossNote,
          actualValue: input.actualValue,
          note: 'Stage updated via lead edit',
        },
        actor
      );
    }

    const newAssignedToForNotify = lead.assignedTo ? String(lead.assignedTo) : null;
    if (
      newAssignedToForNotify &&
      newAssignedToForNotify !== prevAssignedTo &&
      newAssignedToForNotify !== actor.userId
    ) {
      await Notification.create({
        recipient: newAssignedToForNotify,
        type: 'lead_assigned',
        title: `Lead Assigned: ${lead.contactName}`,
        message: `${actor.name} assigned lead ${lead.leadNumber} to you.`,
        link: `/leads/${lead._id}`,
      });
    }

    return Lead.findById(lead._id)
      .populate('channel', 'name category color icon')
      .populate('campaign', 'name status')
      .populate('assignedTo', 'name email role');
  }

  static async changeStage(
    id: string,
    input: {
      toStage: string;
      note?: string;
      lossReason?: string | null;
      lossNote?: string | null;
      actualValue?: number;
    },
    actor: { userId: string; name: string; role: string }
  ) {
    const lead = await Lead.findOne({ _id: id, isDeleted: false });
    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    if (
      actor.role === 'officer' &&
      lead.assignedTo &&
      String(lead.assignedTo) !== actor.userId
    ) {
      throw new AppError('Officers can only change stages on their own assigned leads.', 403);
    }

    const fromStage = lead.stage;
    const toStage = input.toStage;

    if (toStage === 'Lost' && !input.lossReason && !lead.lossReason) {
      throw new AppError('A loss reason is required when marking a lead as Lost.', 400);
    }

    const now = new Date();
    const lastStageChangeAt =
      lead.stageHistory.length > 0
        ? lead.stageHistory[lead.stageHistory.length - 1].changedAt
        : lead.createdAt;

    const durationDays = Math.max(
      0,
      Number(((now.getTime() - new Date(lastStageChangeAt).getTime()) / (1000 * 60 * 60 * 24)).toFixed(2))
    );

    if (fromStage !== toStage) {
      lead.stageHistory.push({
        fromStage,
        toStage,
        changedBy: new mongoose.Types.ObjectId(actor.userId),
        changedByName: actor.name,
        changedAt: now,
        durationInPreviousStageDays: durationDays,
        note: input.note || (toStage === 'Lost' ? `Lost: ${input.lossReason}` : undefined),
      });
    }

    lead.stage = toStage;

    if (QUALIFIED_STAGES.has(toStage)) {
      if (!lead.qualifiedAt) {
        lead.qualifiedAt = now;
      }
    } else if (toStage !== 'Lost') {
      // Rolling back to an early stage (New Enquiry / Contacted) clears qualification timestamp
      lead.qualifiedAt = null;
    }

    if (toStage === 'Won (Converted)') {
      lead.wonAt = lead.wonAt || now;
      lead.lostAt = null;
      lead.lossReason = null;
      lead.lossNote = null;
      if (input.actualValue !== undefined) {
        lead.actualValue = Number(input.actualValue);
      } else if (!lead.actualValue || lead.actualValue === 0) {
        lead.actualValue = lead.estimatedValue;
      }
    } else if (toStage === 'Lost') {
      lead.lostAt = now;
      lead.wonAt = null;
      lead.actualValue = 0;
      lead.lossReason = input.lossReason || lead.lossReason || 'Other';
      lead.lossNote = input.lossNote ?? lead.lossNote ?? null;
    } else {
      lead.wonAt = null;
      lead.lostAt = null;
      lead.actualValue = 0;
      lead.lossReason = null;
      lead.lossNote = null;
    }

    await lead.save();

    if (fromStage !== 'Won (Converted)' && toStage === 'Won (Converted)') {
      await NotificationService.notifyDealWon(lead, actor);
    }

    return Lead.findById(lead._id)
      .populate('channel', 'name category color icon')
      .populate('campaign', 'name status')
      .populate('assignedTo', 'name email role');
  }

  static async softDeleteLead(id: string, actorUserId: string) {
    const lead = await Lead.findOneAndUpdate(
      { _id: id, isDeleted: false },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: actorUserId,
        },
      },
      { new: true }
    );

    if (!lead) {
      throw new AppError('Lead not found.', 404);
    }

    // Dismiss notifications referencing this deleted lead so bell links don't 404
    await Notification.updateMany(
      { link: `/leads/${id}`, isDismissed: { $ne: true } },
      { $set: { isRead: true, isDismissed: true } }
    );

    return lead;
  }

  static async listTrashLeads() {
    return Lead.find({ isDeleted: true })
      .populate('channel', 'name category color')
      .populate('assignedTo', 'name email')
      .populate('deletedBy', 'name email')
      .sort({ deletedAt: -1 })
      .limit(100)
      .lean();
  }

  static async restoreLead(id: string) {
    const lead = await Lead.findOneAndUpdate(
      { _id: id, isDeleted: true },
      {
        $set: {
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
        },
      },
      { new: true }
    );

    if (!lead) {
      throw new AppError('Deleted lead not found.', 404);
    }

    return lead;
  }

  /**
   * CSV Bulk Import Preview with Auto-Header Mapping & Duplicate Detection
   */
  static async previewCsvImport(
    csvText: string,
    columnMapping?: Record<string, string>
  ) {
    if (!csvText || !csvText.trim()) {
      throw new AppError('CSV content cannot be empty.', 400);
    }

    let rawRecords: Record<string, string>[] = [];
    try {
      rawRecords = parse(csvText.trim(), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch (err: any) {
      throw new AppError(`Invalid CSV format: ${err.message}`, 400);
    }

    if (rawRecords.length === 0) {
      throw new AppError('No data rows found in the CSV.', 400);
    }

    const headers = Object.keys(rawRecords[0]);

    const autoPick = (candidates: string[]) =>
      headers.find((h) =>
        candidates.some((c) => h.toLowerCase().replace(/[^a-z0-9]/g, '') === c)
      ) || '';

    const suggestedMapping: Record<string, string> = {
      contactName:
        columnMapping?.contactName ??
        autoPick(['contactname', 'name', 'fullname', 'customer', 'clientname']),
      company:
        columnMapping?.company ??
        autoPick(['company', 'organization', 'business', 'companyname']),
      phone:
        columnMapping?.phone ??
        autoPick(['phone', 'phonenumber', 'mobile', 'tel', 'telephone', 'contact']),
      email:
        columnMapping?.email ??
        autoPick(['email', 'emailaddress', 'mail']),
      location:
        columnMapping?.location ??
        autoPick(['location', 'city', 'town', 'address', 'region']),
      serviceInterest:
        columnMapping?.serviceInterest ??
        autoPick(['serviceinterest', 'service', 'product', 'interest']),
      channel:
        columnMapping?.channel ??
        autoPick(['channel', 'source', 'leadsource', 'marketingchannel']),
      estimatedValue:
        columnMapping?.estimatedValue ??
        autoPick(['estimatedvalue', 'value', 'dealvalue', 'amount', 'budget']),
      priority:
        columnMapping?.priority ??
        autoPick(['priority', 'urgency']),
      stage:
        columnMapping?.stage ??
        autoPick(['stage', 'status', 'pipelinestage']),
      notes:
        columnMapping?.notes ??
        autoPick(['notes', 'note', 'comments', 'description']),
    };

    const existingLeads = await Lead.find({ isDeleted: false })
      .select('phone email contactName leadNumber')
      .lean();

    const existingPhones = new Set(
      existingLeads
        .map((l) => (l.phone || '').replace(/\D/g, '').slice(-7))
        .filter((p) => p.length >= 6)
    );
    const existingEmails = new Set(
      existingLeads
        .map((l) => (l.email || '').toLowerCase().trim())
        .filter(Boolean)
    );

    const seenBatchPhones = new Set<string>();
    const seenBatchEmails = new Set<string>();

    const previewRows = rawRecords.slice(0, 5000).map((row, index) => {
      const getVal = (field: string) => {
        const col = suggestedMapping[field];
        return col && row[col] !== undefined ? String(row[col]).trim() : '';
      };

      const contactName = getVal('contactName');
      const company = getVal('company');
      const phone = getVal('phone');
      const email = getVal('email').toLowerCase();
      const location = getVal('location');
      const serviceInterest = getVal('serviceInterest') || 'Vehicle Tracking';
      const channelName = getVal('channel') || 'Website Form';
      const estimatedValue = Number(getVal('estimatedValue').replace(/[^0-9.]/g, '')) || 0;
      const priorityRaw = getVal('priority');
      const priority = ['Low', 'Medium', 'High'].includes(priorityRaw)
        ? priorityRaw
        : 'Medium';
      const stage = getVal('stage') || 'New Enquiry';
      const notes = getVal('notes');

      const errors: string[] = [];
      if (!contactName || contactName.length < 2) {
        errors.push('Missing Contact Name');
      }
      if (!phone || !/^\d{10}$/.test(phone)) {
        errors.push('Phone must be exactly 10 digits');
      }

      const phoneTail = phone.replace(/\D/g, '').slice(-7);
      const isDuplicate =
        (phoneTail.length >= 6 &&
          (existingPhones.has(phoneTail) || seenBatchPhones.has(phoneTail))) ||
        (email.length > 3 && (existingEmails.has(email) || seenBatchEmails.has(email)));

      if (errors.length === 0) {
        if (phoneTail.length >= 6) {
          seenBatchPhones.add(phoneTail);
        }
        if (email.length > 3) {
          seenBatchEmails.add(email);
        }
      }

      return {
        rowNumber: index + 1,
        contactName,
        company,
        phone,
        email,
        location,
        serviceInterest,
        channelName,
        estimatedValue,
        priority,
        stage,
        notes,
        isValid: errors.length === 0,
        isDuplicate,
        errors,
      };
    });

    return {
      headers,
      suggestedMapping,
      totalRows: previewRows.length,
      validRowsCount: previewRows.filter((r) => r.isValid).length,
      invalidRowsCount: previewRows.filter((r) => !r.isValid).length,
      duplicateRowsCount: previewRows.filter((r) => r.isDuplicate).length,
      previewRows,
    };
  }

  /**
   * Commits CSV Bulk Import into MongoDB
   */
  static async commitCsvImport(
    input: {
      csvText: string;
      columnMapping?: Record<string, string>;
      skipDuplicates?: boolean;
    },
    actor: { userId: string; name: string }
  ) {
    const preview = await this.previewCsvImport(input.csvText, input.columnMapping);
    const skipDuplicates = input.skipDuplicates !== false;

    const channels = await Channel.find().lean();
    const defaultChannel =
      channels.find((c) => c.code === 'website_form') || channels[0];

    if (!defaultChannel) {
      throw new AppError('No marketing channels configured. Add a channel before importing leads.', 400);
    }

    const findChannelId = (name: string) => {
      const clean = (name || '').toLowerCase().trim();
      if (!clean) return defaultChannel._id;
      const exactMatch = channels.find(
        (c) => c.name.toLowerCase() === clean || c.code.toLowerCase() === clean
      );
      if (exactMatch) return exactMatch._id;
      if (clean.length >= 3) {
        const partialMatch = channels.find((c) => c.name.toLowerCase().includes(clean));
        if (partialMatch) return partialMatch._id;
      }
      return defaultChannel._id;
    };

    let seq = await this.getNextLeadSequence();

    const now = new Date();
    const docsToInsert: any[] = [];
    let skippedDuplicatesCount = 0;
    let errorsCount = 0;

    for (const row of preview.previewRows) {
      if (!row.isValid) {
        errorsCount++;
        continue;
      }
      if (row.isDuplicate && skipDuplicates) {
        skippedDuplicatesCount++;
        continue;
      }

      const leadNumber = `ODG-${String(seq++).padStart(4, '0')}`;
      const isQualified = QUALIFIED_STAGES.has(row.stage);
      const isWon = row.stage === 'Won (Converted)';
      const isLost = row.stage === 'Lost';

      docsToInsert.push({
        leadNumber,
        contactName: row.contactName,
        company: row.company || undefined,
        phone: row.phone,
        email: row.email || undefined,
        location: row.location || undefined,
        serviceInterest: row.serviceInterest,
        channel: findChannelId(row.channelName),
        assignedTo: new mongoose.Types.ObjectId(actor.userId),
        estimatedValue: row.estimatedValue,
        actualValue: isWon ? row.estimatedValue : 0,
        priority: row.priority,
        stage: row.stage,
        lossReason: isLost ? 'Other' : null,
        notes: row.notes || undefined,
        qualifiedAt: isQualified ? now : null,
        wonAt: isWon ? now : null,
        lostAt: isLost ? now : null,
        createdBy: new mongoose.Types.ObjectId(actor.userId),
        stageHistory: [
          {
            fromStage: null,
            toStage: row.stage,
            changedBy: new mongoose.Types.ObjectId(actor.userId),
            changedByName: actor.name,
            changedAt: now,
            durationInPreviousStageDays: 0,
            note: 'Imported via CSV Bulk Import',
          },
        ],
      });
    }

    if (docsToInsert.length > 0) {
      await Lead.insertMany(docsToInsert);
    }

    return {
      importedCount: docsToInsert.length,
      skippedDuplicatesCount,
      errorsCount,
    };
  }
}
