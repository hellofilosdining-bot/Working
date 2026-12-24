import { Decimal } from '@prisma/client/runtime/library';
import { Prisma } from '@prisma/client';
import { prisma } from '../common/utils/prisma.js';
import type {
  FullReport, ReportMeta, AIAnalytics, AIRecommendation,
  ExecutiveSummary, RevenueAnalytics, OrderAnalytics,
  InventoryAnalytics, InventoryItemSummary,
  SupplierAnalytics, SupplierMetrics,
  KitchenAnalytics, StaffAnalytics,
  FinancialHealthAnalytics, ClosingAnalytics,
  RiskAnalytics, Anomaly, ForecastAnalytics,
  AIReportPayload,
} from './reports.types.js';

// Ã¢â€â‚¬Ã¢â€â‚¬ Numeric helpers Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

const n  = (v: unknown): number => Number(v ?? 0);
const pct = (num: number, den: number): number =>
  den === 0 ? 0 : Math.round((num / den) * 10000) / 100;
const avg = (vals: number[]): number =>
  vals.length === 0 ? 0 : vals.reduce((a, b) => a + b, 0) / vals.length;

function stddev(vals: number[]): number {
  if (vals.length < 2) return 0;
  const m = avg(vals);
  return Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length);
}

function linReg(y: number[]): { slope: number; intercept: number } {
  const n = y.length;
  if (n < 2) return { slope: 0, intercept: y[0] ?? 0 };
  const sumX = (n * (n - 1)) / 2;
  const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;
  const sumY  = y.reduce((a, b) => a + b, 0);
  const sumXY = y.reduce((s, v, i) => s + i * v, 0);
  const slope     = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function growthPct(current: number, prior: number): number | null {
  if (prior === 0) return null;
  return Math.round(((current - prior) / prior) * 10000) / 100;
}

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function buildDataDrivenRecommendations(
  summary: ExecutiveSummary,
  inventory: InventoryAnalytics,
): AIAnalytics {
  const recommendations: AIRecommendation[] = [];

  if (summary.cancellationRatePct >= 10) {
    recommendations.push({
      category: 'operations',
      priority: summary.cancellationRatePct >= 20 ? 'high' : 'medium',
      title: 'Review order cancellations',
      insight: `${summary.cancelledOrders} of ${summary.totalOrders} orders were cancelled (${summary.cancellationRatePct.toFixed(1)}%).`,
      action: 'Review cancellation reasons with the team and address recurring order-entry, availability, or preparation delays.',
    });
  }

  if (inventory.lowStockItems.length > 0) {
    const names = inventory.lowStockItems.slice(0, 3).map((item) => item.name).join(', ');
    recommendations.push({
      category: 'inventory',
      priority: 'high',
      title: 'Replenish low-stock ingredients',
      insight: `${inventory.lowStockItems.length} inventory items are projected to run low within 14 days.`,
      action: `Review stock and plan replenishment for ${names}${inventory.lowStockItems.length > 3 ? ' and other flagged items' : ''}.`,
    });
  }

  if (inventory.overallWastageRatePct >= 10) {
    recommendations.push({
      category: 'inventory',
      priority: inventory.overallWastageRatePct >= 20 ? 'high' : 'medium',
      title: 'Reduce inventory wastage',
      insight: `Recorded wastage is ${inventory.overallWastageRatePct.toFixed(1)}% of processed inventory.`,
      action: 'Review the highest-wastage ingredients and adjust preparation quantities or storage practices.',
    });
  }

  if (summary.estimatedProfit < 0 || (summary.totalRevenue > 0 && summary.profitMarginPct < 10)) {
    recommendations.push({
      category: 'risk',
      priority: summary.estimatedProfit < 0 ? 'high' : 'medium',
      title: 'Review expenses and margins',
      insight: summary.estimatedProfit < 0
        ? `Recorded expenses exceeded revenue by ₹${Math.abs(summary.estimatedProfit).toFixed(2)}.`
        : `Estimated profit margin is ${summary.profitMarginPct.toFixed(1)}%.`,
      action: 'Check the largest expense categories and review pricing or purchasing costs before making menu changes.',
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      category: 'operations',
      priority: 'low',
      title: 'Continue monitoring daily performance',
      insight: 'The report did not identify cancellation, low-stock, wastage, or margin thresholds that need immediate attention.',
      action: 'Continue recording orders, purchases, and inventory adjustments so trends remain visible in future reports.',
    });
  }

  const topOpportunity = summary.topRevenueItem !== 'N/A'
    ? `${summary.topRevenueItem} generated the most revenue in this period; review its availability and contribution margin.`
    : 'No paid sales were recorded in this period; verify that orders and payments are being entered.';
  const topRisk = recommendations.find((item) => item.priority === 'high')?.insight
    ?? recommendations[0].insight;

  return {
    enabled: false,
    model: 'rules',
    executiveSentence: `This period recorded ${summary.totalOrders} orders, ₹${summary.totalRevenue.toFixed(2)} in revenue, and ₹${summary.estimatedProfit.toFixed(2)} in estimated profit.`,
    topOpportunity,
    topRisk,
    recommendations,
    rawResponseMs: 0,
  };
}

// Ã¢â€â‚¬Ã¢â€â‚¬ Row types returned by $queryRaw Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

interface DayRow   { date: Date; revenue: unknown; order_count: unknown }
interface HourRow  { hour: unknown; revenue: unknown; order_count: unknown }
interface CatRow   { category: string; revenue: unknown; order_count: unknown }
interface ItemRow  { name: string; revenue: unknown; total_qty: unknown }
interface DowRow   { dow: unknown; cnt: unknown; revenue: unknown }
interface TableRow { table_number: string; order_count: unknown; revenue: unknown }
interface WasteDayRow { date: Date; qty: unknown }
interface CashFlowRow  { date: Date; inflow: unknown; outflow: unknown }
interface InventoryRow {
  item_id: string; item_name: string; unit: string
  total_purchased: unknown; total_cost: unknown
  total_processed: unknown; total_usable: unknown
  total_wastage: unknown; avg_yield: unknown; current_stock: unknown
}
interface ClosingVarianceRow {
  item_id: string; item_name: string
  avg_variance_pct: unknown; total_variance: unknown; occurrences: unknown
}
interface SalaryAdjRow { bonuses: unknown; deductions: unknown }
interface ProcessDayRow { date: Date; runs: unknown; total_output: unknown; total_wastage: unknown }
interface AvgItemsRow   { avg_items: unknown }
interface OrderDailyRow { date: Date; cnt: unknown; revenue: unknown }
interface WaiterRow {
  staff_id: string;
  staff_name: string;
  order_count: unknown;
  paid_order_count: unknown;
  revenue: unknown;
}

// Ã¢â€â‚¬Ã¢â€â‚¬ Main analytics function Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

export async function buildReport(
  restaurantId: string,
  from:         string,
  to:           string,
  performedBy:  string,
  restaurantName: string,
  currency:     string,
  aiEnabled:    boolean,
  callClaude:   (p: AIReportPayload) => Promise<FullReport['sections']['aiAnalytics']>,
): Promise<FullReport> {

  const fromDate = new Date(from + 'T00:00:00.000Z');
  const toDate   = new Date(to   + 'T23:59:59.999Z');
  const periodMs = toDate.getTime() - fromDate.getTime();
  const periodDays = Math.max(1, Math.ceil(periodMs / (1000 * 60 * 60 * 24)));

  const prevToDate   = new Date(fromDate.getTime() - 1);
  const prevFromDate = new Date(fromDate.getTime() - periodMs);

  // Keep each report batch on one connection to avoid exhausting the database pool.

  // Batch 1: Revenue (7 queries)
  const [
    revenueAgg,
    prevRevenueAgg,
    revenueByDayRows,
    revenueByHourRows,
    revenueByCatRows,
    topItemRows,
    refundAgg,
  ] = await prisma.$transaction(async (tx) => Promise.all([
    tx.order.aggregate({
      where: { restaurantId, status: { not: 'cancelled' }, paymentStatus: 'paid', paidAt: { gte: fromDate, lte: toDate } },
      _sum: { total: true }, _count: { id: true }, _avg: { total: true },
    }),
    tx.order.aggregate({
      where: { restaurantId, status: { not: 'cancelled' }, paymentStatus: 'paid', paidAt: { gte: prevFromDate, lte: prevToDate } },
      _sum: { total: true }, _count: { id: true },
    }),
    tx.$queryRaw<DayRow[]>`
      SELECT DATE(paid_at AT TIME ZONE 'UTC') AS date,
             SUM(total) AS revenue, COUNT(*) AS order_count
      FROM orders
      WHERE restaurant_id = ${restaurantId} AND status <> 'cancelled' AND payment_status = 'paid'
        AND paid_at >= ${fromDate} AND paid_at <= ${toDate}
      GROUP BY DATE(paid_at AT TIME ZONE 'UTC') ORDER BY date ASC`,
    tx.$queryRaw<HourRow[]>`
      SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE 'UTC') AS hour,
             SUM(total) AS revenue, COUNT(*) AS order_count
      FROM orders
      WHERE restaurant_id = ${restaurantId} AND status <> 'cancelled' AND payment_status = 'paid'
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY EXTRACT(HOUR FROM created_at AT TIME ZONE 'UTC') ORDER BY hour ASC`,
    tx.$queryRaw<CatRow[]>`
      SELECT COALESCE(m.category, 'Uncategorized') AS category,
             SUM(oi.subtotal) AS revenue, COUNT(DISTINCT oi.order_id) AS order_count
      FROM order_items oi
      JOIN menu_items m ON oi.menu_item_id = m.id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.restaurant_id = ${restaurantId} AND o.status <> 'cancelled' AND o.payment_status = 'paid'
        AND o.paid_at >= ${fromDate} AND o.paid_at <= ${toDate}
      GROUP BY COALESCE(m.category, 'Uncategorized') ORDER BY revenue DESC`,
    tx.$queryRaw<ItemRow[]>`
      SELECT oi.name, SUM(oi.subtotal) AS revenue, SUM(oi.quantity) AS total_qty
      FROM order_items oi JOIN orders o ON oi.order_id = o.id
      WHERE o.restaurant_id = ${restaurantId} AND o.status <> 'cancelled' AND o.payment_status = 'paid'
        AND o.paid_at >= ${fromDate} AND o.paid_at <= ${toDate}
      GROUP BY oi.name ORDER BY revenue DESC LIMIT 30`,
    tx.financialLedger.aggregate({
      where: { restaurantId, type: 'REFUND', createdAt: { gte: fromDate, lte: toDate } },
      _sum: { amount: true }, _count: { id: true },
    }),
  ]));

  // Batch 2: Orders (6 queries)
  const [
    allOrdersAgg,
    prevOrdersAgg,
    ordersByDowRows,
    tableRows,
    avgItemsRows,
    dailyOrderRows,
  ] = await prisma.$transaction(async (tx) => Promise.all([
    tx.order.aggregate({
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _count: { id: true },
    }),
    tx.order.aggregate({
      where: { restaurantId, createdAt: { gte: prevFromDate, lte: prevToDate } },
      _count: { id: true },
    }),
    tx.$queryRaw<DowRow[]>`
      SELECT EXTRACT(DOW FROM created_at AT TIME ZONE 'UTC') AS dow,
             COUNT(*) AS cnt, SUM(CASE WHEN status <> 'cancelled' AND payment_status = 'paid' THEN total ELSE 0 END) AS revenue
      FROM orders
      WHERE restaurant_id = ${restaurantId}
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY EXTRACT(DOW FROM created_at AT TIME ZONE 'UTC') ORDER BY dow ASC`,
    tx.$queryRaw<TableRow[]>`
      SELECT table_number, COUNT(*) AS order_count,
             SUM(CASE WHEN payment_status = 'paid' THEN total ELSE 0 END) AS revenue
      FROM orders
      WHERE restaurant_id = ${restaurantId} AND status <> 'cancelled' AND table_number IS NOT NULL
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY table_number ORDER BY revenue DESC LIMIT 20`,
    tx.$queryRaw<AvgItemsRow[]>`
      SELECT AVG(item_count) AS avg_items FROM (
        SELECT oi.order_id, SUM(oi.quantity) AS item_count
        FROM order_items oi JOIN orders o ON oi.order_id = o.id
        WHERE o.restaurant_id = ${restaurantId}
            AND o.status <> 'cancelled'
            AND o.created_at >= ${fromDate} AND o.created_at <= ${toDate}
        GROUP BY oi.order_id
      ) sub`,
    tx.$queryRaw<OrderDailyRow[]>`
      SELECT DATE(created_at AT TIME ZONE 'UTC') AS date, COUNT(*) AS cnt,
             SUM(CASE WHEN status <> 'cancelled' AND payment_status='paid' THEN total ELSE 0 END) AS revenue
      FROM orders WHERE restaurant_id = ${restaurantId}
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY DATE(created_at AT TIME ZONE 'UTC') ORDER BY date ASC`,
  ]));

  // Batch 3: Inventory + supplier (8 queries)
  const [
    inventoryRows,
    wastageByReasonGrp,
    wastageByDayRows,
    adjustmentAgg,
    negAdjCount,
    prevWastageAgg,
    supplierProcessGrp,
    supplierBatchGrp,
  ] = await prisma.$transaction(async (tx) => Promise.all([
    tx.$queryRaw<InventoryRow[]>`
      SELECT i.id AS item_id, i.name AS item_name, i.unit,
        COALESCE(b.total_purchased, 0)  AS total_purchased,
        COALESCE(b.total_cost, 0)       AS total_cost,
        COALESCE(p.total_input, 0)      AS total_processed,
        COALESCE(p.total_usable, 0)     AS total_usable,
        COALESCE(p.total_wastage, 0)    AS total_wastage,
        COALESCE(p.avg_yield, 100)      AS avg_yield,
        COALESCE(net.quantity_available, 0) AS current_stock
      FROM inventory_items i
      LEFT JOIN (
        SELECT item_id, SUM(quantity_purchased) AS total_purchased, SUM(total_cost) AS total_cost
        FROM raw_inventory_batches
        WHERE restaurant_id = ${restaurantId}
          AND created_at >= ${fromDate} AND created_at <= ${toDate}
        GROUP BY item_id
      ) b ON i.id = b.item_id
      LEFT JOIN (
        SELECT input_item_id,
          SUM(input_quantity)   AS total_input,
          SUM(output_quantity)  AS total_usable,
          SUM(wastage_quantity) AS total_wastage,
          AVG(yield_percentage) AS avg_yield
        FROM processing_logs
        WHERE restaurant_id = ${restaurantId}
          AND created_at >= ${fromDate} AND created_at <= ${toDate}
        GROUP BY input_item_id
      ) p ON i.id = p.input_item_id
      LEFT JOIN net_inventory net ON i.id = net.item_id AND net.restaurant_id = ${restaurantId}
      WHERE i.restaurant_id = ${restaurantId} AND i.is_active = true`,
    tx.wastageLog.groupBy({
      by: ['reason'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _sum: { quantity: true },
    }),
    tx.$queryRaw<WasteDayRow[]>`
      SELECT DATE(created_at AT TIME ZONE 'UTC') AS date, SUM(quantity) AS qty
      FROM wastage_logs
      WHERE restaurant_id = ${restaurantId}
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY DATE(created_at AT TIME ZONE 'UTC') ORDER BY date ASC`,
    tx.inventoryAdjustment.aggregate({
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _count: { id: true }, _sum: { adjustmentQuantity: true },
    }),
    tx.inventoryAdjustment.count({
      where: {
        restaurantId,
        adjustmentQuantity: { lt: new Decimal(0) },
        createdAt: { gte: fromDate, lte: toDate },
      },
    }),
    tx.wastageLog.aggregate({
      where: { restaurantId, createdAt: { gte: prevFromDate, lte: prevToDate } },
      _sum: { quantity: true },
    }),
    tx.processingLog.groupBy({
      by: ['supplierName'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _sum: { inputQuantity: true, outputQuantity: true, wastageQuantity: true },
      _avg: { yieldPercentage: true },
      _count: { _all: true },
    }),
    tx.inventoryBatch.groupBy({
      by: ['supplierName'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _sum: { totalCost: true, quantityPurchased: true },
      _count: { _all: true },
    }),
  ]));

  // Batch 4: Kitchen + staff (8 queries)
  const [
    processingByStaffGrp,
    processingByDayRows,
    spoilageCount,
    processingLossCount,
    staffCount,
    salaryPaidAgg,
    salaryByRoleGrp,
    salaryAdjRows,
  ] = await prisma.$transaction(async (tx) => Promise.all([
    tx.processingLog.groupBy({
      by: ['processedBy'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _sum: { inputQuantity: true, outputQuantity: true, wastageQuantity: true },
      _avg: { yieldPercentage: true },
      _count: { _all: true },
    }),
    tx.$queryRaw<ProcessDayRow[]>`
      SELECT DATE(created_at AT TIME ZONE 'UTC') AS date,
        COUNT(*) AS runs, SUM(output_quantity) AS total_output, SUM(wastage_quantity) AS total_wastage
      FROM processing_logs WHERE restaurant_id = ${restaurantId}
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY DATE(created_at AT TIME ZONE 'UTC') ORDER BY date ASC`,
    tx.wastageLog.count({ where: { restaurantId, reason: 'spoilage', createdAt: { gte: fromDate, lte: toDate } } }),
    tx.wastageLog.count({ where: { restaurantId, reason: 'processing_loss', createdAt: { gte: fromDate, lte: toDate } } }),
    tx.staff.count({ where: { restaurantId, isActive: true } }),
    tx.salaryRecord.aggregate({
      where: { restaurantId, status: 'paid', paidAt: { gte: fromDate, lte: toDate } },
      _sum: { finalAmount: true }, _count: { id: true },
    }),
    tx.salaryRecord.groupBy({
      by: ['staffRole'],
      where: { restaurantId, status: 'paid', paidAt: { gte: fromDate, lte: toDate } },
      _sum: { finalAmount: true }, _count: { _all: true },
    }),
    tx.$queryRaw<SalaryAdjRow[]>`
      SELECT
        SUM(CASE WHEN adj->>'type'='bonus' THEN (adj->>'amount')::numeric ELSE 0 END) AS bonuses,
        SUM(CASE WHEN adj->>'type'='deduction' THEN (adj->>'amount')::numeric ELSE 0 END) AS deductions
      FROM salary_records, jsonb_array_elements(adjustments) adj
      WHERE restaurant_id = ${restaurantId} AND status = 'paid'
        AND paid_at >= ${fromDate} AND paid_at <= ${toDate}`,
  ]));

  // Batch 5: Financial + closing + forecast inputs (7 queries)
  const [
    prevRevenueAggB5,   // prev salary for staff section Ã¢â‚¬â€ re-use prev orders slot
    salaryPendingAgg,
    overdueCount,
    ledgerByTypeGrp,
    cashFlowRows,
    closingSessions,
    closingVarianceRows,
  ] = await prisma.$transaction(async (tx) => Promise.all([
    tx.salaryRecord.aggregate({
      where: { restaurantId, status: 'paid', paidAt: { gte: prevFromDate, lte: prevToDate } },
      _sum: { finalAmount: true },
    }),
    tx.salaryRecord.aggregate({
      where: { restaurantId, status: 'pending' },
      _sum: { finalAmount: true },
    }),
    tx.salaryRecord.count({
      where: { restaurantId, status: 'pending', dueDate: { lt: new Date() } },
    }),
    tx.financialLedger.groupBy({
      by: ['type', 'direction'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _sum: { amount: true }, _count: { _all: true },
    }),
    tx.$queryRaw<CashFlowRow[]>`
      SELECT DATE(created_at AT TIME ZONE 'UTC') AS date,
        SUM(CASE WHEN direction='IN'  THEN amount ELSE 0 END) AS inflow,
        SUM(CASE WHEN direction='OUT' THEN amount ELSE 0 END) AS outflow
      FROM financial_ledger
      WHERE restaurant_id = ${restaurantId}
        AND created_at >= ${fromDate} AND created_at <= ${toDate}
      GROUP BY DATE(created_at AT TIME ZONE 'UTC') ORDER BY date ASC`,
    tx.closingSession.findMany({
      where: { restaurantId, closingDate: { gte: fromDate, lte: toDate } },
      orderBy: { closingDate: 'asc' },
      include: { dailyClosings: { select: { varianceQuantity: true } } },
    }),
    tx.$queryRaw<ClosingVarianceRow[]>`
      SELECT dc.item_id, i.name AS item_name,
        AVG(ABS(dc.variance_percent)) AS avg_variance_pct,
        SUM(dc.variance_quantity)     AS total_variance,
        COUNT(*)                      AS occurrences
      FROM daily_closings dc JOIN inventory_items i ON dc.item_id = i.id
      WHERE dc.restaurant_id = ${restaurantId}
        AND dc.closing_date >= ${fromDate} AND dc.closing_date <= ${toDate}
      GROUP BY dc.item_id, i.name ORDER BY avg_variance_pct DESC LIMIT 20`,
  ]));

  // Batch 6: Net inventory + order usage + cancelled count (3 queries)
  const [
    netInventory,
    orderUsageGrp,
    cancelledCount,
  ] = await prisma.$transaction(async (tx) => Promise.all([
    tx.netInventory.findMany({
      where: { restaurantId },
      include: { item: { select: { name: true, unit: true, isActive: true } } },
    }),
    tx.orderInventoryUsage.groupBy({
      by: ['inventoryItemId', 'inventoryItemName'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _sum: { quantityUsed: true },
    }),
    tx.order.count({
      where: { restaurantId, status: 'cancelled', createdAt: { gte: fromDate, lte: toDate } },
    }),
  ]));

  // prevSalaryAgg came from batch 5 (named prevRevenueAggB5 to avoid slot clash)
  const prevSalaryAgg = prevRevenueAggB5;

  // Batch 7: Order status/payment grouping (2 queries Ã¢â‚¬â€ kept last, small)
  const [byStatusGrp, byPayGrp] = await prisma.$transaction(async (tx) => Promise.all([
    tx.order.groupBy({
      by: ['status'],
      where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
      _count: { id: true },
    }),
    tx.order.groupBy({
      by: ['paymentStatus'],
      where: { restaurantId, status: { not: 'cancelled' }, createdAt: { gte: fromDate, lte: toDate } },
      _count: { id: true },
    }),
  ]));

  // Ã¢â€â‚¬Ã¢â€â‚¬ 1. Revenue section Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const totalRevenue   = n(revenueAgg._sum.total);
  const totalPaidOrders = n(revenueAgg._count.id);
  const avgOrderVal    = n(revenueAgg._avg.total);
  const refundTotal    = n(refundAgg._sum.amount);
  const refundCount    = n(refundAgg._count.id);

  const dailyRevArr = revenueByDayRows.map(r => ({
    date:          (r.date as Date).toISOString().split('T')[0],
    revenue:       n(r.revenue),
    orderCount:    n(r.order_count),
    avgOrderValue: n(r.order_count) > 0 ? n(r.revenue) / n(r.order_count) : 0,
  }));

  const totalCatRevenue = revenueByCatRows.reduce((s, r) => s + n(r.revenue), 0);
  const revenueByCategory = revenueByCatRows.map(r => ({
    category:   r.category,
    revenue:    n(r.revenue),
    orderCount: n(r.order_count),
    sharePct:   pct(n(r.revenue), totalCatRevenue),
  }));

  const topItems = topItemRows.map(r => ({
    name: r.name, revenue: n(r.revenue), quantity: n(r.total_qty),
  }));
  const lowItems = [...topItems].sort((a, b) => a.revenue - b.revenue).slice(0, 10);

  const revenueAnalytics: RevenueAnalytics = {
    totalRevenue, totalPaidOrders, avgOrderValue: avgOrderVal,
    refundTotal, refundCount,
    revenueByDay:      dailyRevArr,
    revenueByHour:     revenueByHourRows.map(r => ({ hour: n(r.hour), revenue: n(r.revenue), orderCount: n(r.order_count) })),
    revenueByCategory,
    topItems:  topItems.slice(0, 15),
    lowItems:  lowItems.slice(0, 10),
    sparkline: dailyRevArr.map(d => d.revenue),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 2. Order analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const totalOrders = n(allOrdersAgg._count.id);

  const byStatus:        Record<string, number> = {};
  const byPaymentStatus: Record<string, number> = {};
  byStatusGrp.forEach(r => { byStatus[r.status]              = n(r._count.id); });
  byPayGrp.forEach(r    => { byPaymentStatus[r.paymentStatus] = n(r._count.id); });

  const hourCounts = revenueByHourRows.map(r => n(r.order_count));
  const peakHour   = hourCounts.length > 0
    ? n(revenueByHourRows[hourCounts.indexOf(Math.max(...hourCounts))].hour)
    : 0;

  const dowArr = ordersByDowRows.map(r => ({
    dow:     n(r.dow),
    label:   DOW_LABELS[n(r.dow)] ?? 'Unknown',
    count:   n(r.cnt),
    revenue: n(r.revenue),
  }));
  const peakDow = dowArr.length > 0
    ? dowArr.reduce((m, r) => r.count > m.count ? r : m, dowArr[0])
    : null;

  const orderAnalytics: OrderAnalytics = {
    totalOrders, byStatus, byPaymentStatus,
    cancellationRatePct: pct(cancelledCount, totalOrders),
    avgItemsPerOrder:    Math.round(n(avgItemsRows[0]?.avg_items) * 10) / 10,
    ordersByHour:        revenueByHourRows.map(r => ({ hour: n(r.hour), count: n(r.order_count) })),
    ordersByDow:         dowArr,
    peakHour,
    peakDay:             peakDow?.label ?? 'N/A',
    tableUtilization:    tableRows.map(r => ({ tableNumber: r.table_number, orderCount: n(r.order_count), revenue: n(r.revenue) })),
    dailyOrderCounts:    dailyOrderRows.map(r => ({ label: (r.date as Date).toISOString().split('T')[0], value: n(r.cnt) })),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 3. Inventory analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const items: InventoryItemSummary[] = inventoryRows.map(r => {
    const proc = n(r.total_processed); const waste = n(r.total_wastage);
    return {
      itemId:            r.item_id,
      itemName:          r.item_name,
      unit:              r.unit,
      totalPurchased:    n(r.total_purchased),
      totalPurchaseCost: n(r.total_cost),
      totalProcessed:    proc,
      totalUsable:       n(r.total_usable),
      totalWastage:      waste,
      wastageRatePct:    pct(waste, proc),
      avgYieldPct:       n(r.avg_yield),
      currentStock:      n(r.current_stock),
      adjustmentCount:   0,
    };
  });

  const totalPurchaseCost = items.reduce((s, i) => s + i.totalPurchaseCost, 0);
  const totalWastageQty   = items.reduce((s, i) => s + i.totalWastage, 0);
  const totalProcessed    = items.reduce((s, i) => s + i.totalProcessed, 0);
  const avgYieldOverall   = totalProcessed > 0
    ? pct(items.reduce((s, i) => s + i.totalUsable, 0), totalProcessed)
    : 100;

  // Adjustment counts per item Ã¢â‚¬â€ small targeted query
  const adjByItem = await prisma.inventoryAdjustment.groupBy({
    by: ['itemId'],
    where: { restaurantId, createdAt: { gte: fromDate, lte: toDate } },
    _count: { id: true },
  });
  const adjMap = new Map(adjByItem.map(a => [a.itemId, n(a._count.id)]));
  items.forEach(i => { i.adjustmentCount = adjMap.get(i.itemId) ?? 0; });

  const wastageByDayArr = wastageByDayRows.map(r => ({
    label: (r.date as Date).toISOString().split('T')[0],
    value: n(r.qty),
  }));

  const avgDailyUsageMap = new Map(
    orderUsageGrp.map(u => [u.inventoryItemId, n(u._sum.quantityUsed) / periodDays]),
  );

  const lowStockItems = netInventory
    .filter(ni => ni.item.isActive)
    .map(ni => {
      const stock = n(ni.quantityAvailable);
      const dailyUsage = avgDailyUsageMap.get(ni.itemId) ?? 0;
      const days = dailyUsage > 0 ? Math.floor(stock / dailyUsage) : 999;
      return { itemId: ni.itemId, name: ni.item.name, unit: ni.item.unit, currentStock: stock, avgDailyUsage: Math.round(dailyUsage * 1000) / 1000, daysUntilEmpty: days };
    })
    .filter(i => i.daysUntilEmpty < 14)
    .sort((a, b) => a.daysUntilEmpty - b.daysUntilEmpty)
    .slice(0, 15);

  const inventoryAnalytics: InventoryAnalytics = {
    totalPurchaseCost, totalWastageQty, avgYieldPct: avgYieldOverall,
    overallWastageRatePct: pct(totalWastageQty, totalProcessed),
    adjustmentCount:   n(adjustmentAgg._count.id),
    negAdjustmentCount: negAdjCount,
    items: items.filter(i => i.totalPurchased > 0 || i.totalProcessed > 0 || i.currentStock > 0)
                .sort((a, b) => b.totalPurchaseCost - a.totalPurchaseCost),
    wastageByReason: wastageByReasonGrp.map(r => ({ label: r.reason, value: n(r._sum.quantity) })),
    wastageByDay:    wastageByDayArr,
    lowStockItems,
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 4. Supplier analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const batchCostMap = new Map(supplierBatchGrp.map(b => [
    b.supplierName ?? 'Unknown',
    { cost: n(b._sum.totalCost), batches: n(b._count._all) },
  ]));

  const suppliers: SupplierMetrics[] = supplierProcessGrp
    .filter(s => s.supplierName)
    .map(s => {
      const name   = s.supplierName!;
      const input  = n(s._sum.inputQuantity);
      const usable = n(s._sum.outputQuantity);
      const waste  = n(s._sum.wastageQuantity);
      const bData  = batchCostMap.get(name) ?? { cost: 0, batches: 0 };
      return {
        supplierName: name, totalInput: input, totalUsable: usable, totalWastage: waste,
        yieldPct:   pct(usable, input), wastagePct: pct(waste, input),
        runCount:   n(s._count._all),   totalCost: bData.cost,  batchCount: bData.batches,
      };
    })
    .sort((a, b) => b.totalInput - a.totalInput);

  const mostEfficient = suppliers.length > 0
    ? [...suppliers].sort((a, b) => b.yieldPct - a.yieldPct)[0].supplierName : 'N/A';
  const highestWastage = suppliers.length > 0
    ? [...suppliers].sort((a, b) => b.wastagePct - a.wastagePct)[0].supplierName : 'N/A';
  const topByVolume = suppliers.length > 0 ? suppliers[0].supplierName : 'N/A';

  const supplierAnalytics: SupplierAnalytics = { suppliers, topByVolume, mostEfficientByYield: mostEfficient, highestWastageSupplier: highestWastage };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 5. Kitchen analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const spoilageByStaff = await prisma.wastageLog.groupBy({
    by: ['referenceId'],
    where: { restaurantId, reason: 'spoilage', createdAt: { gte: fromDate, lte: toDate } },
    _count: { _all: true },
  });
  const spoilageRefIds = spoilageByStaff.map(s => s.referenceId).filter(Boolean) as string[];
  const spoilageLogs = spoilageRefIds.length > 0
    ? await prisma.processingLog.findMany({
        where: { id: { in: spoilageRefIds } },
        select: { id: true, processedBy: true },
      })
    : [];
  const spoilageStaffSet = new Set(spoilageLogs.map(l => l.processedBy));

  const kitchenByStaff = processingByStaffGrp.map(s => ({
    staffId:      s.processedBy,
    runCount:     n(s._count._all),
    totalInput:   n(s._sum.inputQuantity),
    totalUsable:  n(s._sum.outputQuantity),
    totalWastage: n(s._sum.wastageQuantity),
    avgYield:     Math.round(n(s._avg.yieldPercentage) * 100) / 100,
    spoilageRuns: spoilageStaffSet.has(s.processedBy) ? 1 : 0,
  }));

  const kitchenAnalytics: KitchenAnalytics = {
    totalRuns:          processingByStaffGrp.reduce((s, r) => s + n(r._count._all), 0),
    avgYieldOverall:    avg(kitchenByStaff.map(k => k.avgYield)),
    spoilageEventCount: spoilageCount,
    processingLossCount,
    byStaff: kitchenByStaff,
    processingByDay: processingByDayRows.map(r => ({
      date: (r.date as Date).toISOString().split('T')[0],
      runs: n(r.runs), totalOutput: n(r.total_output), totalWastage: n(r.total_wastage),
    })),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 6. Staff analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const salaryCost   = n(salaryPaidAgg._sum.finalAmount);
  const bonuses      = n(salaryAdjRows[0]?.bonuses);
  const deductions   = n(salaryAdjRows[0]?.deductions);

  const waiterGrp = await prisma.$queryRaw<WaiterRow[]>`
    SELECT o.created_by AS staff_id,
           COALESCE(NULLIF(u.name, ''), 'Staff ' || LEFT(o.created_by, 8)) AS staff_name,
           COUNT(*) AS order_count,
           COUNT(*) FILTER (WHERE o.payment_status = 'paid') AS paid_order_count,
           COALESCE(SUM(o.total) FILTER (WHERE o.payment_status = 'paid'), 0) AS revenue
    FROM orders o
    LEFT JOIN users u ON u.id = o.created_by
    WHERE o.restaurant_id = ${restaurantId}
    AND o.status <> 'cancelled'
    AND o.created_at >= ${fromDate} AND o.created_at <= ${toDate}
    GROUP BY o.created_by, u.name`;

  const waiterPerformance = waiterGrp.map(w => ({
    staffId:       w.staff_id,
    staffName:     w.staff_name,
    ordersCreated: n(w.order_count),
    revenue:       n(w.revenue),
    avgOrderValue: n(w.paid_order_count) > 0 ? n(w.revenue) / n(w.paid_order_count) : 0,
  })).sort((a, b) => b.ordersCreated - a.ordersCreated);

  const managerGrp = closingSessions.reduce<Map<string, { count: number; totalVarPct: number }>>((m, s) => {
    const e = m.get(s.performedBy) ?? { count: 0, totalVarPct: 0 };
    e.count++;
    e.totalVarPct += n(s.cashVariancePercent);
    m.set(s.performedBy, e);
    return m;
  }, new Map());

  const staffAnalytics: StaffAnalytics = {
    totalActiveStaff:   staffCount,
    salaryCost,
    pendingSalaryTotal: n(salaryPendingAgg._sum.finalAmount),
    overdueCount,
    bonusesTotal:  bonuses,
    deductionsTotal: deductions,
    salaryByRole: salaryByRoleGrp.map(r => ({
      role: r.staffRole ?? 'Unknown',
      count: n(r._count._all),
      total: n(r._sum.finalAmount),
    })),
    kitchenPerformance: kitchenByStaff.map(k => ({
      staffId: k.staffId, avgYield: k.avgYield, runCount: k.runCount, totalWastage: k.totalWastage,
    })),
    waiterPerformance,
    managerClosing: Array.from(managerGrp.entries()).map(([staffId, d]) => ({
      staffId, sessionCount: d.count, avgVariancePct: Math.round((d.totalVarPct / d.count) * 100) / 100,
    })),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 7. Financial health Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const totalInflow  = ledgerByTypeGrp.filter(r => r.direction === 'IN').reduce((s, r) => s + n(r._sum.amount), 0);
  const totalOutflow = ledgerByTypeGrp.filter(r => r.direction === 'OUT').reduce((s, r) => s + n(r._sum.amount), 0);

  const invExpense  = ledgerByTypeGrp.filter(r => r.type === 'INVENTORY_PURCHASE').reduce((s, r) => s + n(r._sum.amount), 0);
  const salExp      = ledgerByTypeGrp.filter(r => r.type === 'SALARY_PAYMENT').reduce((s, r) => s + n(r._sum.amount), 0);
  const posAdj      = ledgerByTypeGrp.filter(r => r.type === 'POSITIVE_CLOSING_ADJUSTMENT').reduce((s, r) => s + n(r._sum.amount), 0);
  const negAdj      = ledgerByTypeGrp.filter(r => r.type === 'NEGATIVE_CLOSING_ADJUSTMENT').reduce((s, r) => s + n(r._sum.amount), 0);

  const financialHealthAnalytics: FinancialHealthAnalytics = {
    totalInflow, totalOutflow, netCashPosition: totalInflow - totalOutflow,
    inventoryExpense: invExpense, salaryExpense: salExp,
    refundTotal, closingAdjustmentNet: posAdj - negAdj,
    operatingExpenseRatio: pct(totalOutflow, totalInflow),
    byLedgerType: ledgerByTypeGrp.map(r => ({
      type: r.type, direction: r.direction, total: n(r._sum.amount), count: n(r._count._all),
    })),
    dailyCashFlow: cashFlowRows.map(r => ({
      date: (r.date as Date).toISOString().split('T')[0],
      inflow: n(r.inflow), outflow: n(r.outflow), net: n(r.inflow) - n(r.outflow),
    })),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 8. Closing analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const varPcts   = closingSessions.map(s => Math.abs(n(s.cashVariancePercent)));
  const invLoss   = closingSessions.reduce((s, sess) =>
    s + sess.dailyClosings.reduce((ss, dc) => ss + Math.min(0, n(dc.varianceQuantity)), 0), 0);

  const closingAnalytics: ClosingAnalytics = {
    totalSessions:        closingSessions.length,
    avgCashVariancePct:   avg(varPcts),
    maxCashVariancePct:   varPcts.length > 0 ? Math.max(...varPcts) : 0,
    sessionsAbove5PctVar: varPcts.filter(v => v > 5).length,
    totalInventoryLoss:   Math.abs(invLoss),
    mostProblematicItem:  closingVarianceRows[0]?.item_name ?? 'N/A',
    cashVarianceByDay:    closingSessions.map(s => ({
      label: new Date(s.closingDate).toISOString().split('T')[0],
      value: n(s.cashVariance),
    })),
    inventoryVarianceSummary: closingVarianceRows.map(r => ({
      itemId:         r.item_id,
      itemName:       r.item_name,
      avgVariancePct: Math.round(n(r.avg_variance_pct) * 100) / 100,
      totalVariance:  n(r.total_variance),
      occurrences:    n(r.occurrences),
    })),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 9. Anomaly detection Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const anomalies: Anomaly[] = [];
  let anomId = 0;

  function checkSeries(series: number[], dates: string[], type: string, label: string) {
    if (series.length < 5) return;
    const mu = avg(series);
    const sd = stddev(series);
    if (sd < 0.01) return;
    series.forEach((v, i) => {
      const z = (v - mu) / sd;
      if (Math.abs(z) < 2) return;
      const sev = Math.abs(z) >= 3 ? 'high' : 'medium';
      const dir = v > mu ? 'spike' : 'drop';
      anomalies.push({
        id: `a${++anomId}`, type, severity: sev, date: dates[i],
        description: `${label} ${dir} on ${dates[i]}: ${v.toFixed(2)} (${z > 0 ? '+' : ''}${z.toFixed(1)} standard deviations from the average of ${mu.toFixed(2)})`,
        value: v, zScore: z,
      });
    });
  }

  checkSeries(dailyRevArr.map(d => d.revenue), dailyRevArr.map(d => d.date), 'revenue_anomaly', 'Revenue');
  checkSeries(wastageByDayArr.map(d => d.value), wastageByDayArr.map(d => d.label), 'wastage_spike', 'Wastage');
  checkSeries(
    closingSessions.map(s => Math.abs(n(s.cashVariancePercent))),
    closingSessions.map(s => new Date(s.closingDate).toISOString().split('T')[0]),
    'cash_variance', 'Cash variance',
  );

  if (orderAnalytics.cancellationRatePct > 25) {
    anomalies.push({
      id: `a${++anomId}`, type: 'high_cancellation_rate', severity: 'high',
      description: `Order cancellation rate is ${orderAnalytics.cancellationRatePct.toFixed(1)}%. The review threshold is 25%.`,
      value: orderAnalytics.cancellationRatePct,
    });
  }
  if (closingAnalytics.sessionsAbove5PctVar > 0 && closingSessions.length > 0) {
    const ratio = pct(closingAnalytics.sessionsAbove5PctVar, closingSessions.length);
    if (ratio > 30) {
      anomalies.push({
        id: `a${++anomId}`, type: 'recurring_cash_variance', severity: 'high',
        description: `${ratio.toFixed(0)}% of closing sessions have >5% cash variance`,
        value: ratio,
      });
    }
  }
  if (inventoryAnalytics.negAdjustmentCount > 5) {
    anomalies.push({
      id: `a${++anomId}`, type: 'excess_inventory_adjustments', severity: 'medium',
      description: `${inventoryAnalytics.negAdjustmentCount} negative inventory adjustments were recorded in this period. Review them for possible manual corrections or losses.`,
      value: inventoryAnalytics.negAdjustmentCount,
    });
  }

  const riskScore = Math.min(100,
    anomalies.filter(a => a.severity === 'high').length   * 20 +
    anomalies.filter(a => a.severity === 'medium').length * 10 +
    anomalies.filter(a => a.severity === 'low').length    *  5,
  );

  const riskAnalytics: RiskAnalytics = {
    riskScore, anomalies,
    highCount: anomalies.filter(a => a.severity === 'high').length,
    medCount:  anomalies.filter(a => a.severity === 'medium').length,
    lowCount:  anomalies.filter(a => a.severity === 'low').length,
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 10. Forecasting Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const revSeries = dailyRevArr.map(d => d.revenue);
  const { slope, intercept } = linReg(revSeries);
  const confidence: ForecastAnalytics['confidenceLevel'] =
    revSeries.length >= 14 ? 'high' : revSeries.length >= 7 ? 'medium' : 'low';
  const trendPct = revSeries.length > 1 && avg(revSeries.slice(-3)) > 0
    ? pct(slope, avg(revSeries))
    : 0;
  const trendDir: ForecastAnalytics['trendDirection'] =
    Math.abs(trendPct) < 2 ? 'flat' : trendPct > 0 ? 'up' : 'down';

  const lastDayIdx = revSeries.length;
  const projectedDays = Array.from({ length: 7 }, (_, i) => {
    const val = Math.max(0, slope * (lastDayIdx + i) + intercept);
    const d   = new Date(toDate.getTime() + (i + 1) * 86400000);
    return { label: d.toISOString().split('T')[0], value: Math.round(val * 100) / 100 };
  });

  const nextWeek  = projectedDays.reduce((s, d) => s + d.value, 0);
  const nextMonth = nextWeek * (30 / 7);

  const depletions = netInventory
    .filter(ni => ni.item.isActive)
    .map(ni => {
      const stock = n(ni.quantityAvailable);
      const usage = avgDailyUsageMap.get(ni.itemId) ?? 0;
      const days  = usage > 0 ? Math.floor(stock / usage) : 999;
      return { itemId: ni.itemId, name: ni.item.name, unit: ni.item.unit, currentStock: stock, avgDailyUsage: usage, daysUntilEmpty: days };
    })
    .filter(d => d.avgDailyUsage > 0)
    .sort((a, b) => a.daysUntilEmpty - b.daysUntilEmpty)
    .slice(0, 10);

  const forecastAnalytics: ForecastAnalytics = {
    nextWeekEstimate:       Math.round(nextWeek * 100) / 100,
    nextMonthEstimate:      Math.round(nextMonth * 100) / 100,
    confidenceLevel:        confidence,
    trendDirection:         trendDir,
    trendPct:               Math.round(trendPct * 100) / 100,
    projectedDays,
    inventoryDepletions:    depletions,
    pendingSalaryNextMonth: n(salaryPendingAgg._sum.finalAmount),
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 11. Executive summary Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const prevRevenue = n(prevRevenueAgg._sum.total);
  const prevOrders  = n(prevOrdersAgg._count.id);
  const prevWastage = n(prevWastageAgg._sum.quantity);

  const totalExpenses   = totalOutflow;
  const estimatedProfit = totalRevenue - totalExpenses;

  let healthScore = 100;
  const cancelRate = orderAnalytics.cancellationRatePct;
  if (cancelRate > 20) healthScore -= 20; else if (cancelRate > 10) healthScore -= 10;
  const wastePct = inventoryAnalytics.overallWastageRatePct;
  if (wastePct > 30) healthScore -= 15; else if (wastePct > 20) healthScore -= 8;
  const margin = totalRevenue > 0 ? (estimatedProfit / totalRevenue) * 100 : 0;
  if (margin < 5) healthScore -= 25; else if (margin < 15) healthScore -= 15;
  if (closingAnalytics.avgCashVariancePct > 10) healthScore -= 15;
  else if (closingAnalytics.avgCashVariancePct > 5) healthScore -= 8;
  healthScore -= Math.min(20, anomalies.filter(a => a.severity === 'high').length * 5);
  if (margin > 30) healthScore += 5;
  if (wastePct < 5) healthScore += 5;
  if (closingAnalytics.avgCashVariancePct < 1) healthScore += 5;
  healthScore = Math.max(0, Math.min(100, Math.round(healthScore)));

  const highestWastageItem = items.length > 0
    ? [...items].sort((a, b) => b.totalWastage - a.totalWastage)[0].itemName
    : 'N/A';
  const topRevenueItem = topItems[0]?.name ?? 'N/A';
  const topCategory    = revenueByCategory[0]?.category ?? 'N/A';

  const executiveSummary: ExecutiveSummary = {
    totalRevenue, totalExpenses, estimatedProfit,
    profitMarginPct: pct(estimatedProfit, totalRevenue),
    totalOrders, completedOrders: (byStatus['ready'] ?? 0) + (byStatus['delivered'] ?? 0) + (byStatus['paid'] ?? 0),
    cancelledOrders: cancelledCount,
    cancellationRatePct: cancelRate,
    avgOrderValue: avgOrderVal,
    inventoryCost: invExpense,
    salaryCost,
    totalWastageQty,
    topRevenueItem, topSellingCategory: topCategory, highestWastageItem,
    operationalHealthScore: healthScore,
    periodVsPrior: {
      revenuePct: growthPct(totalRevenue, prevRevenue),
      ordersPct:  growthPct(totalOrders, prevOrders),
      wastagePct: growthPct(totalWastageQty, prevWastage),
    },
  };

  // Ã¢â€â‚¬Ã¢â€â‚¬ 12. Build AI payload Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const aiPayload: AIReportPayload = {
    period:    { from, to, days: periodDays },
    currency,
    executive: {
      totalRevenue, totalExpenses, estimatedProfit,
      profitMarginPct: pct(estimatedProfit, totalRevenue),
      cancellationRatePct: cancelRate,
      avgOrderValue: avgOrderVal,
      operationalHealthScore: healthScore,
      priorRevenuePct: growthPct(totalRevenue, prevRevenue),
    },
    revenue: {
      topItem: topRevenueItem, topCategory, peakHour,
      avgDailyRevenue: Math.round(totalRevenue / periodDays * 100) / 100,
      revenueGrowthTrend: trendDir,
    },
    inventory: {
      totalWastage: totalWastageQty, avgYieldPct: avgYieldOverall,
      overallWastageRatePct: inventoryAnalytics.overallWastageRatePct,
      lowStockCount: lowStockItems.length,
      adjustmentCount: n(adjustmentAgg._count.id),
      highestWastageItem,
    },
    suppliers: { mostEfficient, highestWastage, count: suppliers.length },
    financial: {
      netCashPosition: totalInflow - totalOutflow,
      salaryExpense: salExp, inventoryExpense: invExpense,
      operatingExpenseRatio: pct(totalOutflow, totalInflow),
    },
    closing: {
      avgVariancePct: closingAnalytics.avgCashVariancePct,
      sessionsAbove5Pct: closingAnalytics.sessionsAbove5PctVar,
      mostProblematicItem: closingAnalytics.mostProblematicItem,
    },
    risk: {
      riskScore, anomalyCount: anomalies.length,
      topAnomalies: anomalies.slice(0, 3).map(a => a.description),
    },
    forecast: {
      nextWeekEstimate: forecastAnalytics.nextWeekEstimate,
      trendPct, lowStockItems: depletions.slice(0, 5).map(d => `${d.name} (${d.daysUntilEmpty}d)`),
    },
    staff: { overdueCount, bonusesTotal: bonuses, deductionsTotal: deductions },
  };

  const requestedAI = aiEnabled ? await callClaude(aiPayload) : null;
  const aiAnalytics = requestedAI?.enabled
    ? requestedAI
    : buildDataDrivenRecommendations(executiveSummary, inventoryAnalytics);

  // Ã¢â€â‚¬Ã¢â€â‚¬ Assemble final report Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  const reportId: string = crypto.randomUUID();
  const meta: ReportMeta = {
    reportId, restaurantId, restaurantName, currency,
    from, to, periodDays, generatedAt: new Date().toISOString(),
    generatedBy: performedBy, aiEnabled: aiAnalytics.enabled, fromCache: false,
  };

  return {
    meta,
    sections: {
      executiveSummary, revenueAnalytics, orderAnalytics,
      inventoryAnalytics, supplierAnalytics, kitchenAnalytics,
      staffAnalytics, financialHealthAnalytics, closingAnalytics,
      riskAnalytics, forecastAnalytics, aiAnalytics,
    },
  };
}
