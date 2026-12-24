'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useProcessInventory, useRawBatches } from '@/hooks/useInventory';
import { PageSpinner } from '@/components/ui/Spinner';
import { generateUUID } from '@/lib/uuid';

interface Props {
  restaurantId: string;
  open: boolean;
  onClose: () => void;
}

export function ProcessModal({ restaurantId, open, onClose }: Props) {
  const [rawBatchId, setRawBatchId] = useState('');
  const [inputQty, setInputQty]     = useState('');
  const [usableQty, setUsableQty]   = useState('');

  const { data: batches = [], isLoading: batchesLoading } = useRawBatches(restaurantId);
  const process = useProcessInventory(restaurantId);

  const inputNum  = parseFloat(inputQty)  || 0;
  const usableNum = parseFloat(usableQty) || 0;
  const wastage   = Math.max(0, inputNum - usableNum);
  const yieldPct  = inputNum > 0 ? ((usableNum / inputNum) * 100).toFixed(1) : '—';
  const invalid   = usableNum > inputNum;

  const selectedBatch = batches.find((b) => b.id === rawBatchId);
  const maxInput = selectedBatch ? parseFloat(selectedBatch.quantityRemaining) : undefined;
  const inputExceedsRemaining = maxInput !== undefined && inputNum > maxInput;

  const handleClose = () => {
    setRawBatchId(''); setInputQty(''); setUsableQty('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawBatchId)            { toast.error('Select a raw batch'); return; }
    if (inputNum <= 0)          { toast.error('Invalid input quantity'); return; }
    if (usableNum <= 0)         { toast.error('Invalid usable quantity'); return; }
    if (invalid)                { toast.error('Usable cannot exceed input'); return; }
    if (inputExceedsRemaining)  { toast.error(`Input exceeds batch remaining (${maxInput?.toFixed(4)})`); return; }

    try {
      await process.mutateAsync({
        rawBatchId,
        inputQty:       inputNum,
        usableQty:      usableNum,
        idempotencyKey: generateUUID(),
      });
      toast.success('Processing recorded');
      handleClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Processing failed');
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Process Raw Inventory → Usable">
      {batchesLoading ? (
        <div className="py-8 flex justify-center"><PageSpinner /></div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Select
              label="Raw Batch"
              value={rawBatchId}
              onChange={(e) => { setRawBatchId(e.target.value); setInputQty(''); setUsableQty(''); }}
              required
            >
              <option value="">Select batch…</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.item.name}
                  {b.supplierName ? ` · ${b.supplierName}` : ''}
                  {' — '}{parseFloat(b.quantityRemaining).toFixed(4)} {b.item.unit} left
                  {' · '}{format(new Date(b.purchaseDate), 'MMM d, yyyy')}
                </option>
              ))}
            </Select>
            {batches.length === 0 && (
              <p className="mt-1 text-xs text-gray-400">No batches with remaining stock. Purchase raw inventory first.</p>
            )}
          </div>

          {selectedBatch && (
            <div className="rounded-lg bg-blue-50 border border-blue-100 px-4 py-3 text-xs text-blue-700 space-y-0.5">
              <p><span className="font-medium">Item:</span> {selectedBatch.item.name} ({selectedBatch.item.unit})</p>
              <p><span className="font-medium">Supplier:</span> {selectedBatch.supplierName ?? '—'}</p>
              <p><span className="font-medium">Remaining:</span> {parseFloat(selectedBatch.quantityRemaining).toFixed(4)} {selectedBatch.item.unit}</p>
              <p><span className="font-medium">Purchased:</span> {format(new Date(selectedBatch.purchaseDate), 'MMM d, yyyy')}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={`Raw Input${selectedBatch ? ` (${selectedBatch.item.unit}, max ${maxInput?.toFixed(4)})` : ''}`}
              type="number"
              min="0.0001"
              step="0.0001"
              max={maxInput}
              value={inputQty}
              onChange={(e) => setInputQty(e.target.value)}
              required
              disabled={!rawBatchId}
              placeholder="0.0000"
              error={inputExceedsRemaining ? `Max ${maxInput?.toFixed(4)}` : undefined}
            />
            <Input
              label={`Usable Output${selectedBatch ? ` (${selectedBatch.item.unit})` : ''}`}
              type="number"
              min="0.0001"
              step="0.0001"
              value={usableQty}
              onChange={(e) => setUsableQty(e.target.value)}
              required
              disabled={!rawBatchId}
              placeholder="0.0000"
              error={invalid ? 'Cannot exceed input' : undefined}
            />
          </div>

          {inputNum > 0 && usableNum > 0 && !invalid && !inputExceedsRemaining && (
            <div className="grid grid-cols-3 gap-3 rounded-lg bg-gray-50 px-4 py-3 text-sm text-center">
              <div>
                <p className="text-gray-400 text-xs">Wastage</p>
                <p className="font-bold text-red-600">{wastage.toFixed(4)}</p>
              </div>
              <div>
                <p className="text-gray-400 text-xs">Yield</p>
                <p className="font-bold text-green-600">{yieldPct}%</p>
              </div>
              <div>
                <p className="text-gray-400 text-xs">Usable Added</p>
                <p className="font-bold text-blue-600">{usableNum.toFixed(4)}</p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={handleClose}>Cancel</Button>
            <Button
              type="submit"
              loading={process.isPending}
              disabled={invalid || inputExceedsRemaining || !rawBatchId}
            >
              Record Processing
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
