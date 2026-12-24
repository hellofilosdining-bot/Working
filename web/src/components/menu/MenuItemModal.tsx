'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { useCreateMenuItem, useUpdateMenuItem } from '@/hooks/useMenu';
import type { MenuItem } from '@/lib/types';

interface Props {
  restaurantId: string;
  item?: MenuItem | null;  // null = create mode, defined = edit mode
  open: boolean;
  onClose: () => void;
}

export function MenuItemModal({ restaurantId, item, open, onClose }: Props) {
  const [name, setName]               = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice]             = useState('');
  const [category, setCategory]       = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [sortOrder, setSortOrder]     = useState('0');

  const create = useCreateMenuItem(restaurantId);
  const update = useUpdateMenuItem(restaurantId);

  const isEdit = !!item;

  useEffect(() => {
    if (item) {
      setName(item.name);
      setDescription(item.description ?? '');
      setPrice(parseFloat(item.price).toFixed(2));
      setCategory(item.category ?? '');
      setIsAvailable(item.isAvailable);
      setSortOrder(String(item.sortOrder));
    } else {
      setName(''); setDescription(''); setPrice('');
      setCategory(''); setIsAvailable(true); setSortOrder('0');
    }
  }, [item, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(price);
    if (!name.trim()) { toast.error('Name is required'); return; }
    if (isNaN(priceNum) || priceNum <= 0) { toast.error('Valid price required'); return; }

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      price: priceNum,
      category: category.trim() || undefined,
      isAvailable,
      sortOrder: parseInt(sortOrder) || 0,
    };

    try {
      if (isEdit) {
        await update.mutateAsync({ menuItemId: item!.id, ...payload });
        toast.success('Menu item updated');
      } else {
        await create.mutateAsync(payload);
        toast.success(`${name} added to menu`);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save menu item');
    }
  };

  const isPending = create.isPending || update.isPending;

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit Menu Item' : 'Add Menu Item'} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Item Name *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          placeholder="e.g. Grilled Chicken"
          autoFocus
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Price *"
            type="number"
            min="0.01"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
            placeholder="0.00"
          />
          <Input
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={50}
            placeholder="e.g. Mains, Drinks"
          />
        </div>
        <Textarea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Optional description…"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Sort Order"
            type="number"
            min="0"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
          <div className="flex flex-col justify-end">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="rounded border-gray-300 h-4 w-4"
              />
              Available for ordering
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={isPending}>
            {isEdit ? 'Save Changes' : 'Add to Menu'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
