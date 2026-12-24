'use client';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { useCreateMenuItem, useUpdateMenuItem } from '@/hooks/useMenu';
import { useRecipesForMenuItem, useUpsertRecipeBulk } from '@/hooks/useRecipes';
import { useInventoryItems } from '@/hooks/useInventory';
import type { MenuCategory, MenuItem, FoodTag } from '@/lib/types';
import { generateUUID } from '@/lib/uuid';

const TAG_OPTIONS: { value: FoodTag; label: string; dot: string; ring: string; active: string }[] = [
  { value: 'veg',    label: 'Veg',     dot: 'bg-green-500',  ring: 'ring-green-400',  active: 'bg-green-50  border-green-500 text-green-700' },
  { value: 'nonveg', label: 'Non-Veg', dot: 'bg-red-500',    ring: 'ring-red-400',    active: 'bg-red-50    border-red-500   text-red-700'   },
  { value: 'vegan',  label: 'Vegan',   dot: 'bg-yellow-400', ring: 'ring-yellow-400', active: 'bg-yellow-50 border-yellow-500 text-yellow-700' },
];

// ── Local types ────────────────────────────────────────────────────────────────

interface IngredientRow {
  rowId: string;
  inventoryItemId: string;
  quantity: string;
}

interface RowError {
  inventoryItemId?: string;
  quantity?: string;
}

interface FormErrors {
  name?: string;
  price?: string;
  category?: string;
  ingredients?: string;
  rows: Record<string, RowError>;
}

const EMPTY_ERRORS: FormErrors = { rows: {} };

function makeRow(): IngredientRow {
  return { rowId: generateUUID(), inventoryItemId: '', quantity: '' };
}

// ── Props ──────────────────────────────────────────────────────────────────────

interface Props {
  restaurantId: string;
  categories: MenuCategory[];
  item?: MenuItem | null;
  open: boolean;
  onClose: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function MenuItemFormModal({ restaurantId, categories, item, open, onClose }: Props) {
  const isEdit = !!item;

  // ── Data hooks ─────────────────────────────────────────────────────────────
  const create     = useCreateMenuItem(restaurantId);
  const update     = useUpdateMenuItem(restaurantId);
  const upsertBulk = useUpsertRecipeBulk(restaurantId);

  const { data: inventoryItems = [] } = useInventoryItems(restaurantId);
  const { data: existingRecipes = [], isLoading: recipesLoading } =
    useRecipesForMenuItem(restaurantId, item?.id ?? '');

  // ── Basic info state ───────────────────────────────────────────────────────
  const [name,        setName]        = useState('');
  const [price,       setPrice]       = useState('');
  const [category,    setCategory]    = useState('');
  const [tag,         setTag]         = useState<FoodTag>('veg');
  const [description, setDescription] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);

  // ── Ingredient rows ────────────────────────────────────────────────────────
  const [rows,   setRows]   = useState<IngredientRow[]>([makeRow()]);
  const [errors, setErrors] = useState<FormErrors>(EMPTY_ERRORS);

  // ── Reset on open / item change ────────────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    setErrors(EMPTY_ERRORS);
    if (item) {
      setName(item.name);
      setPrice(parseFloat(item.price).toFixed(2));
      setCategory(item.category ?? '');
      setTag(item.tag ?? 'veg');
      setDescription(item.description ?? '');
      setIsAvailable(item.isAvailable);
    } else {
      setName(''); setPrice(''); setCategory('');
      setTag('veg'); setDescription(''); setIsAvailable(true);
      setRows([makeRow()]);
    }
  }, [open, item]);

  // ── Load existing recipe in edit mode ─────────────────────────────────────
  useEffect(() => {
    if (!open || !isEdit) return;
    if (existingRecipes.length > 0) {
      setRows(existingRecipes.map((r) => ({
        rowId: generateUUID(),
        inventoryItemId: r.inventoryItemId,
        quantity: parseFloat(r.quantityRequiredPerUnit).toString(),
      })));
    } else if (!recipesLoading) {
      setRows([makeRow()]);
    }
  }, [existingRecipes, open, isEdit, recipesLoading]);

  // ── Row operations ─────────────────────────────────────────────────────────
  const addRow = () => setRows((p) => [...p, makeRow()]);

  const removeRow = (rowId: string) =>
    setRows((p) => (p.length > 1 ? p.filter((r) => r.rowId !== rowId) : p));

  const updateRow = (rowId: string, field: 'inventoryItemId' | 'quantity', value: string) => {
    setRows((p) => p.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r)));
    setErrors((p) => ({
      ...p,
      rows: { ...p.rows, [rowId]: { ...p.rows[rowId], [field]: undefined } },
    }));
  };

  // ── Validation ─────────────────────────────────────────────────────────────
  function validate(): FormErrors | null {
    const errs: FormErrors = { rows: {} };
    let hasError = false;

    if (!name.trim())                               { errs.name     = 'Item name is required';              hasError = true; }
    const priceNum = parseFloat(price);
    if (!price || isNaN(priceNum) || priceNum <= 0) { errs.price    = 'Enter a valid price greater than 0'; hasError = true; }
    if (!category)                                  { errs.category = 'Select a category';                  hasError = true; }

    const activeRows  = rows.filter((r) => r.inventoryItemId !== '');
    const partialRows = rows.filter((r) => r.inventoryItemId === '' && r.quantity !== '');

    if (activeRows.length === 0) {
      errs.ingredients = "At least one ingredient is required to define this item's recipe";
      hasError = true;
      if (rows.length > 0) errs.rows[rows[0].rowId] = { inventoryItemId: 'Select an ingredient' };
    } else {
      const seenIds = new Map<string, string>();
      for (const row of activeRows) {
        const rowErrs: RowError = {};
        if (seenIds.has(row.inventoryItemId)) {
          rowErrs.inventoryItemId = 'Duplicate — combine into one row';
          const firstId = seenIds.get(row.inventoryItemId)!;
          errs.rows[firstId] = { ...errs.rows[firstId], inventoryItemId: 'Duplicate — combine into one row' };
          hasError = true;
        } else {
          seenIds.set(row.inventoryItemId, row.rowId);
        }
        const qty = parseFloat(row.quantity);
        if (!row.quantity || isNaN(qty) || qty <= 0) { rowErrs.quantity = 'Required, must be > 0'; hasError = true; }
        if (Object.keys(rowErrs).length) errs.rows[row.rowId] = rowErrs;
      }
    }

    for (const row of partialRows) {
      errs.rows[row.rowId] = { ...errs.rows[row.rowId], inventoryItemId: 'Select an ingredient' };
      hasError = true;
    }

    return hasError ? errs : null;
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  const isPending = create.isPending || update.isPending || upsertBulk.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (validationErrors) { setErrors(validationErrors); return; }
    setErrors(EMPTY_ERRORS);

    const ingredients = rows
      .filter((r) => r.inventoryItemId && r.quantity)
      .map((r) => ({
        inventoryItemId: r.inventoryItemId,
        quantityRequiredPerUnit: parseFloat(r.quantity),
      }));

    const basePayload = {
      name: name.trim(),
      description: description.trim() || undefined,
      price: parseFloat(price),
      category: category || undefined,
      tag,
      isAvailable,
    };

    try {
      let menuItemId: string;
      if (isEdit) {
        await update.mutateAsync({ menuItemId: item!.id, ...basePayload });
        menuItemId = item!.id;
      } else {
        const created = await create.mutateAsync(basePayload);
        menuItemId = created.id;
      }
      await upsertBulk.mutateAsync({ menuItemId, ingredients });
      toast.success(isEdit ? `${name.trim()} updated` : `${name.trim()} added to menu`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save menu item');
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Modal
      open={open}
      onClose={isPending ? () => {} : onClose}
      title={isEdit ? `Edit: ${item!.name}` : 'New Menu Item'}
      size="xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-6">

        {/* ── Section 1: Basic Info ─────────────────────────────────────────── */}
        <section>
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-gray-400">Basic Info</p>
          <div className="space-y-3">

            {/* Name */}
            <Input
              label="Item Name *"
              value={name}
              onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: undefined })); }}
              error={errors.name}
              maxLength={100}
              placeholder="e.g. Grilled Chicken"
              autoFocus
            />

            {/* Price + Category */}
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Price *"
                type="number"
                min="0.01"
                step="0.01"
                value={price}
                onChange={(e) => { setPrice(e.target.value); setErrors((p) => ({ ...p, price: undefined })); }}
                error={errors.price}
                placeholder="0.00"
              />
              <Select
                label="Category *"
                value={category}
                onChange={(e) => { setCategory(e.target.value); setErrors((p) => ({ ...p, category: undefined })); }}
                error={errors.category}
              >
                <option value="">Select category…</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.name}>{category.name}</option>
                ))}
              </Select>
              {categories.length === 0 && (
                <p className="mt-1 text-xs text-gray-500">
                  No categories are set up yet. Close this form and add one from Manage Categories.
                </p>
              )}
            </div>

            {/* Food Tag */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Food Type</label>
              <div className="flex gap-2">
                {TAG_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTag(opt.value)}
                    className={[
                      'flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-all',
                      tag === opt.value
                        ? `${opt.active} ring-2 ${opt.ring} ring-offset-1`
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50',
                    ].join(' ')}
                  >
                    <span className={`inline-block h-3 w-3 rounded-full ${opt.dot}`} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Description */}
            <Textarea
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Optional — helps staff describe the dish to customers"
            />

            {/* Availability */}
            <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 accent-blue-600"
              />
              Available for ordering
            </label>

          </div>
        </section>

        <div className="border-t border-gray-100" />

        {/* ── Section 2: Ingredients ───────────────────────────────────────── */}
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">Ingredients *</p>
            <span className="text-xs text-gray-400">Deducted from net stock when an order is confirmed</span>
          </div>

          {errors.ingredients && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2">
              <p className="text-xs text-red-700">{errors.ingredients}</p>
            </div>
          )}

          {recipesLoading && isEdit ? (
            <p className="py-6 text-center text-sm text-gray-400">Loading ingredients…</p>
          ) : (
            <div className="space-y-2">
              {/* Column headers */}
              <div className="grid grid-cols-12 gap-2 px-1">
                <span className="col-span-6 text-xs font-semibold uppercase tracking-wide text-gray-400">Ingredient</span>
                <span className="col-span-4 text-xs font-semibold uppercase tracking-wide text-gray-400">Qty / unit</span>
                <span className="col-span-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Unit</span>
              </div>

              {/* Rows */}
              {rows.map((row) => {
                const invItem   = inventoryItems.find((i) => i.id === row.inventoryItemId);
                const rowErr    = errors.rows[row.rowId];
                const hasItemErr = !!rowErr?.inventoryItemId;
                const hasQtyErr  = !!rowErr?.quantity;

                return (
                  <div key={row.rowId}>
                    <div className="grid grid-cols-12 gap-2 items-start">

                      {/* Ingredient select */}
                      <div className="col-span-6">
                        <select
                          value={row.inventoryItemId}
                          onChange={(e) => updateRow(row.rowId, 'inventoryItemId', e.target.value)}
                          className={[
                            'block w-full rounded-md border px-3 py-2 text-sm shadow-sm',
                            'focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500',
                            hasItemErr ? 'border-red-400 bg-red-50' : 'border-gray-300',
                          ].join(' ')}
                        >
                          <option value="">Select ingredient…</option>
                          {inventoryItems.map((i) => (
                            <option key={i.id} value={i.id}>{i.name}</option>
                          ))}
                        </select>
                        {hasItemErr && <p className="mt-0.5 text-xs text-red-600">{rowErr.inventoryItemId}</p>}
                      </div>

                      {/* Quantity */}
                      <div className="col-span-4">
                        <input
                          type="number"
                          min="0.0001"
                          step="any"
                          placeholder="0.0000"
                          value={row.quantity}
                          onChange={(e) => updateRow(row.rowId, 'quantity', e.target.value)}
                          className={[
                            'block w-full rounded-md border px-3 py-2 text-sm shadow-sm',
                            'focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500',
                            hasQtyErr ? 'border-red-400 bg-red-50' : 'border-gray-300',
                          ].join(' ')}
                        />
                        {hasQtyErr && <p className="mt-0.5 text-xs text-red-600">{rowErr.quantity}</p>}
                      </div>

                      {/* Unit + remove */}
                      <div className="col-span-2 flex items-center justify-between pt-2">
                        <span className="text-xs font-medium text-gray-500">{invItem?.unit ?? '—'}</span>
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRow(row.rowId)}
                            title="Remove ingredient"
                            className="rounded p-0.5 text-gray-300 transition-colors hover:text-red-500"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>

                    </div>
                  </div>
                );
              })}

              {/* Add row */}
              <button
                type="button"
                onClick={addRow}
                className="mt-1 flex items-center gap-1.5 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Ingredient
              </button>
            </div>
          )}
        </section>

        {/* ── Footer ───────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between border-t border-gray-100 pt-4">
          <p className="text-xs text-gray-400">* Required fields</p>
          <div className="flex gap-3">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isPending}>Cancel</Button>
            <Button type="submit" loading={isPending}>{isEdit ? 'Save Changes' : 'Add to Menu'}</Button>
          </div>
        </div>

      </form>
    </Modal>
  );
}
