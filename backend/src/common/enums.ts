/**
 * Local enum definitions — replaces Prisma-generated enums for SQLite
 * (SQLite doesn't support Prisma enum or Json types).
 * Values are plain strings stored in the database.
 */

export const UserRole = {
  owner:   'owner',
  manager: 'manager',
  waiter:  'waiter',
  kitchen: 'kitchen',
} as const;
export type UserRole = typeof UserRole[keyof typeof UserRole];

export const OrderStatus = {
  pending:   'pending',
  confirmed: 'confirmed',
  preparing: 'preparing',
  ready:     'ready',
  delivered: 'delivered',
  cancelled: 'cancelled',
} as const;
export type OrderStatus = typeof OrderStatus[keyof typeof OrderStatus];

export const PaymentStatus = {
  unpaid:   'unpaid',
  paid:     'paid',
  refunded: 'refunded',
} as const;
export type PaymentStatus = typeof PaymentStatus[keyof typeof PaymentStatus];

export const OrderBatchStatus = {
  placed:    'placed',
  confirmed: 'confirmed',
  preparing: 'preparing',
  ready:     'ready',
  delivered: 'delivered',
} as const;
export type OrderBatchStatus = typeof OrderBatchStatus[keyof typeof OrderBatchStatus];

export const FoodTag = {
  veg:    'veg',
  nonveg: 'nonveg',
  vegan:  'vegan',
} as const;
export type FoodTag = typeof FoodTag[keyof typeof FoodTag];

export const InventoryUnit = {
  kg:    'kg',
  gm:    'gm',
  litre: 'litre',
  ml:    'ml',
  pcs:   'pcs',
} as const;
export type InventoryUnit = typeof InventoryUnit[keyof typeof InventoryUnit];

export const WastageReason = {
  processing_loss: 'processing_loss',
  spoilage:       'spoilage',
  manual:         'manual',
} as const;
export type WastageReason = typeof WastageReason[keyof typeof WastageReason];

export const AdjustmentReason = {
  manual_correction: 'manual_correction',
  spoilage:          'spoilage',
  stock_check:        'stock_check',
} as const;
export type AdjustmentReason = typeof AdjustmentReason[keyof typeof AdjustmentReason];

export const AuditActionType = {
  PURCHASE:               'PURCHASE',
  PROCESS:                'PROCESS',
  ADJUSTMENT:             'ADJUSTMENT',
  NET_DEDUCTION:          'NET_DEDUCTION',
  ORDER_DEDUCTION:        'ORDER_DEDUCTION',
  ORDER_RESTORE:          'ORDER_RESTORE',
  CLOSING:                'CLOSING',
  CLOSING_ADJUSTMENT:     'CLOSING_ADJUSTMENT',
  ORDER_CREATED:          'ORDER_CREATED',
  ORDER_UPDATED:          'ORDER_UPDATED',
  ORDER_STATUS_CHANGED:   'ORDER_STATUS_CHANGED',
  PAYMENT_STATUS_CHANGED: 'PAYMENT_STATUS_CHANGED',
  ORDER_CANCELLED:        'ORDER_CANCELLED',
  RAW_INVENTORY_ADDED:    'RAW_INVENTORY_ADDED',
  INVENTORY_PROCESSING:   'INVENTORY_PROCESSING',
  INVENTORY_SPOILAGE:     'INVENTORY_SPOILAGE',
  INVENTORY_RECONCILIATION: 'INVENTORY_RECONCILIATION',
  CASH_RECONCILIATION:    'CASH_RECONCILIATION',
  REPORT_GENERATED:       'REPORT_GENERATED',
} as const;
export type AuditActionType = typeof AuditActionType[keyof typeof AuditActionType];

export const LedgerDirection = {
  IN:      'IN',
  OUT:     'OUT',
  NEUTRAL: 'NEUTRAL',
} as const;
export type LedgerDirection = typeof LedgerDirection[keyof typeof LedgerDirection];

export const LedgerType = {
  ORDER_REVENUE:               'ORDER_REVENUE',
  INVENTORY_PURCHASE:          'INVENTORY_PURCHASE',
  SALARY_PAYMENT:              'SALARY_PAYMENT',
  REFUND:                      'REFUND',
  POSITIVE_CLOSING_ADJUSTMENT: 'POSITIVE_CLOSING_ADJUSTMENT',
  NEGATIVE_CLOSING_ADJUSTMENT: 'NEGATIVE_CLOSING_ADJUSTMENT',
  MANUAL_EXPENSE:              'MANUAL_EXPENSE',
  BONUS_PAYMENT:               'BONUS_PAYMENT',
  PENALTY_DEDUCTION:           'PENALTY_DEDUCTION',
} as const;
export type LedgerType = typeof LedgerType[keyof typeof LedgerType];

export const StaffRole = {
  kitchen_staff:           'kitchen_staff',
  management_staff:        'management_staff',
  customer_service_staff:  'customer_service_staff',
  security_personnel:      'security_personnel',
  cleaning_staff:          'cleaning_staff',
} as const;
export type StaffRole = typeof StaffRole[keyof typeof StaffRole];

export const SalaryStatus = {
  pending: 'pending',
  paid:    'paid',
} as const;
export type SalaryStatus = typeof SalaryStatus[keyof typeof SalaryStatus];

export const NotificationType = {
  salary_due:     'salary_due',
  salary_overdue: 'salary_overdue',
  salary_paid:    'salary_paid',
  new_order:      'new_order',
  order_confirmed: 'order_confirmed',
  dish_ready:      'dish_ready',
} as const;
export type NotificationType = typeof NotificationType[keyof typeof NotificationType];
