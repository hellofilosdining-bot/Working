// ── Enums (mirror backend Prisma enums) ─────────────────────────────────────

export type OrderType = 'DINE_IN' | 'TAKEAWAY';

export type UserRole = 'owner' | 'manager' | 'waiter' | 'kitchen';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export type BatchStatus = 'placed' | 'confirmed' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export const BATCH_TRANSITIONS: Record<BatchStatus, BatchStatus[]> = {
  placed:    ['preparing'],
  confirmed: ['preparing'],
  preparing: ['ready'],
  ready:     [],
  delivered: [],
  cancelled: [],
};

export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type InventoryUnit = 'kg' | 'gm' | 'litre' | 'ml' | 'pcs' | 'can' | 'pkt';

export type FoodTag = 'veg' | 'nonveg' | 'vegan';

export type AdjustmentReason = 'manual_correction' | 'spoilage' | 'stock_check';

export type AuditActionType =
  // Legacy / inventory-internal
  | 'PURCHASE'
  | 'PROCESS'
  | 'ADJUSTMENT'
  | 'NET_DEDUCTION'
  | 'ORDER_DEDUCTION'
  | 'ORDER_RESTORE'
  | 'CLOSING'
  | 'CLOSING_ADJUSTMENT'
  // Order events
  | 'ORDER_CREATED'
  | 'ORDER_UPDATED'
  | 'ORDER_STATUS_CHANGED'
  | 'PAYMENT_STATUS_CHANGED'
  | 'ORDER_CANCELLED'
  // Inventory events
  | 'RAW_INVENTORY_ADDED'
  | 'INVENTORY_PROCESSING'
  | 'INVENTORY_SPOILAGE'
  // Closing events
  | 'INVENTORY_RECONCILIATION'
  | 'CASH_RECONCILIATION'
  | 'REPORT_GENERATED';

export type LedgerDirection = 'IN' | 'OUT' | 'NEUTRAL';

export type LedgerType =
  | 'ORDER_REVENUE'
  | 'INVENTORY_PURCHASE'
  | 'SALARY_PAYMENT'
  | 'REFUND'
  | 'POSITIVE_CLOSING_ADJUSTMENT'
  | 'NEGATIVE_CLOSING_ADJUSTMENT'
  | 'MANUAL_EXPENSE'
  | 'BONUS_PAYMENT'
  | 'PENALTY_DEDUCTION';

export interface FinancialLedgerEntry {
  id:            string;
  restaurantId:  string;
  type:          LedgerType;
  direction:     LedgerDirection;
  amount:        string;
  description:   string;
  referenceId:   string;
  referenceType: string;
  performedBy:   string;
  metadata:      Record<string, unknown>;
  createdAt:     string;
}

// ── State machine tables (frontend validation mirrors backend) ───────────────

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending:   ['preparing', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready:     [],
  delivered: [],
  cancelled: [],
};

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  unpaid:   ['paid'],
  paid:     ['refunded'],
  refunded: [],
};

// ── Domain models ────────────────────────────────────────────────────────────

export interface Restaurant {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  gstNumber?: string | null;
  email?: string;
  currency: string;
  taxRate: string;
  taxInclusive: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// Returned by GET /restaurants — flat merge of restaurant + role
export interface RestaurantWithRole extends Restaurant {
  role: UserRole;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description?: string;
  price: string;
  category?: string;
  tag: FoodTag;
  isAvailable: boolean;
  sortOrder: number;
  availableServings?: number | null;
  stockLimitingIngredient?: {
    inventoryItemId: string;
    name: string;
    unit: string;
    quantityAvailable: number | null;
    requiredPerServing: number;
    reason: 'insufficient_stock' | 'missing_net_inventory' | 'inactive_ingredient';
  } | null;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  orderBatchId?: string;
  menuItemId: string;
  name: string;
  unitPrice: string;
  quantity: number;
  subtotal: string;
  notes?: string;
}

export interface OrderBatch {
  id: string;
  orderId: string;
  sequence: number;
  status: BatchStatus;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface Order {
  id: string;
  restaurantId: string;
  tableNumber?: string;
  orderType: OrderType;
  customerName?: string | null;
  customerPhone?: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  isOwnerTable: boolean;
  subtotal: string;
  tax: string;
  total: string;
  discountPercent: string;
  discountAmount: string;
  billGeneratedAt?: string | null;
  notes?: string;
  createdBy: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  batches: OrderBatch[];
}

export interface OrdersListResponse {
  orders: Order[];
  total: number;
  limit: number;
  offset: number;
}

export interface InventoryItem {
  id: string;
  restaurantId: string;
  name: string;
  unit: InventoryUnit;
  requiresProcessing: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NetInventoryRow {
  id: string;
  restaurantId: string;
  itemId: string;
  quantityAvailable: string;
  updatedAt: string;
  item: {
    name: string;
    unit: InventoryUnit;
    isActive: boolean;
  };
}

export interface RawBatch {
  id: string;
  restaurantId: string;
  itemId: string;
  quantityPurchased: string;
  quantityRemaining: string;
  purchasePricePerUnit: string | null;
  totalCost: string;
  supplierName?: string;
  purchaseDate: string;
  createdAt: string;
  item: { name: string; unit: InventoryUnit };
}

export interface ProcessingLog {
  id: string;
  restaurantId: string;
  inputItemId: string;
  rawBatchId?: string;
  supplierName?: string;
  inputQuantity: string;
  outputQuantity: string;
  wastageQuantity: string;
  yieldPercentage: string;
  processedBy: string;
  createdAt: string;
  inputItem: { name: string; unit: InventoryUnit };
  rawBatch?: { supplierName?: string; purchaseDate: string } | null;
}

export interface WastageByStaff {
  processedBy: string;
  totalWastage: number;
  totalInput: number;
  totalUsable: number;
  avgYield: number;
  runCount: number;
}

export interface WastageBySupplier {
  supplierName: string;
  totalWastage: number;
  totalInput: number;
  totalUsable: number;
  avgYield: number;
  runCount: number;
}

export interface WastageByTime {
  date: string;
  totalWastage: number;
  totalInput: number;
  runCount: number;
}

export type WastageAnalyticsResponse =
  | { groupBy: 'staff';    data: WastageByStaff[] }
  | { groupBy: 'supplier'; data: WastageBySupplier[] }
  | { groupBy: 'time';     data: WastageByTime[] };

export interface InventoryAdjustment {
  id: string;
  restaurantId: string;
  itemId: string;
  adjustmentQuantity: string;
  reason: AdjustmentReason;
  performedBy: string;
  createdAt: string;
  item: { name: string; unit: InventoryUnit };
}

export interface InventoryLogsResponse {
  processingLogs: ProcessingLog[];
  adjustments: InventoryAdjustment[];
}

export interface DailyClosingRecord {
  id: string;
  restaurantId: string;
  itemId: string;
  closingSessionId: string | null;
  closingDate: string;
  expectedQuantity: string;
  actualQuantity: string;
  varianceQuantity: string;
  variancePercent: string;
  varianceNote: string | null;
  recordedBy: string;
  adjustmentApplied: boolean;
  createdAt: string;
  item: { name: string; unit: InventoryUnit };
}

export interface VarianceResponse {
  records: DailyClosingRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ClosingSessionRecord {
  id: string;
  restaurantId: string;
  closingDate: string;
  performedBy: string;
  expectedRevenue: string;
  actualCash: string;
  actualOnlinePayments: string;
  cashVariance: string;
  cashVariancePercent: string;
  cashVarianceNote: string | null;
  createdAt: string;
  dailyClosings: {
    varianceQuantity: string;
    variancePercent: string;
    item: { name: string; unit: InventoryUnit };
  }[];
}

export interface ClosingSessionsResponse {
  sessions: ClosingSessionRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ExpectedRevenueResponse {
  expectedRevenue: number;
  orderCount: number;
  date: string;
}

export interface AuditLog {
  id: string;
  restaurantId: string;
  actionType: AuditActionType;
  entityType: string;
  entityId: string;
  performedBy: string;
  performedByEmail: string | null;
  operationId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

// ── User / membership types ──────────────────────────────────────────────────

export interface RestaurantMember {
  id: string;            // RestaurantUser.id
  restaurantId: string;
  userId: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email: string;
    name: string;
  };
}

// ── Recipe types ─────────────────────────────────────────────────────────────

export interface RecipeLine {
  id: string;
  restaurantId: string;
  menuItemId: string;
  inventoryItemId: string;
  quantityRequiredPerUnit: string;
  createdAt: string;
  updatedAt: string;
  inventoryItem: {
    id: string;
    name: string;
    unit: InventoryUnit;
  };
}

export interface RecipesByMenuItem {
  menuItemId: string;
  menuItem: Pick<MenuItem, 'id' | 'name' | 'category'>;
  ingredients: RecipeLine[];
}

// ── API error shape ──────────────────────────────────────────────────────────

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface Table {
  id: string;
  restaurantId: string;
  name: string;
  capacity: number;
  isOwnerTable: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// ── Staff & Salary types ──────────────────────────────────────────────────────

export type StaffRole =
  | 'kitchen_staff'
  | 'management_staff'
  | 'customer_service_staff'
  | 'security_personnel'
  | 'cleaning_staff';

export type SalaryStatus = 'pending' | 'paid';

export interface Staff {
  id: string;
  restaurantId: string;
  name: string;
  email: string;
  role: StaffRole;
  joiningDate: string;
  baseSalary: string;
  salaryDueDay: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryAdjustment {
  type: 'bonus' | 'deduction';
  amount: number;
  reason: string;
}

export interface SalaryRecord {
  id: string;
  restaurantId: string;
  staffId: string;
  salaryMonth: string;
  baseAmount: string;
  adjustments: SalaryAdjustment[];
  finalAmount: string;
  dueDate: string;
  status: SalaryStatus;
  isOverdue: boolean;
  paidAt?: string;
  paidBy?: string;
  feedback?: string;
  createdAt: string;
  updatedAt: string;
  staff: Pick<Staff, 'id' | 'name' | 'email' | 'role'>;
}

export interface SalaryListResponse {
  records: SalaryRecord[];
  total: number;
  limit: number;
  offset: number;
}

// ── Notification types ────────────────────────────────────────────────────────

export type NotificationType =
  | 'salary_due'
  | 'salary_overdue'
  | 'salary_paid'
  | 'new_order'
  | 'order_confirmed'
  | 'dish_ready';

export interface Notification {
  id:           string;
  userId:       string;
  restaurantId: string;
  title:        string;
  message:      string;
  type:         NotificationType;
  isRead:       boolean;
  createdAt:    string;
}

export interface NotificationListResponse {
  notifications: Notification[];
  total:         number;
  limit:         number;
  offset:        number;
}
