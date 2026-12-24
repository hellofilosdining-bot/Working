'use client';
import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { usePermissions } from '@/hooks/usePermissions';
import {
  useMenuCategories,
  useMenuItems,
  useDeleteMenuItem,
  useUpdateMenuItem,
} from '@/hooks/useMenu';
import { useAllRecipes } from '@/hooks/useRecipes';
import { MenuItemFormModal } from '@/components/menu/MenuItemFormModal';
import { MenuCategoriesModal } from '@/components/menu/MenuCategoriesModal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { MenuItem, FoodTag } from '@/lib/types';

const TAG_DOT: Record<FoodTag, string> = {
  veg:    'bg-green-500',
  nonveg: 'bg-red-500',
  vegan:  'bg-yellow-400',
};

const TAG_TITLE: Record<FoodTag, string> = {
  veg:    'Veg',
  nonveg: 'Non-Veg',
  vegan:  'Vegan',
};

type TagFilter = 'all' | FoodTag;

// null = create mode open, undefined = closed, MenuItem = edit mode
type FormTarget = MenuItem | null | undefined;

export default function MenuPage() {
  const { restaurantId } = useRestaurantContext();
  const perms = usePermissions();

  const { data: categories = [], error: categoriesError } = useMenuCategories(restaurantId);
  const { data: menuItems = [], isLoading, error } = useMenuItems(restaurantId);
  const { data: allRecipes = [] } = useAllRecipes(restaurantId);
  const deleteItem  = useDeleteMenuItem(restaurantId);
  const toggleAvail = useUpdateMenuItem(restaurantId);

  const [search,          setSearch]          = useState('');
  const [categoryFilter,  setCategoryFilter]  = useState('');
  const [tagFilter,       setTagFilter]       = useState<TagFilter>('all');
  const [formTarget,      setFormTarget]      = useState<FormTarget>(undefined);
  const [deletingId,      setDeletingId]      = useState<string | null>(null);
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false);

  const formOpen = formTarget !== undefined;

  // Recipe count per menu item
  const recipeCountMap = useMemo(() => {
    const map = new Map<string, number>();
    allRecipes.forEach((r) => map.set(r.menuItemId, (map.get(r.menuItemId) ?? 0) + 1));
    return map;
  }, [allRecipes]);

  const filtered = useMemo(() => {
    return menuItems.filter((m) => {
      const matchSearch = !search ||
        m.name.toLowerCase().includes(search.toLowerCase()) ||
        m.category?.toLowerCase().includes(search.toLowerCase());
      const matchCat = !categoryFilter || m.category === categoryFilter;
      const matchTag = tagFilter === 'all' ||
        (tagFilter === 'veg' ? (m.tag === 'veg' || m.tag === 'vegan') : m.tag === tagFilter);
      return matchSearch && matchCat && matchTag;
    });
  }, [menuItems, search, categoryFilter, tagFilter]);

  const byCategory = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    filtered.forEach((m) => {
      const cat = m.category ?? 'Uncategorized';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(m);
    });
    return map;
  }, [filtered]);

  const categoryOrder = useMemo(
    () => new Map(categories.map((category, index) => [category.name, category.sortOrder ?? index])),
    [categories],
  );

  const handleDelete = async (item: MenuItem) => {
    setDeletingId(item.id);
    try {
      await deleteItem.mutateAsync(item.id);
      toast.success(`${item.name} deleted`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    try {
      await toggleAvail.mutateAsync({ menuItemId: item.id, isAvailable: !item.isAvailable });
      toast.success(`${item.name} marked ${!item.isAvailable ? 'available' : 'unavailable'}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (isLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Menu</h1>
          <p className="text-sm text-gray-500">
            {menuItems.length} item{menuItems.length !== 1 ? 's' : ''} · {byCategory.size} categor{byCategory.size !== 1 ? 'ies' : 'y'}
          </p>
        </div>
        <div className="flex gap-2">
          {perms.canManageMenuCategories && (
            <Button variant="secondary" onClick={() => setManageCategoriesOpen(true)}>
              Manage Categories
            </Button>
          )}
          {perms.canManageMenu && <Button onClick={() => setFormTarget(null)}>+ Add Item</Button>}
        </div>
      </div>

      {error && <ErrorMessage error={error} />}
      {categoriesError && <ErrorMessage error={categoriesError} />}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search items…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-56"
        />
        <Select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="max-w-48"
        >
          <option value="">All Categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.name}>{category.name}</option>
          ))}
        </Select>
        <Select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value as TagFilter)}
          className="max-w-36"
        >
          <option value="all">All Types</option>
          <option value="veg">Veg</option>
          <option value="nonveg">Non-Veg</option>
          <option value="vegan">Vegan</option>
        </Select>
      </div>

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="rounded-xl border border-gray-200 bg-white py-16 text-center">
          <p className="text-gray-400">
            {menuItems.length === 0
              ? 'No menu items yet. Add your first item.'
              : 'No items match your search.'}
          </p>
        </div>
      )}

      {/* Items grouped by category in defined order */}
      {[...byCategory.keys()]
        .sort((a, b) => {
          const ai = categoryOrder.get(a) ?? Number.MAX_SAFE_INTEGER;
          const bi = categoryOrder.get(b) ?? Number.MAX_SAFE_INTEGER;
          return ai - bi || a.localeCompare(b);
        })
        .map((cat) => { const items = byCategory.get(cat)!; return (
        <div key={cat} className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-gray-100 bg-gray-50 px-5 py-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">{cat}</h2>
            <span className="text-xs text-gray-400">{items.length} item{items.length !== 1 ? 's' : ''}</span>
          </div>

          <div className="divide-y divide-gray-50">
            {items
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((item) => {
                const recipeCount = recipeCountMap.get(item.id) ?? 0;
                const isDeleting  = deletingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors ${isDeleting ? 'opacity-50' : ''}`}
                  >
                    {/* Food-type dot (veg / non-veg / vegan) */}
                    <div
                      className={`h-3 w-3 flex-shrink-0 rounded-full border-2 border-white shadow-sm ${TAG_DOT[item.tag ?? 'veg']}`}
                      title={TAG_TITLE[item.tag ?? 'veg']}
                    />

                    {/* Name + badges */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-gray-900">{item.name}</p>
                        {!item.isAvailable && <Badge variant="gray">Off menu</Badge>}
                        {recipeCount > 0 && (
                          <Badge variant="blue">
                            {recipeCount} ingredient{recipeCount !== 1 ? 's' : ''}
                          </Badge>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 text-sm text-gray-400 truncate max-w-lg">
                          {item.description}
                        </p>
                      )}
                    </div>

                    {/* Price */}
                    <p className="text-lg font-bold text-gray-900">
                      ₹{parseFloat(item.price).toFixed(2)}
                    </p>

                    {/* Actions */}
                    {perms.canManageMenu && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setFormTarget(item)}
                          disabled={isDeleting}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleAvailable(item)}
                          className={item.isAvailable ? 'text-orange-500' : 'text-green-600'}
                          disabled={isDeleting}
                        >
                          {item.isAvailable ? 'Disable' : 'Enable'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-400 hover:text-red-600"
                          onClick={() => handleDelete(item)}
                          loading={isDeleting}
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      );})}

      {/* Unified create / edit modal */}
      <MenuItemFormModal
        restaurantId={restaurantId}
        item={formTarget ?? null}
        categories={categories}
        open={formOpen}
        onClose={() => setFormTarget(undefined)}
      />
      <MenuCategoriesModal
        restaurantId={restaurantId}
        open={manageCategoriesOpen}
        onClose={() => setManageCategoriesOpen(false)}
        onCategoryRemoved={(name) => {
          if (categoryFilter === name) setCategoryFilter('');
        }}
      />

    </div>
  );
}