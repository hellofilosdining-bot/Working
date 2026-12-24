'use client';
import type { MenuItem } from '@/lib/types';

const TAG_DOT: Record<string, string> = {
  veg:    'bg-green-500',
  nonveg: 'bg-red-500',
  vegan:  'bg-yellow-400',
};

interface Props {
  item: MenuItem;
  qtyInCart: number;
  qtyStaged: number;
  onAdd: (item: MenuItem) => void;
}

export function MenuItemCard({ item, qtyInCart, qtyStaged, onAdd }: Props) {
  const outOfStock = item.availableServings === 0;
  const limitReached = item.availableServings != null && qtyStaged >= item.availableServings;
  const unavailable = !item.isAvailable || outOfStock || limitReached;

  const lim = item.stockLimitingIngredient;
  const limDetail = lim
    ? `ingredient "${lim.name}" — ${lim.quantityAvailable ?? 0} ${lim.unit} left, ${lim.requiredPerServing} ${lim.unit}/serving`
    : null;
  const stockReasonText =
    outOfStock && lim
      ? lim.reason === 'inactive_ingredient'
        ? `Out of stock: ingredient "${lim.name}" is deactivated`
        : lim.reason === 'missing_net_inventory'
          ? `Out of stock: ingredient "${lim.name}" has no usable stock yet`
          : `Out of stock: ${limDetail}`
      : limitReached && item.availableServings != null && lim
        ? `Only ${item.availableServings} serving${item.availableServings === 1 ? '' : 's'}: ${limDetail}`
        : null;

  return (
    <button
      type="button"
      onClick={() => !unavailable && onAdd(item)}
      disabled={unavailable}
      className={[
        'relative flex flex-col rounded-xl border bg-white p-3 text-left shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-400',
        outOfStock
          ? 'border-red-300 bg-red-50 opacity-80 cursor-not-allowed'
          : unavailable
          ? 'border-gray-100 opacity-50 cursor-not-allowed'
          : 'border-gray-200 hover:border-blue-300 hover:shadow-md active:scale-95 cursor-pointer',
      ].join(' ')}
    >
      {/* Food type dot */}
      <span
        className={`absolute left-3 top-3 h-2.5 w-2.5 rounded-full ${TAG_DOT[item.tag ?? 'veg']}`}
        title={item.tag}
      />

      {/* Quantity badge (cart) */}
      {qtyInCart > 0 && !unavailable && (
        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white leading-none">
          {qtyInCart}
        </span>
      )}

      {/* Unavailable badge */}
      {unavailable && (
        <span
          title={stockReasonText ?? undefined}
          className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-xs font-semibold leading-none ${outOfStock ? 'bg-red-100 text-red-700' : 'bg-gray-200 text-gray-500'}`}
        >
          {outOfStock ? 'Out of stock' : limitReached && item.isAvailable ? 'Limit reached' : 'Off'}
        </span>
      )}

      {/* Name */}
      <p className="mt-3 pr-6 text-sm font-semibold text-gray-900 leading-tight line-clamp-2">
        {item.name}
      </p>

      {/* Out-of-stock reason */}
      {stockReasonText && (
        <p className="mt-1 pr-6 text-xs text-red-600 leading-snug line-clamp-2">
          {stockReasonText}
        </p>
      )}

      {/* Price */}
      <p className={`mt-auto pt-2 text-sm font-bold ${unavailable ? 'text-gray-400' : 'text-blue-700'}`}>
        ₹{parseFloat(item.price).toFixed(2)}
      </p>
    </button>
  );
}
