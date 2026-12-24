'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { useCreateMenuCategory, useDeleteMenuCategory, useMenuCategories } from '@/hooks/useMenu';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

interface Props {
  restaurantId: string;
  open: boolean;
  onClose: () => void;
  onCategoryRemoved: (name: string) => void;
}

export function MenuCategoriesModal({ restaurantId, open, onClose, onCategoryRemoved }: Props) {
  const [name, setName] = useState('');
  const { data: categories = [], isLoading, error } = useMenuCategories(restaurantId);
  const createCategory = useCreateMenuCategory(restaurantId);
  const deleteCategory = useDeleteMenuCategory(restaurantId);
  const isPending = createCategory.isPending || deleteCategory.isPending;

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const categoryName = name.trim();
    if (!categoryName) return;
    try {
      await createCategory.mutateAsync(categoryName);
      setName('');
      toast.success(`Category "${categoryName}" added`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add category');
    }
  };

  const handleDelete = async (categoryId: string, categoryName: string) => {
    if (!confirm(`Remove "${categoryName}"? Its menu items will be kept as uncategorized.`)) return;
    try {
      await deleteCategory.mutateAsync(categoryId);
      onCategoryRemoved(categoryName);
      toast.success(`Category "${categoryName}" removed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove category');
    }
  };

  return (
    <Modal open={open} onClose={isPending ? () => {} : onClose} title="Manage Categories">
      <form onSubmit={handleCreate} className="flex items-end gap-3">
        <Input
          label="New category"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={50}
          placeholder="e.g. Breakfast"
          disabled={isPending}
        />
        <Button type="submit" disabled={!name.trim() || isPending} loading={createCategory.isPending}>
          Add
        </Button>
      </form>

      <p className="mt-3 text-xs text-gray-500">
        Removing a category keeps its menu items and marks them uncategorized.
      </p>

      <div className="mt-5 divide-y divide-gray-100">
        {isLoading ? (
          <p className="py-4 text-sm text-gray-500">Loading categories…</p>
        ) : error ? (
          <p className="py-4 text-sm text-red-600">
            {error instanceof Error ? error.message : 'Could not load categories'}
          </p>
        ) : categories.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">No categories yet. Add one to organize your menu.</p>
        ) : categories.map((category) => (
          <div key={category.id} className="flex items-center justify-between py-3">
            <span className="text-sm font-medium text-gray-800">{category.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-red-500 hover:text-red-700"
              disabled={isPending}
              loading={deleteCategory.isPending && deleteCategory.variables === category.id}
              onClick={() => handleDelete(category.id, category.name)}
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
