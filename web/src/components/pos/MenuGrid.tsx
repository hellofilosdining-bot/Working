'use client';
import type { MenuItem } from '@/lib/types';
import { MenuItemCard } from './MenuItemCard';

interface Props {
  items: MenuItem[];
  cartQtyMap: Map<string, number>;
  stagedQtyMap: Map<string, number>;
  onAdd: (item: MenuItem) => void;
}

export function MenuGrid({ items, cartQtyMap, stagedQtyMap, onAdd }: Props) {
  if (items.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-gray-400 text-sm">
        No items in this category
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((item) => (
        <MenuItemCard
          key={item.id}
          item={item}
          qtyInCart={cartQtyMap.get(item.id) ?? 0}
          qtyStaged={stagedQtyMap.get(item.id) ?? 0}
          onAdd={onAdd}
        />
      ))}
    </div>
  );
}
