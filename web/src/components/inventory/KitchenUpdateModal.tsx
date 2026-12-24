'use client';
import { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { post, rPath } from '@/lib/api';
import type { InventoryItem, RawBatch } from '@/lib/types';
import { generateUUID } from '@/lib/uuid';

// ── Types ─────────────────────────────────────────────────────────────────────

type ActionType = 'processing' | 'spoilage';
type Mode       = 'standard' | 'quick';

interface StandardRow {
  _id:        string;
  rawBatchId: string;
  inputQty:   string;
  outputQty:  string;
  actionType: ActionType;
}

interface QuickRow {
  _id:        string;
  itemId:     string;
  inputQty:   string;
  outputQty:  string;
  actionType: ActionType;
}

interface Props {
  restaurantId: string;
  batches:      RawBatch[];
  items:        InventoryItem[];
  open:         boolean;
  onClose:      () => void;
}

// ── FIFO distribution ─────────────────────────────────────────────────────────
// Distributes totalInputQty across item batches oldest-first.
// Proportionally scales totalUsableQty across splits; last split absorbs rounding.
// Returns null when available stock < totalInputQty.

type FifoSplit = { batchId: string; inputQty: number; usableQty: number };

function distributeFifo(
  itemBatches:    RawBatch[],
  totalInputQty:  number,
  totalUsableQty: number,
): FifoSplit[] | null {
  const sorted = [...itemBatches]
    .filter((b) => parseFloat(b.quantityRemaining) > 0.00001)
    .sort((a, b) => {
      const d = new Date(a.purchaseDate).getTime() - new Date(b.purchaseDate).getTime();
      return d !== 0 ? d : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

  const totalAvailable = sorted.reduce((s, b) => s + parseFloat(b.quantityRemaining), 0);
  if (totalAvailable < totalInputQty - 0.0001) return null;

  const splits: FifoSplit[] = [];
  let remaining = totalInputQty;

  for (const batch of sorted) {
    if (remaining <= 0.00001) break;
    const take = Math.min(remaining, parseFloat(batch.quantityRemaining));
    splits.push({ batchId: batch.id, inputQty: take, usableQty: 0 });
    remaining -= take;
  }

  // Proportional distribution of usableQty; last split absorbs rounding drift
  let usableLeft = totalUsableQty;
  for (let i = 0; i < splits.length; i++) {
    if (i === splits.length - 1) {
      splits[i].usableQty = parseFloat(Math.max(0, usableLeft).toFixed(4));
    } else {
      const portion = parseFloat(((splits[i].inputQty / totalInputQty) * totalUsableQty).toFixed(4));
      splits[i].usableQty = portion;
      usableLeft -= portion;
    }
    splits[i].inputQty = parseFloat(splits[i].inputQty.toFixed(4));
  }

  return splits;
}

// ── Row factories ─────────────────────────────────────────────────────────────

const blankStdRow  = (): StandardRow => ({ _id: generateUUID(), rawBatchId: '', inputQty: '', outputQty: '', actionType: 'processing' });
const blankQuickRow = (): QuickRow  => ({ _id: generateUUID(), itemId:     '', inputQty: '', outputQty: '', actionType: 'processing' });

const LOW_THRESHOLD = 5;

// ── Main modal ────────────────────────────────────────────────────────────────

export function KitchenUpdateModal({ restaurantId, batches, items, open, onClose }: Props) {
  const { user }       = useAuth();
  const displayName    = user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? user?.email ?? 'Unknown';

  const [mode, setMode]             = useState<Mode>('standard');
  const [stdRows, setStdRows]       = useState<StandardRow[]>([blankStdRow()]);
  const [quickRows, setQuickRows]   = useState<QuickRow[]>([blankQuickRow()]);
  const [submitting, setSubmitting] = useState(false);
  const qc = useQueryClient();

  // ── Standard row ops ──────────────────────────────────────────────────────

  const updateStd = (id: string, f: keyof StandardRow, v: string) =>
    setStdRows((p) => p.map((r) => r._id === id ? { ...r, [f]: v } : r));
  const addStdRow    = () => setStdRows((p) => [...p, blankStdRow()]);
  const removeStdRow = (id: string) => setStdRows((p) => p.filter((r) => r._id !== id));

  // ── Quick row ops ─────────────────────────────────────────────────────────

  const updateQuick = (id: string, f: keyof QuickRow, v: string) =>
    setQuickRows((p) => p.map((r) => r._id === id ? { ...r, [f]: v } : r));
  const addQuickRow    = () => setQuickRows((p) => [...p, blankQuickRow()]);
  const removeQuickRow = (id: string) => setQuickRows((p) => p.filter((r) => r._id !== id));

  // ── Reset + close ─────────────────────────────────────────────────────────

  const handleClose = () => {
    setStdRows([blankStdRow()]);
    setQuickRows([blankQuickRow()]);
    onClose();
  };

  // ── Submit ────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    let successes = 0;
    const errors: string[] = [];

    try {
      if (mode === 'standard') {
        for (const row of stdRows) {
          if (!row.rawBatchId || !row.inputQty) {
            errors.push('Incomplete row — skipped');
            continue;
          }
          const inputNum  = parseFloat(row.inputQty);
          const usableNum = row.actionType === 'spoilage' ? 0 : (parseFloat(row.outputQty) || 0);
          const label     = batches.find((b) => b.id === row.rawBatchId)?.item.name ?? 'Batch';
          try {
            await post(rPath(restaurantId, '/inventory/process'), {
              rawBatchId:     row.rawBatchId,
              inputQty:       inputNum,
              usableQty:      usableNum,
              actionType:     row.actionType,
              idempotencyKey: generateUUID(),
            });
            successes++;
          } catch (err) {
            errors.push(`${label}: ${err instanceof Error ? err.message : 'failed'}`);
          }
        }
      } else {
        // Quick mode — FIFO split per row
        for (const row of quickRows) {
          if (!row.itemId || !row.inputQty) {
            errors.push('Incomplete row — skipped');
            continue;
          }
          const inputNum    = parseFloat(row.inputQty);
          const usableNum   = row.actionType === 'spoilage' ? 0 : (parseFloat(row.outputQty) || 0);
          const label       = items.find((i) => i.id === row.itemId)?.name ?? 'Item';
          const itemBatches = batches.filter((b) => b.itemId === row.itemId);
          const splits      = distributeFifo(itemBatches, inputNum, usableNum);

          if (!splits) {
            const available = itemBatches.reduce((s, b) => s + parseFloat(b.quantityRemaining), 0);
            errors.push(`${label}: insufficient raw stock (need ${inputNum.toFixed(4)}, have ${available.toFixed(4)})`);
            continue;
          }

          for (const split of splits) {
            try {
              await post(rPath(restaurantId, '/inventory/process'), {
                rawBatchId:     split.batchId,
                inputQty:       split.inputQty,
                usableQty:      split.usableQty,
                actionType:     row.actionType,
                idempotencyKey: generateUUID(),
              });
              successes++;
            } catch (err) {
              errors.push(`${label} (split): ${err instanceof Error ? err.message : 'failed'}`);
            }
          }
        }
      }
    } finally {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['raw-batches',       restaurantId] }),
        qc.invalidateQueries({ queryKey: ['net-inventory',     restaurantId] }),
        qc.invalidateQueries({ queryKey: ['inventory-logs',    restaurantId] }),
        qc.invalidateQueries({ queryKey: ['wastage-analytics', restaurantId] }),
      ]);
      setSubmitting(false);
    }

    if (errors.length === 0) {
      toast.success(`Kitchen update: ${successes} run${successes !== 1 ? 's' : ''} recorded`);
      handleClose();
    } else {
      if (successes > 0) toast.success(`${successes} run${successes !== 1 ? 's' : ''} recorded`);
      errors.forEach((e) => toast.error(e, { duration: 6_000 }));
    }
  };

  const activeRows = mode === 'standard' ? stdRows : quickRows;

  return (
    <Modal open={open} onClose={handleClose} title="Kitchen Update" size="xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Who is processing */}
        <div className="flex items-center justify-between rounded-lg bg-gray-50 border border-gray-200 px-4 py-2.5">
          <span className="text-xs text-gray-500">Processing as</span>
          <span className="text-sm font-medium text-gray-800 truncate max-w-[60%]">{displayName}</span>
        </div>

        {/* Mode toggle */}
        <div className="flex rounded-lg border border-gray-200 overflow-hidden text-sm font-medium">
          {(['standard', 'quick'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`flex-1 py-2 transition-colors ${
                mode === m ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {m === 'standard' ? 'Standard Mode' : '⚡ Quick Mode (FIFO)'}
            </button>
          ))}
        </div>

        {mode === 'quick' && (
          <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-3 py-2 leading-relaxed">
            Input is automatically distributed across the oldest batches first (FIFO). No batch selection needed.
          </p>
        )}

        {/* Rows */}
        <div className="space-y-3">
          {mode === 'standard'
            ? stdRows.map((row, idx) => (
                <StandardRowCard
                  key={row._id}
                  row={row}
                  idx={idx}
                  batches={batches}
                  canRemove={stdRows.length > 1}
                  onChange={(f, v) => updateStd(row._id, f, v)}
                  onRemove={() => removeStdRow(row._id)}
                />
              ))
            : quickRows.map((row, idx) => (
                <QuickRowCard
                  key={row._id}
                  row={row}
                  idx={idx}
                  items={items}
                  batches={batches}
                  canRemove={quickRows.length > 1}
                  onChange={(f, v) => updateQuick(row._id, f, v)}
                  onRemove={() => removeQuickRow(row._id)}
                />
              ))}
        </div>

        {/* Add row */}
        <button
          type="button"
          onClick={mode === 'standard' ? addStdRow : addQuickRow}
          className="w-full rounded-lg border-2 border-dashed border-gray-300 py-2.5 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600 transition-colors"
        >
          + Add Row
        </button>

        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <Button type="button" variant="secondary" onClick={handleClose}>Cancel</Button>
          <Button type="submit" loading={submitting}>
            Submit ({activeRows.length} row{activeRows.length !== 1 ? 's' : ''})
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Standard mode row ─────────────────────────────────────────────────────────

interface StdCardProps {
  row:      StandardRow;
  idx:      number;
  batches:  RawBatch[];
  canRemove: boolean;
  onChange: (field: keyof StandardRow, value: string) => void;
  onRemove: () => void;
}

function StandardRowCard({ row, idx, batches, canRemove, onChange, onRemove }: StdCardProps) {
  const batch      = batches.find((b) => b.id === row.rawBatchId);
  const isSpoilage = row.actionType === 'spoilage';
  const inputNum   = parseFloat(row.inputQty)  || 0;
  const outputNum  = isSpoilage ? 0 : (parseFloat(row.outputQty) || 0);
  const wastage    = Math.max(0, inputNum - outputNum);
  const yieldPct   = inputNum > 0 ? ((outputNum / inputNum) * 100).toFixed(1) : '—';
  const maxInput   = batch ? parseFloat(batch.quantityRemaining) : Infinity;
  const isLow      = batch && parseFloat(batch.quantityRemaining) < LOW_THRESHOLD;
  const inputErr   = inputNum > 0 && maxInput < Infinity && inputNum > maxInput
    ? `Max ${maxInput.toFixed(4)}`
    : undefined;
  const outputErr  = !isSpoilage && outputNum > inputNum ? 'Cannot exceed input' : undefined;
  const showStats  = inputNum > 0 && !inputErr && !outputErr;

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
      <RowHeader
        label={`Row ${idx + 1}`}
        actionType={row.actionType}
        rowId={row._id}
        canRemove={canRemove}
        onActionChange={(v) => onChange('actionType', v)}
        onRemove={onRemove}
      />

      {/* Batch selector */}
      <div>
        <Select
          label="Raw Batch"
          value={row.rawBatchId}
          onChange={(e) => onChange('rawBatchId', e.target.value)}
          required
        >
          <option value="">Select batch…</option>
          {batches.map((b) => {
            const rem  = parseFloat(b.quantityRemaining);
            const warn = rem < LOW_THRESHOLD ? ' ⚠' : '';
            return (
              <option key={b.id} value={b.id}>
                {b.item.name}{b.supplierName ? ` · ${b.supplierName}` : ''}{' '}
                — {rem.toFixed(4)} {b.item.unit} left{warn} · {format(new Date(b.purchaseDate), 'MMM d')}
              </option>
            );
          })}
        </Select>
        {isLow && (
          <p className="mt-0.5 text-xs text-orange-600">⚠ Low stock — only {maxInput.toFixed(4)} {batch?.item.unit} remaining</p>
        )}
        {batch && !isLow && (
          <p className="mt-0.5 text-xs text-gray-400">
            {batch.supplierName ? `Supplier: ${batch.supplierName} · ` : ''}
            Purchased: {format(new Date(batch.purchaseDate), 'MMM d, yyyy')}
          </p>
        )}
      </div>

      {/* Qty inputs */}
      <div className="grid grid-cols-2 gap-2">
        <Input
          label={`Raw Input${batch ? ` (${batch.item.unit})` : ''}`}
          type="number" min="0.0001" step="0.0001"
          max={maxInput < Infinity ? maxInput : undefined}
          value={row.inputQty}
          onChange={(e) => onChange('inputQty', e.target.value)}
          placeholder="0.0000" required disabled={!row.rawBatchId}
          error={inputErr}
        />
        {isSpoilage ? (
          <SpoilageZeroField unit={batch?.item.unit} />
        ) : (
          <Input
            label={`Usable Output${batch ? ` (${batch.item.unit})` : ''}`}
            type="number" min="0.0001" step="0.0001"
            value={row.outputQty}
            onChange={(e) => onChange('outputQty', e.target.value)}
            placeholder="0.0000" required disabled={!row.rawBatchId}
            error={outputErr}
          />
        )}
      </div>

      {showStats && <RunStats wastage={wastage} yieldPct={yieldPct} usable={outputNum} isSpoilage={isSpoilage} />}
    </div>
  );
}

// ── Quick mode row ────────────────────────────────────────────────────────────

interface QuickCardProps {
  row:      QuickRow;
  idx:      number;
  items:    InventoryItem[];
  batches:  RawBatch[];
  canRemove: boolean;
  onChange: (field: keyof QuickRow, value: string) => void;
  onRemove: () => void;
}

function QuickRowCard({ row, idx, items, batches, canRemove, onChange, onRemove }: QuickCardProps) {
  const isSpoilage   = row.actionType === 'spoilage';
  const inputNum     = parseFloat(row.inputQty)  || 0;
  const outputNum    = isSpoilage ? 0 : (parseFloat(row.outputQty) || 0);
  const wastage      = Math.max(0, inputNum - outputNum);
  const yieldPct     = inputNum > 0 ? ((outputNum / inputNum) * 100).toFixed(1) : '—';
  const selectedItem = items.find((i) => i.id === row.itemId);

  const itemBatches    = useMemo(() => batches.filter((b) => b.itemId === row.itemId), [batches, row.itemId]);
  const totalAvailable = useMemo(
    () => itemBatches.reduce((s, b) => s + parseFloat(b.quantityRemaining), 0),
    [itemBatches],
  );

  const insufficientStock = !!row.itemId && inputNum > 0 && inputNum > totalAvailable + 0.0001;

  // Preview FIFO split count without usable distribution (just need count)
  const splitPreview = useMemo(
    () => (row.itemId && inputNum > 0 && !insufficientStock
      ? distributeFifo(itemBatches, inputNum, 0)
      : null),
    [itemBatches, inputNum, insufficientStock, row.itemId],
  );

  const outputErr = !isSpoilage && outputNum > inputNum ? 'Cannot exceed input' : undefined;
  const showStats = inputNum > 0 && !insufficientStock && !outputErr;

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
      <RowHeader
        label={`Row ${idx + 1}`}
        actionType={row.actionType}
        rowId={row._id}
        canRemove={canRemove}
        onActionChange={(v) => onChange('actionType', v)}
        onRemove={onRemove}
      />

      {/* Item selector */}
      <div>
        <Select
          label="Item"
          value={row.itemId}
          onChange={(e) => onChange('itemId', e.target.value)}
          required
        >
          <option value="">Select item…</option>
          {items.map((i) => {
            const avail = batches
              .filter((b) => b.itemId === i.id)
              .reduce((s, b) => s + parseFloat(b.quantityRemaining), 0);
            return (
              <option key={i.id} value={i.id}>
                {i.name} — {avail.toFixed(4)} {i.unit} raw available
              </option>
            );
          })}
        </Select>
        {row.itemId && (
          <p className="mt-0.5 text-xs text-gray-400">
            {itemBatches.length} batch{itemBatches.length !== 1 ? 'es' : ''} · {totalAvailable.toFixed(4)} {selectedItem?.unit ?? ''} total raw
          </p>
        )}
      </div>

      {/* Qty inputs */}
      <div className="grid grid-cols-2 gap-2">
        <Input
          label={`Total Input${selectedItem ? ` (${selectedItem.unit})` : ''}`}
          type="number" min="0.0001" step="0.0001"
          value={row.inputQty}
          onChange={(e) => onChange('inputQty', e.target.value)}
          placeholder="0.0000" required disabled={!row.itemId}
          error={insufficientStock ? `Only ${totalAvailable.toFixed(4)} available` : undefined}
        />
        {isSpoilage ? (
          <SpoilageZeroField unit={selectedItem?.unit} />
        ) : (
          <Input
            label={`Total Usable${selectedItem ? ` (${selectedItem.unit})` : ''}`}
            type="number" min="0.0001" step="0.0001"
            value={row.outputQty}
            onChange={(e) => onChange('outputQty', e.target.value)}
            placeholder="0.0000" required disabled={!row.itemId}
            error={outputErr}
          />
        )}
      </div>

      {showStats && (
        <div className="space-y-1.5">
          <RunStats wastage={wastage} yieldPct={yieldPct} usable={outputNum} isSpoilage={isSpoilage} />
          {splitPreview && splitPreview.length > 1 && (
            <p className="text-xs text-center text-blue-600 bg-blue-50 rounded px-2 py-1">
              ⚡ Will span {splitPreview.length} batches (FIFO oldest-first)
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Shared sub-components ─────────────────────────────────────────────────────

interface RowHeaderProps {
  label:          string;
  actionType:     ActionType;
  rowId:          string;
  canRemove:      boolean;
  onActionChange: (v: string) => void;
  onRemove:       () => void;
}

function RowHeader({ label, actionType, rowId, canRemove, onActionChange, onRemove }: RowHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 justify-between">
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</span>
      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
        <span className="text-xs text-gray-500">Action:</span>
        {(['processing', 'spoilage'] as ActionType[]).map((a) => (
          <label key={a} className="flex items-center gap-1 text-xs cursor-pointer select-none">
            <input
              type="radio"
              name={`action-${rowId}`}
              value={a}
              checked={actionType === a}
              onChange={() => onActionChange(a)}
              className="accent-blue-600"
            />
            <span className={a === 'spoilage' ? 'text-red-600 font-semibold' : 'text-gray-700 font-medium'}>
              {a === 'processing' ? 'Processing' : 'Spoilage'}
            </span>
          </label>
        ))}
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs text-red-500 hover:text-red-700 transition-colors ml-1"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

function SpoilageZeroField({ unit }: { unit?: string }) {
  return (
    <div className="flex flex-col justify-end pb-0.5">
      <label className="text-xs font-medium text-gray-600 mb-1.5">
        Usable Output{unit ? ` (${unit})` : ''}
      </label>
      <div className="rounded-md bg-red-50 border border-red-200 px-3 py-[9px] text-sm font-semibold text-red-600 text-center">
        0 — Spoilage
      </div>
    </div>
  );
}

function RunStats({
  wastage,
  yieldPct,
  usable,
  isSpoilage,
}: {
  wastage:    number;
  yieldPct:   string;
  usable:     number;
  isSpoilage: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 rounded-md bg-white border border-gray-100 px-3 py-2 text-xs text-center">
      <div>
        <p className="text-gray-400 mb-0.5">Wastage</p>
        <p className="font-bold text-red-600">{wastage.toFixed(4)}</p>
      </div>
      <div>
        <p className="text-gray-400 mb-0.5">Yield</p>
        <p className={`font-bold ${isSpoilage ? 'text-red-600' : 'text-green-600'}`}>{yieldPct}%</p>
      </div>
      <div>
        <p className="text-gray-400 mb-0.5">Usable Added</p>
        <p className="font-bold text-blue-600">{usable.toFixed(4)}</p>
      </div>
    </div>
  );
}
