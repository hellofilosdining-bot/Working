'use client';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useTables } from '@/hooks/useTables';
import { useOrders } from '@/hooks/useOrders';
import { Spinner } from '@/components/ui/Spinner';
import type { Table } from '@/lib/types';

interface Props {
  confirmedTable: string;
  onSelect: (table: string) => void;
}

export function TableSelector({ confirmedTable, onSelect }: Props) {
  const { restaurantId } = useRestaurantContext();
  const { data: tables = [], isLoading: tablesLoading } = useTables(restaurantId);
  const { data: unpaidData, isLoading: ordersLoading } = useOrders(restaurantId, {
    paymentStatus: 'unpaid',
    limit: 100,
  });

  const activeOrders = (unpaidData?.orders ?? []).filter(o => o.status !== 'cancelled' && o.status !== 'delivered');
  const occupiedTableNumbers = new Set(activeOrders.map(o => o.tableNumber));

  if (tablesLoading || ordersLoading) {
    return (
      <div className="flex h-16 items-center border-b border-gray-200 bg-white px-4 shadow-sm">
        <Spinner className="h-4 w-4 mr-2" />
        <span className="text-sm text-gray-400">Loading tables...</span>
      </div>
    );
  }

  const activeTables = tables.filter((t: Table) => t.isActive);

  return (
    <div className="flex flex-shrink-0 items-center overflow-x-auto border-b border-gray-200 bg-white px-4 py-2.5 shadow-sm scrollbar-hide">
      
      {/* Active table badge */}
      <div className="flex items-center gap-1.5 flex-shrink-0 mr-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">Table</span>
        {confirmedTable ? (
          <span className="rounded-lg bg-blue-600 px-3 py-1 text-sm font-bold text-white">
            {confirmedTable}
          </span>
        ) : (
          <span className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-medium text-gray-400">
            —
          </span>
        )}
      </div>

      <div className="h-5 w-px bg-gray-200 flex-shrink-0 mr-4" />

      {activeTables.length === 0 ? (
        <span className="text-sm text-gray-400">No tables configured by owner.</span>
      ) : (
        <div className="flex gap-2">
          {activeTables.map((t: Table) => {
            const isOccupied = occupiedTableNumbers.has(t.name);
            const isSelected = confirmedTable === t.name;
            
            return (
              <button
                key={t.id}
                onClick={() => onSelect(t.name)}
                className={`flex flex-col items-center justify-center min-w-[4rem] px-3 py-1.5 rounded-lg border text-sm transition-colors ${
                  isSelected
                    ? 'border-blue-600 ring-1 ring-blue-600 bg-blue-50 text-blue-800'
                    : isOccupied
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <span className="font-bold">{t.isOwnerTable ? 'Owner' : t.name}</span>
                <span className="text-[10px] opacity-70 leading-none mt-0.5">
                  {t.isOwnerTable ? 'Free bill' : isOccupied ? 'Occupied' : 'Open'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
