// Mirror of backend reports.types.ts — keep in sync manually

export interface ChartPoint   { label: string; value: number }
export interface RankedItem   { name: string; value: number; share?: number }
export type     AnomalySeverity = 'low' | 'medium' | 'high'

export interface ReportMeta {
  reportId:       string
  restaurantId:   string
  restaurantName: string
  currency:       string
  from:           string
  to:             string
  periodDays:     number
  generatedAt:    string
  generatedBy:    string
  aiEnabled:      boolean
  fromCache:      boolean
}

export interface ExecutiveSummary {
  totalRevenue:          number
  totalExpenses:         number
  estimatedProfit:       number
  profitMarginPct:       number
  totalOrders:           number
  completedOrders:       number
  cancelledOrders:       number
  cancellationRatePct:   number
  avgOrderValue:         number
  inventoryCost:         number
  salaryCost:            number
  totalWastageQty:       number
  topRevenueItem:        string
  topSellingCategory:    string
  highestWastageItem:    string
  operationalHealthScore: number
  periodVsPrior: {
    revenuePct:  number | null
    ordersPct:   number | null
    wastagePct:  number | null
  }
}

export interface DailyRevenue {
  date:          string
  revenue:       number
  orderCount:    number
  avgOrderValue: number
}

export interface RevenueAnalytics {
  totalRevenue:      number
  totalPaidOrders:   number
  avgOrderValue:     number
  refundTotal:       number
  refundCount:       number
  revenueByDay:      DailyRevenue[]
  revenueByHour:     { hour: number; revenue: number; orderCount: number }[]
  revenueByCategory: { category: string; revenue: number; orderCount: number; sharePct: number }[]
  topItems:          { name: string; revenue: number; quantity: number }[]
  lowItems:          { name: string; revenue: number; quantity: number }[]
  sparkline:         number[]
}

export interface OrderAnalytics {
  totalOrders:         number
  byStatus:            Record<string, number>
  byPaymentStatus:     Record<string, number>
  cancellationRatePct: number
  avgItemsPerOrder:    number
  ordersByHour:        { hour: number; count: number }[]
  ordersByDow:         { dow: number; label: string; count: number; revenue: number }[]
  peakHour:            number
  peakDay:             string
  tableUtilization:    { tableNumber: string; orderCount: number; revenue: number }[]
  dailyOrderCounts:    ChartPoint[]
}

export interface InventoryItemSummary {
  itemId:            string
  itemName:          string
  unit:              string
  totalPurchased:    number
  totalPurchaseCost: number
  totalProcessed:    number
  totalUsable:       number
  totalWastage:      number
  wastageRatePct:    number
  avgYieldPct:       number
  currentStock:      number
  adjustmentCount:   number
}

export interface InventoryAnalytics {
  totalPurchaseCost:    number
  totalWastageQty:      number
  avgYieldPct:          number
  overallWastageRatePct: number
  adjustmentCount:      number
  negAdjustmentCount:   number
  items:                InventoryItemSummary[]
  wastageByReason:      ChartPoint[]
  wastageByDay:         ChartPoint[]
  lowStockItems:        { itemId: string; name: string; unit: string; currentStock: number; daysUntilEmpty: number }[]
}

export interface SupplierMetrics {
  supplierName: string
  totalInput:   number
  totalUsable:  number
  totalWastage: number
  yieldPct:     number
  wastagePct:   number
  runCount:     number
  totalCost:    number
  batchCount:   number
}

export interface SupplierAnalytics {
  suppliers:              SupplierMetrics[]
  topByVolume:            string
  mostEfficientByYield:   string
  highestWastageSupplier: string
}

export interface KitchenAnalytics {
  totalRuns:           number
  avgYieldOverall:     number
  spoilageEventCount:  number
  processingLossCount: number
  byStaff: {
    staffId: string; runCount: number; totalInput: number
    totalUsable: number; totalWastage: number; avgYield: number; spoilageRuns: number
  }[]
  processingByDay: { date: string; runs: number; totalOutput: number; totalWastage: number }[]
}

export interface StaffAnalytics {
  totalActiveStaff:   number
  salaryCost:         number
  pendingSalaryTotal: number
  overdueCount:       number
  bonusesTotal:       number
  deductionsTotal:    number
  salaryByRole:       { role: string; count: number; total: number }[]
  kitchenPerformance: { staffId: string; avgYield: number; runCount: number; totalWastage: number }[]
  waiterPerformance:  { staffId: string; staffName: string; ordersCreated: number; revenue: number; avgOrderValue: number }[]
  managerClosing:     { staffId: string; sessionCount: number; avgVariancePct: number }[]
}

export interface FinancialHealthAnalytics {
  totalInflow:           number
  totalOutflow:          number
  netCashPosition:       number
  inventoryExpense:      number
  salaryExpense:         number
  refundTotal:           number
  closingAdjustmentNet:  number
  operatingExpenseRatio: number
  byLedgerType:          { type: string; direction: string; total: number; count: number }[]
  dailyCashFlow:         { date: string; inflow: number; outflow: number; net: number }[]
}

export interface ClosingAnalytics {
  totalSessions:           number
  avgCashVariancePct:      number
  maxCashVariancePct:      number
  sessionsAbove5PctVar:    number
  totalInventoryLoss:      number
  mostProblematicItem:     string
  cashVarianceByDay:       ChartPoint[]
  inventoryVarianceSummary: {
    itemId: string; itemName: string
    avgVariancePct: number; totalVariance: number; occurrences: number
  }[]
}

export interface Anomaly {
  id:          string
  type:        string
  severity:    AnomalySeverity
  date?:       string
  description: string
  value:       number
  zScore?:     number
}

export interface RiskAnalytics {
  riskScore: number
  anomalies: Anomaly[]
  criticalCount?: number
  highCount: number
  medCount:  number
  lowCount:  number
}

export interface ForecastAnalytics {
  nextWeekEstimate:    number
  nextMonthEstimate:   number
  confidenceLevel:     'low' | 'medium' | 'high'
  trendDirection:      'up' | 'down' | 'flat'
  trendPct:            number
  projectedDays:       ChartPoint[]
  inventoryDepletions: { itemId: string; name: string; unit: string; currentStock: number; avgDailyUsage: number; daysUntilEmpty: number }[]
  pendingSalaryNextMonth: number
}

export interface AIRecommendation {
  category:        'revenue' | 'inventory' | 'staffing' | 'operations' | 'risk' | 'supplier'
  priority:        'high' | 'medium' | 'low'
  title:           string
  insight:         string
  action:          string
  estimatedImpact?: string
}

export interface AIAnalytics {
  enabled:          boolean
  model:            string
  executiveSentence: string
  topOpportunity:   string
  topRisk:          string
  recommendations:  AIRecommendation[]
  rawResponseMs:    number
}

export interface FullReport {
  meta: ReportMeta
  sections: {
    executiveSummary:         ExecutiveSummary
    revenueAnalytics:         RevenueAnalytics
    orderAnalytics:           OrderAnalytics
    inventoryAnalytics:       InventoryAnalytics
    supplierAnalytics:        SupplierAnalytics
    kitchenAnalytics:         KitchenAnalytics
    staffAnalytics:           StaffAnalytics
    financialHealthAnalytics: FinancialHealthAnalytics
    closingAnalytics:         ClosingAnalytics
    riskAnalytics:            RiskAnalytics
    forecastAnalytics:        ForecastAnalytics
    aiAnalytics:              AIAnalytics
  }
}
