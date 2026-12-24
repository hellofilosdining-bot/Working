import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CartItem } from './types';

// ── Keys ──────────────────────────────────────────────────────────────────────

const KEYS = {
  activeRestaurant: 'ros:active_restaurant',
  cart:             (tableNum: string) => `ros:cart:${tableNum}`,
  activeTable:      'ros:active_table',
  pendingIdemKey:   'ros:pending_idem_key',
} as const;

// ── Restaurant persistence ────────────────────────────────────────────────────

export interface PersistedRestaurant {
  id: string;
  role: string;
}

export async function saveActiveRestaurant(data: PersistedRestaurant) {
  await AsyncStorage.setItem(KEYS.activeRestaurant, JSON.stringify(data));
}

export async function loadActiveRestaurant(): Promise<PersistedRestaurant | null> {
  const raw = await AsyncStorage.getItem(KEYS.activeRestaurant);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// ── Cart persistence — crash recovery for in-flight orders ───────────────────

export interface PersistedCart {
  tableNumber: string;
  items: CartItem[];
  idemKey: string;
  savedAt: number;
}

const CART_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export async function saveCart(data: PersistedCart) {
  await AsyncStorage.setItem(KEYS.cart(data.tableNumber), JSON.stringify(data));
}

export async function loadCart(tableNumber: string): Promise<PersistedCart | null> {
  const raw = await AsyncStorage.getItem(KEYS.cart(tableNumber));
  if (!raw) return null;
  try {
    const data: PersistedCart = JSON.parse(raw);
    if (Date.now() - data.savedAt > CART_TTL_MS) {
      await clearCart(tableNumber);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export async function clearCart(tableNumber: string) {
  await AsyncStorage.removeItem(KEYS.cart(tableNumber));
}

// ── Active table ──────────────────────────────────────────────────────────────

export async function saveActiveTable(tableNum: string) {
  await AsyncStorage.setItem(KEYS.activeTable, tableNum);
}

export async function loadActiveTable(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.activeTable);
}

export async function clearActiveTable() {
  await AsyncStorage.removeItem(KEYS.activeTable);
}
