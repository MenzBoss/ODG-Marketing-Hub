import { Request, Response, NextFunction } from 'express';
import { LeadService } from '../services/lead.service';
import { ActivityService } from '../services/activity.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class LeadController {
  static async checkDuplicates(req: Request, res: Response, next: NextFunction) {
    try {
      const { phone, email, excludeId } = req.query as {
        phone?: string;
        email?: string;
        excludeId?: string;
      };
      const duplicates = await LeadService.checkDuplicates(phone, email, excludeId);
      return sendSuccess(res, duplicates, 'Duplicate check completed');
    } catch (err) {
      next(err);
    }
  }

  static async listLeads(req: Request, res: Response, next: NextFunction) {
    try {
      const { leads, meta } = await LeadService.listLeads(req.query as any);
      return sendSuccess(res, leads, 'Leads retrieved', 200, meta);
    } catch (err) {
      next(err);
    }
  }

  static async getLead(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await LeadService.getLeadById(req.params.id as string);
      return sendSuccess(res, data, 'Lead details retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async createLead(req: Request, res: Response, next: NextFunction) {
    try {
      const lead = await LeadService.createLead(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'Lead',
        entityId: String(lead?._id),
        description: `Created lead ${lead?.leadNumber} (${lead?.contactName} — ${lead?.serviceInterest})`,
      });

      return sendSuccess(res, lead, 'Lead created successfully', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateLead(req: Request, res: Response, next: NextFunction) {
    try {
      const lead = await LeadService.updateLead(req.params.id as string, req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'Lead',
        entityId: String(lead?._id),
        description: `Updated lead ${lead?.leadNumber} (${lead?.contactName})`,
      });

      return sendSuccess(res, lead, 'Lead updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async changeStage(req: Request, res: Response, next: NextFunction) {
    try {
      const lead = await LeadService.changeStage(req.params.id as string, req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
        role: req.user!.role,
      });

      await logAudit({
        req,
        action: 'STAGE_CHANGE',
        entityType: 'Lead',
        entityId: String(lead?._id),
        description: `Moved lead ${lead?.leadNumber} (${lead?.contactName}) to '${req.body.toStage}'`,
      });

      return sendSuccess(res, lead, `Lead moved to ${req.body.toStage}`);
    } catch (err) {
      next(err);
    }
  }

  static async softDeleteLead(req: Request, res: Response, next: NextFunction) {
    try {
      const lead = await LeadService.softDeleteLead(
        req.params.id as string,
        req.user!.userId
      );

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'Lead',
        entityId: String(lead._id),
        description: `Soft-deleted lead ${lead.leadNumber} (${lead.contactName})`,
      });

      return sendSuccess(res, lead, 'Lead moved to trash');
    } catch (err) {
      next(err);
    }
  }

  static async listTrashLeads(_req: Request, res: Response, next: NextFunction) {
    try {
      const leads = await LeadService.listTrashLeads();
      return sendSuccess(res, leads, 'Deleted leads retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async restoreLead(req: Request, res: Response, next: NextFunction) {
    try {
      const lead = await LeadService.restoreLead(req.params.id as string);

      await logAudit({
        req,
        action: 'RESTORE',
        entityType: 'Lead',
        entityId: String(lead._id),
        description: `Restored soft-deleted lead ${lead.leadNumber} (${lead.contactName})`,
      });

      return sendSuccess(res, lead, 'Lead restored from trash');
    } catch (err) {
      next(err);
    }
  }

  static async addActivity(req: Request, res: Response, next: NextFunction) {
    try {
      const activity = await ActivityService.createActivity(
        req.params.id as string,
        req.body,
        { userId: req.user!.userId, role: req.user!.role }
      );

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'Activity',
        entityId: String(activity?._id),
        description: `Logged ${req.body.type} activity on lead ${req.params.id}: ${req.body.subject}`,
      });

      return sendSuccess(res, activity, 'Activity logged successfully', 201);
    } catch (err) {
      next(err);
    }
  }

  static async listActivities(req: Request, res: Response, next: NextFunction) {
    try {
      const activities = await ActivityService.listActivitiesForLead(
        req.params.id as string
      );
      return sendSuccess(res, activities, 'Lead activities retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async previewImport(req: Request, res: Response, next: NextFunction) {
    try {
      const { csvText, columnMapping } = req.body;
      const preview = await LeadService.previewCsvImport(csvText, columnMapping);
      return sendSuccess(res, preview, 'CSV import preview generated');
    } catch (err) {
      next(err);
    }
  }

  static async commitImport(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await LeadService.commitCsvImport(req.body, {
        userId: req.user!.userId,
        name: req.user!.name,
      });

      await logAudit({
        req,
        action: 'IMPORT',
        entityType: 'Lead',
        description: `Bulk imported ${result.importedCount} leads via CSV (${result.skippedDuplicatesCount} duplicates skipped)`,
      });

      return sendSuccess(res, result, `Successfully imported ${result.importedCount} leads`, 201);
    } catch (err) {
      next(err);
    }
  }
}
