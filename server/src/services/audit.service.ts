import { Request } from 'express';
import { AuditLog, AuditAction } from '../models/AuditLog';
import { logger } from '../config/logger';

interface CreateAuditLogInput {
  req?: Request;
  actorId?: string;
  actorName?: string;
  actorEmail?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  description: string;
  changes?: {
    before?: unknown;
    after?: unknown;
  };
}

export async function logAudit(input: CreateAuditLogInput): Promise<void> {
  try {
    const actorId = input.actorId || input.req?.user?.userId;
    const actorName = input.actorName || input.req?.user?.name || 'System';
    const actorEmail = input.actorEmail || input.req?.user?.email;

    await AuditLog.create({
      actor: actorId || undefined,
      actorName,
      actorEmail,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      description: input.description,
      changes: input.changes,
      ipAddress: input.req?.ip,
      userAgent: input.req?.headers['user-agent'],
    });
  } catch (err) {
    logger.warn('Failed to write audit log:', err);
  }
}
