'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useAdjustInventory } from '@/hooks/useInventory';
import type { AdjustmentReason, InventoryItem } from '@/lib/types';
import { generateUUID } from '@/lib/uuid';

interface Props {
  restaurantId: string;
  items: InventoryItem[];
  open: boolean;
  onClose: () => void;
}

const REASONS: { value: AdjustmentReason; label: string }[] = [
  { value: 'manual_correction', label: 'Manual Correction' },
  { value: 'spoilage', label: 'Spoilage' },
  { value: 'stock_check', label: 'Stock Check' },
];

export function AdjustModal({ restaurantId, items, open, onClose }: Props) {
  const [itemId, setItemId] = useState('');
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState<AdjustmentReason>('manual_correction');
  const adjust = useAdjustInventory(restaurantId);

  const deltaNum = parseFloat(delta);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId) { toast.error('Select an item'); return; }
    if (isNaN(deltaNum) || deltaNum === 0) { toast.error('Enter a non-zero adjustment'); return; }

    try {
      await adjust.mutateAsync({ itemId, adjustmentQuantity: deltaNum, reason, idempotencyKey: generateUUID() });
      toast.success('Adjustment recorded');
      setItemId(''); setDelta(''); setReason('manual_correction');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Adjustment failed');
    }
  };

  const selectedItem = items.find((i) => i.id === itemId);
  const isNegative = !isNaN(deltaNum) && deltaNum < 0;

  return (
    <Modal open={open} onClose={onClose} title="Adjust Net Inventory">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select label="Inventory Item" value={itemId} onChange={(e) => setItemId(e.target.value)} required>
          <option value="">Select item…</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
        </Select>
        <Input
          label={`Adjustment Quantity${selectedItem ? ` (${selectedItem.unit})` : ''} — negative to decrease`}
          type="number"
          step="0.0001"
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
          required
          placeholder="-1.5000 or +2.0000"
        />
        {!isNaN(deltaNum) && deltaNum !== 0 && (
          <div className={`rounded-lg px-4 py-2 text-sm ${isNegative ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
            {isNegative ? '▼ Decreasing' : '▲ Increasing'} stock by {Math.abs(deltaNum).toFixed(4)} {selectedItem?.unit ?? ''}
          </div>
        )}
        <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value as AdjustmentReason)}>
          {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={adjust.isPending} variant={isNegative ? 'danger' : 'primary'}>
            Apply Adjustment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
