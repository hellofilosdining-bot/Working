# Report Generation System — Complete Logic Reference

**Project:** Restaurant Management System  
**File:** `backend/src/reports/reports.analytics.ts` (core engine, ~955 lines)  
**Sections:** 12 distinct report sections + 1 optional AI layer  

---

## Architecture Overview

The report engine is a single POST endpoint:

```
POST /restaurants/:restaurantId/reports/generate
Body: { from: "YYYY-MM-DD", to: "YYYY-MM-DD", aiEnabled: boolean }
Auth: owner/manager only
Rate limit: 10 reports/minute/restaurant
```

**Pipeline:**
1. Validate date range (max 366 days)
2. Check in-memory cache (15-min TTL, key = `restaurantId:from:to:aiFlag`)
3. Run 7 batched Promise.all() groups (40+ DB queries in parallel)
4. Assemble all 12 sections into `FullReport`
5. Optionally call Claude/Gemini for AI recommendations
6. Cache and return

**Key files:**

| File | Purpose |
|------|---------|
| `reports.analytics.ts` | All calculation logic |
| `reports.ai.ts` | LLM prompt + API call |
| `reports.cache.ts` | 15-min in-memory cache |
| `reports.types.ts` | TypeScript types |
| `reports.schema.ts` | Zod validation |
| `reports.controller.ts` | HTTP handler + audit log |
| `web/src/app/(app)/reports/page.tsx` | Frontend (1436 lines) |

---

## Time Range Handling

Every report is scoped to a date range. Here is the exact date math:

```typescript
const fromDate = new Date(from + 'T00:00:00.000Z')  // Start of selected day (UTC midnight)
const toDate   = new Date(to   + 'T23:59:59.999Z')  // End of selected day (UTC)

const periodMs   = toDate.getTime() - fromDate.getTime()
const periodDays = Math.max(1, Math.ceil(periodMs / (1000 * 60 * 60 * 24)))

// Prior period (same length, immediately before)
const prevToDate   = new Date(fromDate.getTime() - 1)          // 1ms before fromDate
const prevFromDate = new Date(fromDate.getTime() - periodMs)   // same duration back
```

All DB queries filter with `createdAt >= fromDate AND createdAt <= toDate`.

---

## Numeric Helper Functions

These are used throughout the engine:

```typescript
// Safe number conversion (null/undefined → 0)
const n = (v: unknown): number => Number(v ?? 0)

// Percentage rounded to 2 decimal places (division-safe)
const pct = (num: number, den: number): number =>
  den === 0 ? 0 : Math.round((num / den) * 10000) / 100

// Simple mean
const avg = (vals: number[]): number =>
  vals.length === 0 ? 0 : vals.reduce((a, b) => a + b, 0) / vals.length

// Population standard deviation (for anomaly detection)
const stddev = (vals: number[]): number => {
  if (vals.length < 2) return 0
  const m = avg(vals)
  return Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length)
}
```

---

## DB Query Batching (7 Parallel Groups)

To stay within the DB connection pool the engine fires 7 `Promise.all()` calls sequentially, each with multiple parallel queries inside:

| Batch | Queries | What it fetches |
|-------|---------|----------------|
| 1 | 7 | Revenue aggregations, daily/hourly/category breakdown, top items, refunds |
| 2 | 6 | Order counts, day-of-week, table utilization, avg items, daily counts |
| 3 | 8 | Inventory items, wastage by reason/day, adjustments, supplier processing/batches |
| 4 | 8 | Kitchen processing by staff/day, spoilage, staff count, salary aggregations |
| 5 | 7 | Pending salary, overdue count, ledger by type, cash flow, closing sessions/variance |
| 6 | 3 | Net inventory with item details, order usage, cancelled order count |
| 7 | 2 | Orders by status, orders by payment status |

---

## Section 1 — Executive Summary

**Purpose:** Single-page health overview of the entire operation.

### Data Collected

- Total Revenue = `SUM(orders.total)` where status in ('paid','delivered') for the period
- Total Orders = `COUNT(orders)` for all statuses in the period
- Cancelled Orders = `COUNT(orders)` where status = 'cancelled'
- Inventory Cost = `SUM(financial_ledger.amount)` where type = 'INVENTORY_PURCHASE'
- Salary Cost = `SUM(financial_ledger.amount)` where type = 'SALARY_PAYMENT'
- Wastage Quantity = `SUM(wastage_logs.quantity)` for the period
- Top Revenue Item (from revenue analytics section)
- Top Category (from revenue analytics section)
- Highest Wastage Item (from inventory analytics section)

### Key Calculations

```
totalExpenses     = inventoryCost + salaryCost
estimatedProfit   = totalRevenue - totalExpenses
profitMarginPct   = pct(estimatedProfit, totalRevenue)
cancellationRate  = pct(cancelledCount, totalOrders)
avgOrderValue     = totalRevenue / totalPaidOrders
```

### Operational Health Score (0–100)

Starts at 100 and penalties are subtracted, bonuses added:

```
score = 100

// Cancellation rate penalties
if (cancelRate > 20%)  score -= 20
else if (cancelRate > 10%)  score -= 10

// Wastage as % of total inventory processed
wastePct = (totalWastageQty / totalProcessed) * 100
if (wastePct > 30%)  score -= 15
else if (wastePct > 20%)  score -= 8

// Profit margin penalties
if (profitMarginPct < 5%)   score -= 25
else if (profitMarginPct < 15%)  score -= 15

// Cash variance penalties (from closing analytics)
if (avgCashVariancePct > 10%)  score -= 15
else if (avgCashVariancePct > 5%)   score -= 8

// High-severity anomaly penalties
score -= Math.min(20, highSeverityAnomalyCount * 5)

// Performance bonuses
if (profitMarginPct > 30%)  score += 5
if (wastePct < 5%)          score += 5
if (avgCashVariancePct < 1%) score += 5

finalScore = Math.max(0, Math.min(100, score))
```

**Interpretation thresholds (frontend):**
- ≥ 75 → Green (healthy)
- 50–74 → Amber (caution)
- < 50 → Red (critical)

### Period-over-Period Comparisons

Same calculations are run for the prior period (equal length, immediately before the selected range):

```
revenuePct = ((currentRevenue - priorRevenue) / priorRevenue) * 100
ordersPct  = ((currentOrders  - priorOrders)  / priorOrders)  * 100
wastagePct = ((currentWastage - priorWastage) / priorWastage) * 100
```

---

## Section 2 — Revenue & Sales Analytics

**Purpose:** Breakdown of where revenue comes from, when, and which items drive it.

### Aggregations

```sql
-- Core totals
SELECT SUM(total) AS totalRevenue,
       COUNT(*)   AS totalPaidOrders,
       AVG(total) AS avgOrderValue
FROM orders
WHERE restaurantId = ? AND status IN ('paid','delivered')
  AND createdAt BETWEEN fromDate AND toDate

-- Daily revenue
SELECT DATE(createdAt) AS date,
       SUM(total)      AS revenue,
       COUNT(*)        AS orderCount
FROM orders ...
GROUP BY DATE(createdAt)

-- Hourly revenue
SELECT EXTRACT(HOUR FROM createdAt) AS hour,
       SUM(total) AS revenue,
       COUNT(*)   AS orderCount
FROM orders ...
GROUP BY EXTRACT(HOUR FROM createdAt)

-- By category
SELECT mi.category,
       SUM(oi.price * oi.quantity) AS revenue,
       SUM(oi.quantity)            AS quantity
FROM order_items oi
JOIN menu_items mi ON oi.menuItemId = mi.id
JOIN orders o ON oi.orderId = o.id
WHERE ...
GROUP BY mi.category

-- Refunds from ledger
SELECT SUM(amount) AS refundTotal, COUNT(*) AS refundCount
FROM financial_ledger
WHERE type = 'REFUND' AND restaurantId = ? AND ...
```

### Derived Metrics

```
revenueTrend   = daily revenue array (for sparkline chart)
topItems       = top 15 items by revenue, sorted DESC
lowItems       = bottom 10 items by revenue, sorted ASC
avgDailyRevenue = totalRevenue / periodDays
peakHour       = hour with highest revenue sum
```

### Category Share

```
category.sharePct = pct(category.revenue, totalRevenue)
```

---

## Section 3 — Order Analytics

**Purpose:** Order volume, patterns, timing, and table performance.

### Aggregations

```sql
-- Orders by status
SELECT status, COUNT(*) AS count FROM orders WHERE ... GROUP BY status

-- Orders by payment status
SELECT paymentStatus, COUNT(*) AS count FROM orders WHERE ... GROUP BY paymentStatus

-- Orders by day of week (0=Sunday … 6=Saturday)
SELECT EXTRACT(DOW FROM createdAt) AS dow,
       COUNT(*) AS count,
       SUM(total) AS revenue
FROM orders WHERE ...
GROUP BY EXTRACT(DOW FROM createdAt)

-- Orders by hour
SELECT EXTRACT(HOUR FROM createdAt) AS hour, COUNT(*) AS count
FROM orders WHERE ...
GROUP BY EXTRACT(HOUR FROM createdAt)

-- Table utilization (top 20)
SELECT tableNumber,
       COUNT(*) AS orderCount,
       SUM(total) AS revenue
FROM orders WHERE ...
GROUP BY tableNumber
ORDER BY revenue DESC LIMIT 20

-- Average items per order
SELECT AVG(itemCount) FROM (
  SELECT orderId, SUM(quantity) AS itemCount
  FROM order_items WHERE ...
  GROUP BY orderId
)
```

### Derived Metrics

```
cancellationRate = pct(cancelledCount, totalOrders)
peakHour         = hour with max order count
peakDay          = day-of-week label with max order count
avgItemsPerOrder = SUM(quantity) / distinctOrderCount
```

**Day of week labels:** Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday

---

## Section 4 — Inventory & Wastage Analytics

**Purpose:** Track ingredient cost, processing yield, and wastage efficiency.

### Per-Item Aggregations (InventoryItemSummary)

```sql
-- Purchases in period
SELECT inventoryItemId,
       SUM(quantity)  AS totalPurchased,
       SUM(totalCost) AS totalPurchaseCost
FROM raw_inventory_batches
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY inventoryItemId

-- Processing outcomes
SELECT inventoryItemId,
       SUM(input_quantity)   AS totalProcessed,
       SUM(output_quantity)  AS totalUsable,
       SUM(wastage_quantity) AS totalWastage,
       AVG(yield_percentage) AS avgYieldPct
FROM processing_logs
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY inventoryItemId

-- Current stock
SELECT inventoryItemId, quantity AS currentStock
FROM net_inventory
WHERE restaurantId = ?

-- Inventory adjustments (negative = losses)
SELECT inventoryItemId, COUNT(*) AS adjustmentCount
FROM inventory_adjustments
WHERE restaurantId = ? AND quantity < 0 AND createdAt BETWEEN ...
GROUP BY inventoryItemId
```

### Per-Item Calculated Fields

```
wastageRatePct = pct(totalWastage, totalProcessed)
avgYieldPct    = AVG(yield_percentage) from processing_logs
```

### Aggregate Summary

```
overallWastageRatePct = pct(SUM(totalWastage), SUM(totalProcessed))
overallAvgYieldPct    = weighted average of avgYieldPct across items
highestWastageItem    = item with max wastageRatePct
```

### Wastage Breakdown by Reason

```sql
SELECT reason, SUM(quantity) AS value
FROM wastage_logs
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY reason
-- Reasons: 'spoilage', 'processing_loss', 'expired', 'damaged', etc.
```

### Wastage Trend by Day

```sql
SELECT DATE(createdAt) AS date, SUM(quantity) AS value
FROM wastage_logs WHERE ...
GROUP BY DATE(createdAt)
```

### Low Stock Items (Depletion Forecast)

```
For each item with currentStock > 0:
  totalQuantityUsed  = SUM(order_inventory_usage.quantity) for the period
  avgDailyUsage      = totalQuantityUsed / periodDays
  daysUntilEmpty     = FLOOR(currentStock / avgDailyUsage)

Keep items where: avgDailyUsage > 0 AND daysUntilEmpty < 14
Sort by daysUntilEmpty ASC
```

---

## Section 5 — Supplier Performance Analytics

**Purpose:** Compare suppliers by volume, yield quality, and cost efficiency.

### Per-Supplier Aggregations

```sql
-- From processing_logs grouped by supplierName
SELECT supplierName,
       SUM(input_quantity)   AS totalInput,
       SUM(output_quantity)  AS totalUsable,
       SUM(wastage_quantity) AS totalWastage,
       COUNT(*)              AS runCount,
       AVG(yield_percentage) AS avgYield
FROM processing_logs
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY supplierName

-- From inventory_batches grouped by supplierName
SELECT supplierName,
       SUM(totalCost) AS totalCost,
       COUNT(*)       AS batchCount
FROM raw_inventory_batches
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY supplierName
```

### Per-Supplier Calculations

```
yieldPct   = pct(totalUsable, totalInput)
wastagePct = pct(totalWastage, totalInput)
```

### Rankings

```
topByVolume     = supplier with max totalInput
mostEfficient   = supplier with max yieldPct
highestWastage  = supplier with max wastagePct
```

---

## Section 6 — Kitchen Efficiency Analytics

**Purpose:** Measure each kitchen staff member's food processing quality.

### Per-Staff Aggregations

```sql
SELECT processedBy AS staffId,
       COUNT(*)              AS runCount,
       SUM(input_quantity)   AS totalInput,
       SUM(output_quantity)  AS totalUsable,
       SUM(wastage_quantity) AS totalWastage,
       AVG(yield_percentage) AS avgYield
FROM processing_logs
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY processedBy
```

### Spoilage Detection

```sql
SELECT DISTINCT processedBy AS staffId
FROM wastage_logs
WHERE restaurantId = ? AND reason = 'spoilage' AND createdAt BETWEEN ...
```

Staff member is flagged with `spoilageRuns = 1` if they appear in the spoilage query.

### Daily Processing Trend

```sql
SELECT DATE(createdAt) AS date,
       COUNT(*)              AS runs,
       SUM(output_quantity)  AS totalOutput,
       SUM(wastage_quantity) AS totalWastage
FROM processing_logs WHERE ...
GROUP BY DATE(createdAt)
```

### Aggregate Summary

```
totalRuns      = COUNT(*) from processing_logs for the period
avgYieldPct    = weighted average of avgYield across all staff
spoilageEvents = COUNT(*) from wastage_logs where reason='spoilage'
processingLoss = COUNT(*) from wastage_logs where reason='processing_loss'
```

---

## Section 7 — Staff Performance Analytics

**Purpose:** Salary cost tracking, role breakdown, and individual waiter/manager performance.

### Salary Aggregations

```sql
-- Total paid salary
SELECT SUM(finalAmount) AS totalSalaryPaid,
       SUM(CASE WHEN type='bonus' THEN adjustmentAmount ELSE 0 END) AS bonusesTotal,
       SUM(CASE WHEN type='deduction' THEN adjustmentAmount ELSE 0 END) AS deductionsTotal
FROM salary_records
WHERE restaurantId = ? AND status = 'paid' AND createdAt BETWEEN ...

-- Pending
SELECT SUM(finalAmount) AS pendingSalaryTotal
FROM salary_records
WHERE restaurantId = ? AND status = 'pending'

-- Overdue
SELECT COUNT(*) AS overdueCount
FROM salary_records
WHERE restaurantId = ? AND status = 'pending' AND dueDate < NOW()

-- By role
SELECT s.role, COUNT(s.id) AS staffCount, SUM(sr.finalAmount) AS totalSalary
FROM staff s
JOIN salary_records sr ON sr.staffId = s.id
WHERE sr.restaurantId = ? AND sr.status = 'paid' AND sr.createdAt BETWEEN ...
GROUP BY s.role
```

### Waiter Performance

```sql
SELECT createdBy AS staffId,
       COUNT(*)     AS ordersCreated,
       SUM(total)   AS revenue,
       AVG(total)   AS avgOrderValue
FROM orders
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY createdBy
```

### Manager Closing Performance

```sql
SELECT performedBy AS staffId,
       COUNT(*)                AS sessionCount,
       AVG(ABS(cashVariancePercent)) AS avgVariancePct
FROM closing_sessions
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY performedBy
```

### Active Staff Count

```sql
SELECT COUNT(*) FROM staff WHERE restaurantId = ? AND isActive = true
```

---

## Section 8 — Financial Health Analytics

**Purpose:** Cash flow statement from the financial ledger.

### Ledger Aggregations

```sql
-- Total inflow / outflow
SELECT direction,
       SUM(amount) AS total,
       COUNT(*)    AS txCount
FROM financial_ledger
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY direction
-- direction IN ('IN', 'OUT')

-- By ledger type
SELECT type, direction,
       SUM(amount) AS total,
       COUNT(*)    AS count
FROM financial_ledger WHERE ...
GROUP BY type, direction

-- Daily cash flow
SELECT DATE(createdAt) AS date,
       SUM(CASE WHEN direction='IN'  THEN amount ELSE 0 END) AS inflow,
       SUM(CASE WHEN direction='OUT' THEN amount ELSE 0 END) AS outflow
FROM financial_ledger WHERE ...
GROUP BY DATE(createdAt)
```

### Ledger Types in Use

| Type | Direction | Meaning |
|------|-----------|---------|
| INVENTORY_PURCHASE | OUT | Raw material purchase |
| SALARY_PAYMENT | OUT | Staff salary paid |
| ORDER_PAYMENT | IN | Customer payment received |
| REFUND | OUT | Order refund issued |
| POSITIVE_CLOSING_ADJUSTMENT | IN | Cash surplus at day close |
| NEGATIVE_CLOSING_ADJUSTMENT | OUT | Cash deficit at day close |

### Calculations

```
totalInflow           = SUM(amount WHERE direction='IN')
totalOutflow          = SUM(amount WHERE direction='OUT')
netCashPosition       = totalInflow - totalOutflow
inventoryExpense      = SUM(amount WHERE type='INVENTORY_PURCHASE')
salaryExpense         = SUM(amount WHERE type='SALARY_PAYMENT')
closingAdjustmentNet  = positiveAdjustments - negativeAdjustments
operatingExpenseRatio = pct(totalOutflow, totalInflow)
```

**Threshold:** `operatingExpenseRatio > 80%` → highlighted red in UI

---

## Section 9 — Closing & Cash Variance Analytics

**Purpose:** Audit accuracy of daily cash closes and inventory reconciliation.

### Closing Session Aggregations

```sql
-- Session summary
SELECT COUNT(*) AS totalSessions,
       AVG(ABS(cashVariancePercent)) AS avgCashVariancePct,
       MAX(ABS(cashVariancePercent)) AS maxCashVariancePct
FROM closing_sessions
WHERE restaurantId = ? AND createdAt BETWEEN ...

-- Sessions above 5% threshold
SELECT COUNT(*) AS highVarianceSessions
FROM closing_sessions
WHERE restaurantId = ? AND ABS(cashVariancePercent) > 5 AND createdAt BETWEEN ...

-- Cash variance by day (for chart)
SELECT DATE(createdAt) AS date,
       SUM(ABS(cashVarianceAmount)) AS variance
FROM closing_sessions WHERE ...
GROUP BY DATE(createdAt)
```

### Inventory Variance (from daily_closings table)

```sql
-- Top 20 most problematic items
SELECT inventoryItemId,
       AVG(ABS(variance_percent)) AS avgVariancePct,
       SUM(variance_quantity)     AS totalVariance,
       COUNT(*)                   AS occurrences
FROM daily_closings
WHERE restaurantId = ? AND createdAt BETWEEN ...
GROUP BY inventoryItemId
ORDER BY avgVariancePct DESC LIMIT 20

-- Total inventory loss (negative closings)
SELECT SUM(ABS(variance_quantity)) AS totalInventoryLoss
FROM daily_closings
WHERE restaurantId = ? AND variance_quantity < 0 AND createdAt BETWEEN ...
```

### Most Problematic Item

```
= item with highest avgVariancePct from the inventory variance query
```

---

## Section 10 — Risk & Anomaly Detection

**Purpose:** Statistically identify unusual patterns in revenue, wastage, and cash variance.

### Statistical Anomaly Detection (Z-Score Method)

Applied independently to three time series:
1. Daily revenue
2. Daily wastage quantity
3. Daily cash variance %

**Algorithm:**

```
For each time series:
  1. Collect all data points as array vals[]
  2. If len(vals) < 5 → skip (insufficient data)
  3. μ = avg(vals)
  4. σ = stddev(vals)
  5. If σ < 0.01 → skip (no variance, all values nearly identical)
  6. For each point p at date d:
       z = (p - μ) / σ
       if |z| >= 3  → HIGH severity
       elif |z| >= 2 → MEDIUM severity
       else → not anomalous
  7. direction:
       if z > 0 → 'spike' (unusually high)
       if z < 0 → 'drop'  (unusually low)
```

### Rule-Based Anomalies (Business Logic)

These are appended after statistical detection:

| Rule | Condition | Severity |
|------|-----------|---------|
| High Cancellation Rate | cancellationRate > 25% | HIGH |
| Recurring Cash Variance | >30% of closing sessions have >5% variance | MEDIUM |
| Excess Inventory Adjustments | negative adjustment count > 5 | MEDIUM |

### Risk Score Formula (0–100)

```
riskScore = Math.min(100,
  highSeverityCount   * 20 +
  mediumSeverityCount * 10 +
  lowSeverityCount    *  5
)
```

**Interpretation:**
- 0–25 → Low risk (green)
- 26–50 → Moderate risk (yellow)
- 51–75 → High risk (orange)
- 76–100 → Critical risk (red)

---

## Section 11 — Forecasting

**Purpose:** Predict next week and next month revenue; flag items approaching stockout.

### Revenue Forecast (Linear Regression)

Uses the daily revenue time series from the selected period.

**Regression formulas:**

```
Let x = day index (0, 1, 2, … n-1)
Let y = daily revenue for that day

n      = number of data points
sumX   = Σx
sumY   = Σy
sumXY  = Σ(x * y)
sumX2  = Σ(x²)

slope     = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX²)
intercept = (sumY - slope * sumX) / n
```

**Confidence Level:**

| Data Points | Confidence |
|-------------|------------|
| ≥ 14 days | High |
| 7–13 days | Medium |
| < 7 days | Low |

**Projections:**

```
avgRevenue     = totalRevenue / periodDays
trendPct       = (slope / avgRevenue) * 100

trendDirection:
  if trendPct > 2%  → 'up'
  if trendPct < -2% → 'down'
  else              → 'flat'

7-day projection:
  For dayIndex = 1 to 7:
    projectedRevenue[dayIndex] = slope * (n + dayIndex - 1) + intercept
    (capped at 0 minimum — revenue cannot be negative)

nextWeekEstimate  = SUM(projectedRevenue[1..7])
nextMonthEstimate = nextWeekEstimate * (30 / 7)
```

### Inventory Depletion Forecast

```
For each active inventory item with currentStock > 0:
  totalUsed      = SUM(order_inventory_usage.quantity) in the period
  avgDailyUsage  = totalUsed / periodDays
  daysUntilEmpty = FLOOR(currentStock / avgDailyUsage)

Filter: avgDailyUsage > 0 AND daysUntilEmpty < 14
Sort:   daysUntilEmpty ASC (most urgent first)
```

Items with `daysUntilEmpty < 3` are considered critical; `3–7` are warning.

### Pending Salary Forecast

```
pendingSalaryNextMonth = SUM(finalAmount)
FROM salary_records
WHERE status = 'pending' AND restaurantId = ?
```

---

## Section 12 — AI Recommendations (Optional)

**Purpose:** Generate natural-language actionable insights using an LLM.

**Enabled when:** Environment has `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` and request includes `aiEnabled: true`.

### Data Payload Sent to LLM

A condensed JSON summary of sections 1–11 is sent (not raw DB data):

```typescript
{
  period:    { from, to, days: periodDays }
  currency:  string

  executive: {
    totalRevenue, totalExpenses, estimatedProfit,
    profitMarginPct, cancellationRatePct,
    avgOrderValue, operationalHealthScore,
    priorRevenuePct   // period-over-period delta
  }
  revenue: {
    topItem, topCategory, peakHour,
    avgDailyRevenue, revenueGrowthTrend
  }
  inventory: {
    totalWastage, avgYieldPct, overallWastageRatePct,
    lowStockCount, adjustmentCount, highestWastageItem
  }
  suppliers: { mostEfficient, highestWastage, count }
  financial: {
    netCashPosition, salaryExpense,
    inventoryExpense, operatingExpenseRatio
  }
  closing: {
    avgVariancePct, sessionsAbove5Pct, mostProblematicItem
  }
  risk: { riskScore, anomalyCount, topAnomalies }
  forecast: { nextWeekEstimate, trendPct, lowStockItems }
  staff: { overdueCount, bonusesTotal, deductionsTotal }
}
```

### LLM Response Structure

```typescript
{
  executiveSentence: string          // 1-sentence summary citing key numbers
  topOpportunity: string             // highest-impact growth opportunity
  topRisk: string                    // most critical risk
  recommendations: [                 // exactly 5 items
    {
      category: 'revenue' | 'inventory' | 'staffing'
               | 'operations' | 'risk' | 'supplier'
      priority: 'high' | 'medium' | 'low'
      title:   string   // 5–8 words
      insight: string   // max 80 words, must cite actual numbers from payload
      action:  string   // specific step, max 60 words
      estimatedImpact: string | null  // quantified if possible
    }
  ]
}
```

### System Prompt Rules Given to LLM

- Be specific — reference actual numbers from the payload
- Every recommendation must be actionable and quantifiable
- Keep insight ≤ 80 words, action ≤ 60 words
- Prioritise insights that save money or increase revenue
- Do not hallucinate data not present in the payload

### LLM Provider Selection

```
if ANTHROPIC_API_KEY set → claude-sonnet-4-6 (Claude)
else if GEMINI_API_KEY set → gemini-2.5-flash (Google)
else → AI section is skipped entirely
```

Response time is measured and returned as `rawResponseMs` (shown in UI).

---

## Caching Strategy

```
Cache key: `${restaurantId}:${from}:${to}:${aiEnabled ? '1' : '0'}`
TTL: 15 minutes
Storage: in-process Node.js Map (not Redis)

Hit conditions: exact same restaurant + date range + AI flag
Invalidation: when the restaurant record is modified
              (reportCache.invalidate(restaurantId) is called)

If aiEnabled=true and AI call fails → do NOT cache
  (so a retry can attempt AI again)
If aiEnabled=false → always cache on success
```

---

## Full Report Object Shape (`FullReport`)

```typescript
{
  meta: {
    restaurantId: string
    from: string          // YYYY-MM-DD
    to: string            // YYYY-MM-DD
    periodDays: number
    generatedAt: string   // ISO timestamp
    aiEnabled: boolean
  }
  sections: {
    executiveSummary:        ExecutiveSummary
    revenueAnalytics:        RevenueAnalytics
    orderAnalytics:          OrderAnalytics
    inventoryAnalytics:      InventoryAnalytics
    supplierAnalytics:       SupplierAnalytics
    kitchenAnalytics:        KitchenAnalytics
    staffAnalytics:          StaffAnalytics
    financialHealthAnalytics: FinancialHealthAnalytics
    closingAnalytics:        ClosingAnalytics
    riskAnalytics:           RiskAnalytics
    forecastAnalytics:       ForecastAnalytics
    aiAnalytics:             AiAnalytics | null
  }
}
```

---

## Audit Logging

After every successful report generation, an audit event is persisted:

```typescript
{
  type:         'REPORT_GENERATED'
  restaurantId: string
  performedBy:  string   // manager/owner user ID
  meta: {
    from: string
    to: string
    anomalyCount: number
    healthScore: number
    aiEnabled: boolean
  }
}
```

---

## Quick Reference — All Formulas

| Metric | Formula |
|--------|---------|
| Profit Margin % | `(estimatedProfit / totalRevenue) * 100` |
| Cancellation Rate % | `(cancelledCount / totalOrders) * 100` |
| Avg Order Value | `totalRevenue / totalPaidOrders` |
| Wastage Rate % | `(totalWastage / totalProcessed) * 100` |
| Yield % | `(totalUsable / totalInput) * 100` |
| Supplier Wastage % | `(supplierWastage / supplierInput) * 100` |
| Operating Expense Ratio % | `(totalOutflow / totalInflow) * 100` |
| Net Cash Position | `totalInflow - totalOutflow` |
| Anomaly Z-Score | `(value - mean) / stddev` |
| Risk Score | `min(100, high*20 + med*10 + low*5)` |
| Regression Slope | `(n*ΣXY - ΣX*ΣY) / (n*ΣX² - (ΣX)²)` |
| Regression Intercept | `(ΣY - slope*ΣX) / n` |
| Revenue Trend % | `(slope / avgRevenue) * 100` |
| Days Until Empty | `FLOOR(currentStock / avgDailyUsage)` |
| Avg Daily Usage | `totalQuantityUsed / periodDays` |
| Next Week Estimate | `SUM(projected revenue for 7 days)` |
| Next Month Estimate | `nextWeekEstimate * (30 / 7)` |
| Health Score Penalties | see Section 1 table above |
| Prior Period Delta % | `((current - prior) / prior) * 100` |
