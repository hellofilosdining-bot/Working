import { Prisma } from '@prisma/client';
import { prisma } from '../common/utils/prisma.js';
import type { ListAuditLogsQuery, ListLedgerQuery } from './audit.schema.js';

export const auditService = {
  async listAuditLogs(restaurantId: string, query: ListAuditLogsQuery) {
    const { actionType, performedBy, from, to, limit, offset } = query;
    const matchingMembers = performedBy
      ? await prisma.restaurantUser.findMany({
          where: {
            restaurantId,
            OR: [
              { userId: { startsWith: performedBy } },
              { user: { email: { contains: performedBy, mode: 'insensitive' } } },
            ],
          },
          select: { userId: true },
        })
      : undefined;

    const where: Prisma.AuditLogWhereInput = {
      restaurantId,
      ...(actionType  ? { actionType }  : {}),
      ...(matchingMembers ? { performedBy: { in: matchingMembers.map((member) => member.userId) } } : {}),
      ...((from || to) ? {
        createdAt: {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to   ? { lte: new Date(to + 'T23:59:59.999Z') } : {}),
        },
      } : {}),
    };

    const [records, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take:    limit,
        skip:    offset,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const userIds = [...new Set(records.map((record) => record.performedBy))];
    const members = userIds.length > 0
      ? await prisma.restaurantUser.findMany({
          where: { restaurantId, userId: { in: userIds } },
          select: { userId: true, user: { select: { email: true } } },
        })
      : [];
    const emailByUserId = new Map(members.map((member) => [member.userId, member.user.email]));

    return {
      records: records.map((record) => ({
        ...record,
        performedByEmail: emailByUserId.get(record.performedBy) ?? null,
      })),
      total,
      limit,
      offset,
    };
  },

  async listLedger(restaurantId: string, query: ListLedgerQuery) {
    const { type, direction, performedBy, from, to, limit, offset } = query;

    const where: Prisma.FinancialLedgerWhereInput = {
      restaurantId,
      ...(type        ? { type }        : {}),
      ...(direction   ? { direction }   : {}),
      ...(performedBy ? { performedBy } : {}),
      ...((from || to) ? {
        createdAt: {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to   ? { lte: new Date(to + 'T23:59:59.999Z') } : {}),
        },
      } : {}),
    };

    const [records, total] = await Promise.all([
      prisma.financialLedger.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take:    limit,
        skip:    offset,
      }),
      prisma.financialLedger.count({ where }),
    ]);

    return { records, total, limit, offset };
  },
};
