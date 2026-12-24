import AsyncStorage from '@react-native-async-storage/async-storage';

export interface PersistedRestaurant { id: string; role: string }

export async function saveActiveRestaurant(data: PersistedRestaurant) {
  await AsyncStorage.setItem('tab:active_restaurant', JSON.stringify(data));
}

export async function loadActiveRestaurant(): Promise<PersistedRestaurant | null> {
  const raw = await AsyncStorage.getItem('tab:active_restaurant');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
