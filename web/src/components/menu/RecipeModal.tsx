'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select, Input } from '@/components/ui/Input';
import { useRecipesForMenuItem, useUpsertRecipeBulk } from '@/hooks/useRecipes';
import { useInventoryItems } from '@/hooks/useInventory';
import type { MenuItem, InventoryItem } from '@/lib/types';

interface IngredientLine {
  inventoryItemId: string;
  quantityRequiredPerUnit: string;
}

interface Props {
  restaurantId: string;
  menuItem: MenuItem;
  open: boolean;
  onClose: () => void;
}

export function RecipeModal({ restaurantId, menuItem, open, onClose }: Props) {
  const { data: existingRecipes = [], isLoading } = useRecipesForMenuItem(restaurantId, menuItem.id);
  const { data: inventoryItems = [] } = useInventoryItems(restaurantId);
  const upsertBulk = useUpsertRecipeBulk(restaurantId);

  const [lines, setLines] = useState<IngredientLine[]>([{ inventoryItemId: '', quantityRequiredPerUnit: '' }]);

  useEffect(() => {
    if (!open) return;
    if (existingRecipes.length > 0) {
      setLines(
        existingRecipes.map((r) => ({
          inventoryItemId: r.inventoryItemId,
          quantityRequiredPerUnit: parseFloat(r.quantityRequiredPerUnit).toString(),
        })),
      );
    } else {
      setLines([{ inventoryItemId: '', quantityRequiredPerUnit: '' }]);
    }
  }, [existingRecipes, open]);

  const addLine = () => setLines((p) => [...p, { inventoryItemId: '', quantityRequiredPerUnit: '' }]);
  const removeLine = (i: number) => setLines((p) => p.filter((_, idx) => idx !== i));
  const updateLine = (i: number, field: keyof IngredientLine, val: string) =>
    setLines((p) => p.map((l, idx) => idx === i ? { ...l, [field]: val } : l));

  const getItem = (id: string): InventoryItem | undefined => inventoryItems.find((i) => i.id === id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.inventoryItemId && l.quantityRequiredPerUnit);
    if (validLines.length === 0) { toast.error('Add at least one ingredient'); return; }

    const ids = validLines.map((l) => l.inventoryItemId);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length > 0) { toast.error('Duplicate ingredients — combine them'); return; }

    const ingredients = validLines.map((l) => ({
      inventoryItemId: l.inventoryItemId,
      quantityRequiredPerUnit: parseFloat(l.quantityRequiredPerUnit),
    }));

    if (ingredients.some((i) => isNaN(i.quantityRequiredPerUnit) || i.quantityRequiredPerUnit <= 0)) {
      toast.error('All quantities must be positive numbers');
      return;
    }

    try {
      await upsertBulk.mutateAsync({ menuItemId: menuItem.id, ingredients });
      toast.success(`Recipe saved for ${menuItem.name}`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save recipe');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Recipe: ${menuItem.name}`} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-gray-500">
          Define which inventory ingredients are consumed when one unit of this menu item is ordered.
          These quantities are automatically deducted from net stock when an order is confirmed.
        </p>

        {isLoading ? (
          <p className="text-sm text-gray-400 text-center py-4">Loading existing recipe…</p>
        ) : (
          <>
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 text-xs font-semibold uppercase tracking-wide text-gray-400 px-1">
                <span className="col-span-7">Ingredient</span>
                <span className="col-span-4">Qty per unit</span>
                <span className="col-span-1" />
              </div>
              {lines.map((line, idx) => {
                const item = getItem(line.inventoryItemId);
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <Select
                      value={line.inventoryItemId}
                      onChange={(e) => updateLine(idx, 'inventoryItemId', e.target.value)}
                      className="col-span-7"
                    >
                      <option value="">Select ingredient…</option>
                      {inventoryItems.map((i) => (
                        <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                      ))}
                    </Select>
                    <div className="col-span-4 flex items-center gap-1">
                      <Input
                        type="number"
                        min="0.0001"
                        step="0.0001"
                        placeholder="0.0000"
                        value={line.quantityRequiredPerUnit}
                        onChange={(e) => updateLine(idx, 'quantityRequiredPerUnit', e.target.value)}
                      />
                      {item && <span className="text-xs text-gray-400 whitespace-nowrap">{item.unit}</span>}
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="col-span-1 text-gray-300 hover:text-red-500 text-lg leading-none"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <Button type="button" variant="ghost" size="sm" onClick={addLine}>
              + Add Ingredient
            </Button>
          </>
        )}

        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={upsertBulk.isPending}>Save Recipe</Button>
        </div>
      </form>
    </Modal>
  );
}
