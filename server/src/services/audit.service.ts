import { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { AuditAction } from '../constants/defaults';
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
    const actorId = input.actorId || input.req?.user?.userId || null;
    const actorName = input.actorName || input.req?.user?.name || 'System';
    const actorEmail = input.actorEmail || input.req?.user?.email || null;

    await prisma.auditLog.create({
      data: {
        actorId,
        actorName,
        actorEmail,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || null,
        description: input.description,
        changes: input.changes ? (input.changes as Prisma.InputJsonValue) : Prisma.JsonNull,
        ipAddress: input.req?.ip || null,
        userAgent: input.req?.headers['user-agent'] || null,
      },
    });
  } catch (err) {
    logger.warn('Failed to write audit log:', err);
  }
}
