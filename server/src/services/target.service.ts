import mongoose from 'mongoose';
import { Target, ITarget } from '../models/Target';
import { Lead } from '../models/Lead';
import { CampaignSpend } from '../models/CampaignSpend';
import {
  calculateConversionRate,
  calculateCPL,
  round2,
} from '../utils/kpiFormulas';
import { AppError } from '../utils/AppError';

const EMPTY_TARGET_PROGRESS = {
  actuals: {
    totalLeads: 0,
    qualifiedLeads: 0,
    wonLeads: 0,
    revenue: 0,
    conversionRate: 0,
    cpl: 0,
    totalSpend: 0,
  },
  attainment: {
    totalLeadsPct: 0,
    qualifiedLeadsPct: 0,
    wonLeadsPct: 0,
    revenuePct: 0,
    conversionRatePct: 0,
  },
};

export class TargetService {
  static getPeriodBounds(target: {
    periodType: 'monthly' | 'quarterly';
    year: number;
    month?: number | null;
    quarter?: number | null;
  }): { startDate: Date; endDate: Date } {
    if (target.periodType === 'quarterly') {
      const q = target.quarter || 1;
      const startMonth = (q - 1) * 3;
      const startDate = new Date(target.year, startMonth, 1, 0, 0, 0, 0);
      const endDate = new Date(target.year, startMonth + 3, 0, 23, 59, 59, 999);
      return { startDate, endDate };
    }
    const m = (target.month || 1) - 1;
    const startDate = new Date(target.year, m, 1, 0, 0, 0, 0);
    const endDate = new Date(target.year, m + 1, 0, 23, 59, 59, 999);
    return { startDate, endDate };
  }

  static async computeActualsForTarget(target: ITarget | Record<string, any>) {
    const { startDate, endDate } = this.getPeriodBounds(target as any);

    const leadMatch: Record<string, any> = {
      isDeleted: false,
      createdAt: { $gte: startDate, $lte: endDate },
    };

    const spendMatch: Record<string, any> = {
      date: { $gte: startDate, $lte: endDate },
    };

    if (target.scope === 'channel') {
      if (!target.channel) {
        return EMPTY_TARGET_PROGRESS;
      }
      const chId = String(target.channel._id || target.channel);
      if (!mongoose.Types.ObjectId.isValid(chId)) {
        return EMPTY_TARGET_PROGRESS;
      }
      leadMatch.channel = new mongoose.Types.ObjectId(chId);
      spendMatch.channel = new mongoose.Types.ObjectId(chId);
    } else if (target.scope === 'officer') {
      if (!target.officer) {
        return EMPTY_TARGET_PROGRESS;
      }
      const offId = String(target.officer._id || target.officer);
      if (!mongoose.Types.ObjectId.isValid(offId)) {
        return EMPTY_TARGET_PROGRESS;
      }
      leadMatch.assignedTo = new mongoose.Types.ObjectId(offId);
    }

    const [leadAgg, spendAgg] = await Promise.all([
      Lead.aggregate([
        { $match: leadMatch },
        {
          $group: {
            _id: null,
            totalLeads: { $sum: 1 },
            qualifiedLeads: {
              $sum: { $cond: [{ $ne: ['$qualifiedAt', null] }, 1, 0] },
            },
            wonLeads: {
              $sum: { $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, 1, 0] },
            },
            revenue: {
              $sum: {
                $cond: [{ $eq: ['$stage', 'Won (Converted)'] }, '$actualValue', 0],
              },
            },
          },
        },
      ]),
      target.scope === 'officer'
        ? Promise.resolve([{ totalSpend: 0 }])
        : CampaignSpend.aggregate([
          { $match: spendMatch },
          {
            $group: {
              _id: null,
              totalSpend: { $sum: '$amount' },
            },
          },
        ]),
    ]);

    const l = leadAgg[0] || {
      totalLeads: 0,
      qualifiedLeads: 0,
      wonLeads: 0,
      revenue: 0,
    };
    const totalSpend = spendAgg[0]?.totalSpend || 0;
    const conversionRate = calculateConversionRate(l.wonLeads, l.totalLeads);
    const cpl = calculateCPL(totalSpend, l.totalLeads);

    const pct = (actual: number, goal: number) =>
      goal > 0 ? round2((actual / goal) * 100) : 0;

    return {
      actuals: {
        totalLeads: l.totalLeads,
        qualifiedLeads: l.qualifiedLeads,
        wonLeads: l.wonLeads,
        revenue: round2(l.revenue || 0),
        conversionRate,
        cpl,
        totalSpend: round2(totalSpend),
      },
      attainment: {
        totalLeadsPct: pct(l.totalLeads, target.totalLeadsTarget),
        qualifiedLeadsPct: pct(l.qualifiedLeads, target.qualifiedLeadsTarget),
        wonLeadsPct: pct(l.wonLeads, target.wonLeadsTarget),
        revenuePct: pct(l.revenue, target.revenueTarget),
        conversionRatePct: pct(conversionRate, target.conversionRateTarget),
      },
    };
  }

  static async listTargets(query: {
    periodType?: 'monthly' | 'quarterly';
    year?: string | number;
    month?: string | number;
    quarter?: string | number;
    scope?: 'overall' | 'channel' | 'officer';
  }) {
    const filter: Record<string, any> = {};
    if (query.periodType) filter.periodType = query.periodType;
    if (query.year && Number.isFinite(Number(query.year))) filter.year = Number(query.year);
    if (query.month && Number.isFinite(Number(query.month))) filter.month = Number(query.month);
    if (query.quarter && Number.isFinite(Number(query.quarter))) filter.quarter = Number(query.quarter);
    if (query.scope) filter.scope = query.scope;

    const targets = await Target.find(filter)
      .populate('channel', 'name category color')
      .populate('officer', 'name email role')
      .sort({ year: -1, month: -1, quarter: -1, scope: 1 })
      .lean();

    const enriched = await Promise.all(
      targets.map(async (t) => {
        const progress = await this.computeActualsForTarget(t);
        return {
          ...t,
          ...progress,
        };
      })
    );

    return enriched;
  }

  static async upsertTarget(input: Record<string, any>, actorUserId: string) {
    const periodType = input.periodType || 'monthly';
    const year = Number(input.year) || new Date().getFullYear();
    const month = periodType === 'monthly' ? Number(input.month) || new Date().getMonth() + 1 : null;
    const quarter = periodType === 'quarterly' ? Number(input.quarter) || 1 : null;
    const scope = input.scope || 'overall';

    if (scope === 'channel') {
      if (!input.channel) {
        throw new AppError('Channel is required when target scope is set to channel.', 400);
      }
      if (!mongoose.Types.ObjectId.isValid(String(input.channel))) {
        throw new AppError('Invalid channel identifier.', 400);
      }
    }
    if (scope === 'officer') {
      if (!input.officer) {
        throw new AppError('Marketing officer is required when target scope is set to officer.', 400);
      }
      if (!mongoose.Types.ObjectId.isValid(String(input.officer))) {
        throw new AppError('Invalid marketing officer identifier.', 400);
      }
    }

    const channel =
      scope === 'channel' && input.channel ? new mongoose.Types.ObjectId(input.channel) : null;
    const officer =
      scope === 'officer' && input.officer ? new mongoose.Types.ObjectId(input.officer) : null;

    const filter = {
      periodType,
      year,
      month,
      quarter,
      scope,
      channel,
      officer,
    };

    const target = await Target.findOneAndUpdate(
      filter,
      {
        $set: {
          ...filter,
          totalLeadsTarget: Number(input.totalLeadsTarget) || 0,
          qualifiedLeadsTarget: Number(input.qualifiedLeadsTarget) || 0,
          wonLeadsTarget: Number(input.wonLeadsTarget) || 0,
          revenueTarget: Number(input.revenueTarget) || 0,
          conversionRateTarget: Number(input.conversionRateTarget) || 0,
          cplTarget: Number(input.cplTarget) || 0,
          notes: input.notes ? String(input.notes).trim() : '',
          updatedBy: actorUserId,
        },
      },
      { new: true, upsert: true, runValidators: true }
    )
      .populate('channel', 'name category color')
      .populate('officer', 'name email role')
      .lean();

    if (!target) {
      throw new AppError('Failed to save KPI target.', 500);
    }

    const progress = await this.computeActualsForTarget(target);
    return {
      ...target,
      ...progress,
    };
  }

  static async deleteTarget(id: string) {
    const deleted = await Target.findByIdAndDelete(id);
    if (!deleted) {
      throw new AppError('Target not found.', 404);
    }
  }
}
