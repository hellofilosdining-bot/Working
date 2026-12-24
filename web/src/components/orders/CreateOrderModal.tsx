'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { useMenuItems } from '@/hooks/useMenu';
import { useCreateOrder } from '@/hooks/useOrders';
import { usePermissions } from '@/hooks/usePermissions';
import { generateUUID } from '@/lib/uuid';
import type { MenuItem } from '@/lib/types';

interface Props {
  restaurantId: string;
  open: boolean;
  onClose: () => void;
}

interface LineItem {
  menuItemId: string;
  quantity: number;
  notes: string;
}

export function CreateOrderModal({ restaurantId, open, onClose }: Props) {
  const { data: menuItems = [] } = useMenuItems(restaurantId, open ? 15_000 : undefined);
  const available = menuItems.filter((m) => m.isAvailable);

  const [tableNumber, setTableNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineItem[]>([{ menuItemId: '', quantity: 1, notes: '' }]);
  const [allowMissing, setAllowMissing] = useState(false);

  const create = useCreateOrder(restaurantId);

  const addLine = () => setLines((prev) => [...prev, { menuItemId: '', quantity: 1, notes: '' }]);

  const removeLine = (idx: number) =>
    setLines((prev) => prev.filter((_, i) => i !== idx));

  const updateLine = (idx: number, field: keyof LineItem, value: string | number) =>
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: value } : l)));

  const getMenuItem = (id: string): MenuItem | undefined =>
    available.find((m) => m.id === id);

  const total = lines.reduce((sum, l) => {
    const item = getMenuItem(l.menuItemId);
    if (!item) return sum;
    return sum + parseFloat(item.price) * l.quantity;
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validLines = lines.filter((l) => l.menuItemId && l.quantity > 0);
    if (validLines.length === 0) {
      toast.error('Add at least one item');
      return;
    }

    const idMap = validLines.map((l) => l.menuItemId);
    const dupes = idMap.filter((id, i) => idMap.indexOf(id) !== i);
    if (dupes.length > 0) {
      toast.error('Duplicate items — combine quantities instead');
      return;
    }
    const overStockLine = validLines.find((line) => {
      const item = getMenuItem(line.menuItemId);
      return item?.availableServings != null && line.quantity > item.availableServings;
    });
    if (overStockLine) {
      const item = getMenuItem(overStockLine.menuItemId)!;
      toast.error(item.availableServings === 0
        ? `${item.name} is out of stock`
        : `Only ${item.availableServings} serving${item.availableServings === 1 ? '' : 's'} of ${item.name} available`);
      return;
    }

    try {
      const result = await create.mutateAsync({
        tableNumber: tableNumber || undefined,
        notes: notes || undefined,
        items: validLines.map((l) => ({
          menuItemId: l.menuItemId,
          quantity: l.quantity,
          notes: l.notes || undefined,
        })),
        allowMissingRecipes: allowMissing,
        idempotencyKey: generateUUID(),
      });
      toast.success(`Order #${result.order.id.slice(0, 8)} created`);
      setLines([{ menuItemId: '', quantity: 1, notes: '' }]);
      setTableNumber('');
      setNotes('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create order');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New Order" size="lg">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Table Number"
            placeholder="e.g. 12"
            value={tableNumber}
            onChange={(e) => setTableNumber(e.target.value)}
            maxLength={20}
          />
          <Textarea
            label="Order Notes"
            placeholder="Allergies, special requests…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={1}
            maxLength={500}
          />
        </div>

        {/* Line items */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700">Items</p>
            <Button type="button" variant="ghost" size="sm" onClick={addLine}>
              + Add Item
            </Button>
          </div>
          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <Select
                  className="flex-1"
                  value={line.menuItemId}
                  onChange={(e) => updateLine(idx, 'menuItemId', e.target.value)}
                >
                  <option value="">Select item…</option>
                  {available.map((m) => (
                    <option key={m.id} value={m.id} disabled={m.availableServings === 0}>
                      {m.name} — {m.category ? `${m.category} · ` : ''}₹{parseFloat(m.price).toFixed(2)}
                      {m.availableServings === 0 ? ' · Out of stock' : ''}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={1}
                  max={Math.min(50, getMenuItem(line.menuItemId)?.availableServings ?? 50)}
                  value={line.quantity}
                  onChange={(e) => updateLine(idx, 'quantity', parseInt(e.target.value) || 1)}
                  className="w-20"
                />
                <Input
                  placeholder="Note…"
                  value={line.notes}
                  onChange={(e) => updateLine(idx, 'notes', e.target.value)}
                  className="flex-1"
                />
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeLine(idx)}
                    className="mt-2 text-gray-300 hover:text-red-500"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Allow missing recipes */}
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={allowMissing}
            onChange={(e) => setAllowMissing(e.target.checked)}
            className="rounded border-gray-300"
          />
          Allow items without recipe (no inventory deduction)
        </label>

        {/* Total */}
        {total > 0 && (
          <div className="rounded-lg bg-gray-50 px-4 py-3 text-right">
            <span className="text-sm text-gray-500">Estimated total: </span>
            <span className="font-bold text-gray-900">₹{total.toFixed(2)}</span>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={create.isPending}>Place Order</Button>
        </div>
      </form>
    </Modal>
  );
}
