'use client';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { post, rPath } from '@/lib/api';
import type { InventoryItem } from '@/lib/types';
import { generateUUID } from '@/lib/uuid';

interface PurchaseRow {
  _id:                  string;
  itemId:               string;
  quantity:             string;
  purchasePricePerUnit: string;
  supplierName:         string;
  purchaseDate:         string; // YYYY-MM-DD
}

interface Props {
  restaurantId: string;
  items:        InventoryItem[];
  open:         boolean;
  onClose:      () => void;
}

const today = () => new Date().toISOString().split('T')[0];

function blankRow(): PurchaseRow {
  return {
    _id:                  generateUUID(),
    itemId:               '',
    quantity:             '',
    purchasePricePerUnit: '',
    supplierName:         '',
    purchaseDate:         today(),
  };
}

function rowError(r: PurchaseRow, idx: number): string | null {
  if (!r.itemId)                                    return `Row ${idx + 1}: select an item`;
  if (!r.quantity || parseFloat(r.quantity) <= 0)   return `Row ${idx + 1}: enter a valid quantity`;
  if (r.purchasePricePerUnit && parseFloat(r.purchasePricePerUnit) <= 0)
    return `Row ${idx + 1}: enter a valid price`;
  if (!r.purchaseDate)                              return `Row ${idx + 1}: select a purchase date`;
  return null;
}

export function BulkPurchaseModal({ restaurantId, items, open, onClose }: Props) {
  const [rows, setRows]           = useState<PurchaseRow[]>([blankRow()]);
  const [submitting, setSubmitting] = useState(false);
  const qc = useQueryClient();

  const totalCost = rows.reduce((sum, r) => {
    return sum + (parseFloat(r.quantity) || 0) * (parseFloat(r.purchasePricePerUnit) || 0);
  }, 0);

  const update = (id: string, field: keyof PurchaseRow, val: string) =>
    setRows((prev) => prev.map((r) => r._id === id ? { ...r, [field]: val } : r));

  const addRow    = () => setRows((prev) => [...prev, blankRow()]);
  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r._id !== id));

  const handleClose = () => { setRows([blankRow()]); onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    for (let i = 0; i < rows.length; i++) {
      const err = rowError(rows[i], i);
      if (err) { toast.error(err); return; }
    }

    setSubmitting(true);
    let successes = 0;
    const failures: string[] = [];

    for (const r of rows) {
      const itemName = items.find((i) => i.id === r.itemId)?.name ?? 'Item';
      try {
        await post(rPath(restaurantId, '/inventory/purchase'), {
          itemId:               r.itemId,
          quantity:             parseFloat(r.quantity),
          ...(r.purchasePricePerUnit
            ? { purchasePricePerUnit: parseFloat(r.purchasePricePerUnit) }
            : {}),
          supplierName:         r.supplierName || undefined,
          purchaseDate:         new Date(`${r.purchaseDate}T00:00:00.000Z`).toISOString(),
          idempotencyKey:       generateUUID(),
        });
        successes++;
      } catch (err) {
        failures.push(`${itemName}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }

    await Promise.all([
      qc.invalidateQueries({ queryKey: ['raw-batches',    restaurantId] }),
      qc.invalidateQueries({ queryKey: ['inventory-logs', restaurantId] }),
    ]);
    setSubmitting(false);

    if (failures.length === 0) {
      toast.success(`${successes} batch${successes !== 1 ? 'es' : ''} purchased`);
      handleClose();
    } else {
      if (successes > 0) toast.success(`${successes} purchased`);
      failures.forEach((f) => toast.error(f, { duration: 6_000 }));
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Purchase Inventory" size="xl">
      <form onSubmit={handleSubmit} className="space-y-3">
        {rows.map((row, idx) => {
          const selectedItem = items.find((i) => i.id === row.itemId);
          const rowCost = (parseFloat(row.quantity) || 0) * (parseFloat(row.purchasePricePerUnit) || 0);

          return (
            <div key={row._id} className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
              {/* Row header */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Batch {idx + 1}
                </span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(row._id)}
                    className="text-xs text-red-500 hover:text-red-700 transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>

              {/* Item + unit */}
              <Select
                label="Inventory Item"
                value={row.itemId}
                onChange={(e) => update(row._id, 'itemId', e.target.value)}
                required
              >
                <option value="">Select item…</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.unit}) · {i.requiresProcessing ? 'Needs processing' : 'Directly usable'}
                  </option>
                ))}
              </Select>

              {/* Qty + Price */}
              <div className="grid grid-cols-2 gap-2">
                <Input
                  label={`Quantity${selectedItem ? ` (${selectedItem.unit})` : ''}`}
                  type="number" min="0.0001" step="0.0001"
                  value={row.quantity}
                  onChange={(e) => update(row._id, 'quantity', e.target.value)}
                  placeholder="0.0000" required
                />
                <Input
                  label="Cost / Unit (optional)"
                  type="number" min="0.01" step="0.01"
                  value={row.purchasePricePerUnit}
                  onChange={(e) => update(row._id, 'purchasePricePerUnit', e.target.value)}
                  placeholder="0.00"
                />
              </div>

              {/* Supplier + Date */}
              <div className="grid grid-cols-2 gap-2">
                <Input
                  label="Supplier (optional)"
                  value={row.supplierName}
                  onChange={(e) => update(row._id, 'supplierName', e.target.value)}
                  placeholder="Supplier name"
                  maxLength={100}
                />
                <Input
                  label="Purchase Date"
                  type="date"
                  value={row.purchaseDate}
                  onChange={(e) => update(row._id, 'purchaseDate', e.target.value)}
                  max={today()}
                  required
                />
              </div>

              {/* Row subtotal */}
              {rowCost > 0 && (
                <p className="text-xs text-right text-gray-500">
                  Row total: <span className="font-semibold text-gray-800">₹{rowCost.toFixed(2)}</span>
                </p>
              )}
            </div>
          );
        })}

        {/* Add row */}
        <button
          type="button"
          onClick={addRow}
          className="w-full rounded-lg border-2 border-dashed border-gray-300 py-2.5 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600 transition-colors"
        >
          + Add Another Item
        </button>

        {/* Invoice total */}
        {totalCost > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-blue-50 border border-blue-100 px-4 py-2.5">
            <span className="text-sm font-medium text-blue-700">Total Invoice Cost</span>
            <span className="text-base font-bold text-blue-900">₹{totalCost.toFixed(2)}</span>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <Button type="button" variant="secondary" onClick={handleClose}>Cancel</Button>
          <Button type="submit" loading={submitting}>
            Purchase {rows.length} Batch{rows.length !== 1 ? 'es' : ''}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
