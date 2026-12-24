// Mirror of backend Prisma enums — keep in sync with web/src/lib/types.ts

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

export type FoodTag = 'veg' | 'nonveg' | 'vegan';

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
  isDeleted?: boolean;
  availableServings?: number | null;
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
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: string;
  tax: string;
  total: string;
  createdBy: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  items: OrderItem[];
  batches: OrderBatch[];
}

export interface OrdersListResponse {
  orders: Order[];
  total: number;
  limit: number;
  offset: number;
}

export interface Table {
  id: string;
  restaurantId: string;
  name: string;
  capacity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Restaurant {
  id: string;
  name: string;
  address?: string;
  currency: string;
  taxRate: string;
  taxInclusive: boolean;
  isActive: boolean;
  role: UserRole;
}

export interface NetInventoryRow {
  id: string;
  restaurantId: string;
  itemId: string;
  quantityAvailable: string;
  updatedAt: string;
  item: { name: string; unit: string; isActive: boolean };
}

export interface CartItem {
  menuItemId: string;
  name: string;
  price: string;
  tag: FoodTag;
  quantity: number;
}
