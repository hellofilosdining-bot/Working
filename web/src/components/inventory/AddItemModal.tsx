'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useCreateInventoryItem, useUpdateInventoryItem } from '@/hooks/useInventory';
import type { InventoryItem, InventoryUnit } from '@/lib/types';

const UNITS: InventoryUnit[] = ['kg', 'gm', 'litre', 'ml', 'pcs', 'can', 'pkt'];

interface Props {
  restaurantId: string;
  open: boolean;
  onClose: () => void;
  item?: InventoryItem | null;
}

export function AddItemModal({ restaurantId, open, onClose, item = null }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [unit, setUnit] = useState<InventoryUnit>(item?.unit ?? 'kg');
  const [requiresProcessing, setRequiresProcessing] = useState(item?.requiresProcessing ?? true);
  const create = useCreateInventoryItem(restaurantId);
  const update = useUpdateInventoryItem(restaurantId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('Item name required'); return; }
    try {
      if (item) {
        await update.mutateAsync({ itemId: item.id, name: name.trim(), unit, requiresProcessing });
        toast.success(`${name.trim()} updated`);
      } else {
        await create.mutateAsync({ name: name.trim(), unit, requiresProcessing });
        toast.success(`${name.trim()} added`);
      }
      setName('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to ${item ? 'update' : 'add'} item`);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit Inventory Item' : 'Add Inventory Item'} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Item Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          placeholder="e.g. Chicken Breast"
          autoFocus
        />
        <Select label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as InventoryUnit)}>
          {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
        </Select>
        <Select
          label="Stock handling"
          value={requiresProcessing ? 'processing' : 'direct'}
          onChange={(e) => setRequiresProcessing(e.target.value === 'processing')}
        >
          <option value="processing">Needs processing (raw inventory)</option>
          <option value="direct">Directly usable (usable stock)</option>
        </Select>
        <p className="text-xs text-gray-500">
          New purchases follow this setting. Existing stock is not moved when you change it.
        </p>
        {item && (
          <p className="text-xs text-gray-500">
            A unit can only be changed before the item is used in stock, recipes, or records.
          </p>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={create.isPending || update.isPending}>
            {item ? 'Save Changes' : 'Add Item'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
