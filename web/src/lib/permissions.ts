import type { UserRole, OrderStatus } from './types';
import { ORDER_TRANSITIONS } from './types';

export interface Permissions {
  // Orders
  canCreateOrder: boolean;
  canUpdateOrderStatus: boolean;
  canUpdatePayment: boolean;
  canViewOrders: boolean;
  canViewKDS: boolean;
  canCancelOrder: boolean;

  // Menu
  canViewMenu: boolean;
  canManageMenu: boolean;
  canManageMenuCategories: boolean;

  // Inventory
  canViewInventory: boolean;
  canAddInventoryItem: boolean;
  canPurchaseStock: boolean;
  canProcessStock: boolean;
  canAdjustStock: boolean;
  canViewInventoryLogs: boolean;

  // Closing
  canRunClosing: boolean;

  // Users
  canViewUsers: boolean;
  canManageUsers: boolean;

  // Billing
  canGenerateBill: boolean;

  // Restaurant
  canViewAuditLogs: boolean;
  canManageTables: boolean;

  // Staff & Salary
  canViewStaff: boolean;
  canManageStaff: boolean;
}

const ROLE_PERMISSIONS: Record<UserRole, Permissions> = {
  owner: {
    canCreateOrder: true,
    canUpdateOrderStatus: true,
    canUpdatePayment: true,
    canViewOrders: true,
    canViewKDS: true,
    canCancelOrder: true,
    canViewMenu: true,
    canManageMenu: true,
    canManageMenuCategories: true,
    canViewInventory: true,
    canAddInventoryItem: true,
    canPurchaseStock: true,
    canProcessStock: true,
    canAdjustStock: true,
    canViewInventoryLogs: true,
    canRunClosing: true,
    canViewUsers: true,
    canManageUsers: true,
    canGenerateBill: true,
    canViewAuditLogs: true,
    canManageTables: true,
    canViewStaff: true,
    canManageStaff: true,
  },
  manager: {
    canCreateOrder: true,
    canUpdateOrderStatus: true,
    canUpdatePayment: true,
    canViewOrders: true,
    canViewKDS: true,
    canCancelOrder: true,
    canViewMenu: true,
    canManageMenu: true,
    canManageMenuCategories: false,
    canViewInventory: true,
    canAddInventoryItem: true,
    canPurchaseStock: true,
    canProcessStock: true,
    canAdjustStock: true,
    canViewInventoryLogs: true,
    canRunClosing: true,
    canViewUsers: true,
    canManageUsers: false,   // can view team but cannot add/remove members
    canGenerateBill: true,
    canViewAuditLogs: true,
    canManageTables: true,
    canViewStaff: true,
    canManageStaff: false,
  },
  waiter: {
    canCreateOrder: true,
    canUpdateOrderStatus: false,
    canUpdatePayment: false,
    canViewOrders: true,
    canViewKDS: false,
    canCancelOrder: false,
    canViewMenu: true,
    canManageMenu: false,
    canManageMenuCategories: false,
    canViewInventory: false,     // no inventory access
    canAddInventoryItem: false,
    canPurchaseStock: false,
    canProcessStock: false,
    canAdjustStock: false,
    canViewInventoryLogs: false,
    canRunClosing: false,
    canViewUsers: false,
    canManageUsers: false,
    canGenerateBill: false,
    canViewAuditLogs: false,
    canManageTables: false,
    canViewStaff: false,
    canManageStaff: false,
  },
  kitchen: {
    canCreateOrder: false,
    canUpdateOrderStatus: true,
    canUpdatePayment: false,
    canViewOrders: true,
    canViewKDS: true,
    canCancelOrder: true,
    canViewMenu: true,
    canManageMenu: false,
    canManageMenuCategories: false,
    canViewInventory: true,
    canAddInventoryItem: true,
    canPurchaseStock: true,
    canProcessStock: true,
    canAdjustStock: true,        // kitchen can adjust stock
    canViewInventoryLogs: true,
    canRunClosing: true,
    canViewUsers: false,
    canManageUsers: false,
    canGenerateBill: false,
    canViewAuditLogs: false,
    canManageTables: false,
    canViewStaff: false,
    canManageStaff: false,
  },
};

export function getPermissions(role: UserRole | null): Permissions {
  if (!role) return ROLE_PERMISSIONS.kitchen; // most restrictive default
  return ROLE_PERMISSIONS[role];
}

export function isManagerOrAbove(role: UserRole | null): boolean {
  return role === 'owner' || role === 'manager';
}

export function isOwner(role: UserRole | null): boolean {
  return role === 'owner';
}

/**
 * Returns which order statuses this role may transition TO from the current
 * status. Uses the global ORDER_TRANSITIONS as the ceiling — roles only
 * ever get a subset of those valid transitions.
 *
 * waiter  : pending → confirmed only
 * kitchen : confirmed → preparing → ready; cancellation uses a dedicated KDS action
 * manager/owner: all transitions (including cancel where permitted)
 */
export function getAllowedStatusTransitions(
  currentStatus: OrderStatus,
  role: UserRole | null,
): OrderStatus[] {
  if (!role) return [];

  if (role === 'owner' || role === 'manager') {
    return ORDER_TRANSITIONS[currentStatus];
  }

  if (role === 'waiter') {
    return [];
  }

  if (role === 'kitchen') {
    if (currentStatus === 'pending')   return ['preparing'];
    if (currentStatus === 'confirmed') return ['preparing'];
    if (currentStatus === 'preparing') return ['ready'];
    return [];
  }

  return [];
}
