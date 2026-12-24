'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { usePurchaseInventory } from '@/hooks/useInventory';
import type { InventoryItem } from '@/lib/types';
import { generateUUID } from '@/lib/uuid';

interface Props {
  restaurantId: string;
  items: InventoryItem[];
  open: boolean;
  onClose: () => void;
}

export function PurchaseModal({ restaurantId, items, open, onClose }: Props) {
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [supplier, setSupplier] = useState('');
  const purchase = usePurchaseInventory(restaurantId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = parseFloat(qty);
    const purchasePricePerUnit = price ? parseFloat(price) : undefined;

    if (!itemId) { toast.error('Select an item'); return; }
    if (isNaN(quantity) || quantity <= 0) { toast.error('Invalid quantity'); return; }
    if (purchasePricePerUnit !== undefined && (isNaN(purchasePricePerUnit) || purchasePricePerUnit <= 0)) {
      toast.error('Invalid price');
      return;
    }

    try {
      await purchase.mutateAsync({
        itemId,
        quantity,
        ...(purchasePricePerUnit !== undefined ? { purchasePricePerUnit } : {}),
        supplierName: supplier || undefined,
        idempotencyKey: generateUUID(),
      });
      toast.success('Purchase recorded');
      setItemId(''); setQty(''); setPrice(''); setSupplier('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Purchase failed');
    }
  };

  const selectedItem = items.find((i) => i.id === itemId);

  return (
    <Modal open={open} onClose={onClose} title="Record Purchase (Gross Stock)">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select label="Inventory Item" value={itemId} onChange={(e) => setItemId(e.target.value)} required>
          <option value="">Select item…</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} ({i.unit}) · {i.requiresProcessing ? 'Needs processing' : 'Directly usable'}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={`Quantity${selectedItem ? ` (${selectedItem.unit})` : ''}`}
            type="number"
            min="0.0001"
            step="0.0001"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
            placeholder="0.0000"
          />
          <Input
            label="Price per Unit (optional)"
            type="number"
            min="0.01"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0.00"
          />
        </div>
        <Input
          label="Supplier (optional)"
          value={supplier}
          onChange={(e) => setSupplier(e.target.value)}
          placeholder="Supplier name"
          maxLength={100}
        />
        {qty && price && (
          <div className="rounded-lg bg-gray-50 px-4 py-2 text-sm text-right">
            Total cost: <span className="font-bold">₹{(parseFloat(qty) * parseFloat(price) || 0).toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={purchase.isPending}>Record Purchase</Button>
        </div>
      </form>
    </Modal>
  );
}
