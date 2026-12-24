'use client';

interface CartItem {
  menuItemId: string;
  name: string;
  price: string;
  tag: string;
  quantity: number;
}

interface Props {
  item: CartItem;
  currency: string;
  onIncrement: () => void;
  onDecrement: () => void;
  onRemove: () => void;
  /** When true the item cannot be removed and cannot go below qty 1. */
  isRequired?: boolean;
}

const TAG_DOT: Record<string, string> = {
  veg:    'bg-green-500',
  nonveg: 'bg-red-500',
  vegan:  'bg-yellow-400',
};

export function OrderItemRow({ item, currency, onIncrement, onDecrement, onRemove, isRequired }: Props) {
  const lineTotal   = parseFloat(item.price) * item.quantity;
  const atMinimum   = isRequired && item.quantity <= 1;

  return (
    <div className="flex items-start gap-2 py-2.5 px-3 hover:bg-gray-50 rounded-lg">
      {/* Tag dot */}
      <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${TAG_DOT[item.tag ?? 'veg']}`} />

      {/* Name + price per unit */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-semibold text-gray-900 leading-tight truncate">{item.name}</p>
          {isRequired && (
            <span className="flex-shrink-0 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-600 leading-none">
              required
            </span>
          )}
        </div>
        <p className="text-xs text-gray-400">{currency}{parseFloat(item.price).toFixed(2)} each</p>
      </div>

      {/* Qty controls */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          onClick={onDecrement}
          disabled={atMinimum}
          title={atMinimum ? 'Minimum 1 required for takeaway' : undefined}
          className={`flex h-6 w-6 items-center justify-center rounded-md border text-sm font-bold transition-colors
            ${atMinimum
              ? 'border-gray-100 text-gray-300 cursor-not-allowed'
              : 'border-gray-200 text-gray-500 hover:border-red-300 hover:text-red-500'}`}
        >
          −
        </button>
        <span className="w-5 text-center text-sm font-bold text-gray-900">{item.quantity}</span>
        <button
          type="button"
          onClick={onIncrement}
          className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:border-blue-300 hover:text-blue-600 text-sm font-bold transition-colors"
        >
          +
        </button>
      </div>

      {/* Line total */}
      <p className="w-14 flex-shrink-0 text-right text-sm font-bold text-gray-900">
        {currency}{lineTotal.toFixed(2)}
      </p>

      {/* Remove — hidden for required items */}
      {isRequired ? (
        <span className="flex-shrink-0 w-5" />
      ) : (
        <button
          type="button"
          onClick={onRemove}
          title="Remove"
          className="flex-shrink-0 rounded p-0.5 text-gray-300 hover:text-red-500 transition-colors"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}
