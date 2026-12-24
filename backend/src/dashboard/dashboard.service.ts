import { prisma } from '../common/utils/prisma.js';

export const dashboardService = {
  async getSummary(restaurantId: string, from: string, to: string) {
    const start = new Date(from);
    const end = new Date(to);
    const dateRange = { gte: start, lt: end };

    const [
      orderCount,
      revenue,
      operatingCosts,
      refunds,
      cancellationCount,
      recentOrders,
    ] = await Promise.all([
      prisma.order.count({
        where: { restaurantId, createdAt: dateRange },
      }),
      prisma.financialLedger.aggregate({
        where: { restaurantId, type: 'ORDER_REVENUE', createdAt: dateRange },
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.financialLedger.aggregate({
        where: {
          restaurantId,
          direction: 'OUT',
          type: { not: 'REFUND' },
          createdAt: dateRange,
        },
        _sum: { amount: true },
      }),
      prisma.financialLedger.aggregate({
        where: { restaurantId, type: 'REFUND', createdAt: dateRange },
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.auditLog.count({
        where: { restaurantId, actionType: 'ORDER_CANCELLED', createdAt: dateRange },
      }),
      prisma.order.findMany({
        where: { restaurantId, createdAt: dateRange },
        include: {
          items: true,
          batches: { include: { items: true }, orderBy: { sequence: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    return {
      from: start.toISOString(),
      to: end.toISOString(),
      metrics: {
        orderCount,
        revenue: Number(revenue._sum.amount ?? 0),
        revenueOrderCount: revenue._count.id,
        operatingCosts: Number(operatingCosts._sum.amount ?? 0),
        refunds: Number(refunds._sum.amount ?? 0),
        refundCount: refunds._count.id,
        cancellationCount,
      },
      recentOrders,
    };
  },
};
