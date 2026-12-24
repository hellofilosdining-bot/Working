'use client';
import { useState } from 'react';
import { use } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import Link from 'next/link';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useSalaryRecord, useAddAdjustment, useRemoveAdjustment, useMarkSalaryPaid } from '@/hooks/useSalary';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';

export default function SalaryDetailPage({ params }: { params: Promise<{ recordId: string }> }) {
  const { recordId } = use(params);
  const { restaurantId } = useRestaurantContext();
  const perms = usePermissions();
  const [adjOpen, setAdjOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [adjForm, setAdjForm] = useState({ type: 'bonus' as 'bonus' | 'deduction', amount: '', reason: '' });
  const [feedback, setFeedback] = useState('');

  const { data: record, isLoading, error } = useSalaryRecord(restaurantId, recordId);
  const addAdj    = useAddAdjustment(restaurantId);
  const removeAdj = useRemoveAdjustment(restaurantId);
  const markPaid  = useMarkSalaryPaid(restaurantId);

  if (!perms.canViewStaff) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-gray-400">Access restricted.</p>
      </div>
    );
  }

  if (isLoading) return <PageSpinner />;
  if (error)     return <div className="p-6"><ErrorMessage error={error} /></div>;
  if (!record)   return null;

  const isPaid    = record.status === 'paid';
  const isOverdue = record.isOverdue;
  const monthLabel = new Date(record.salaryMonth + '-01').toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const handleAddAdj = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addAdj.mutateAsync({
        recordId,
        type:   adjForm.type,
        amount: parseFloat(adjForm.amount),
        reason: adjForm.reason,
      });
      toast.success('Adjustment added');
      setAdjOpen(false);
      setAdjForm({ type: 'bonus', amount: '', reason: '' });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add adjustment');
    }
  };

  const handleRemoveAdj = async (index: number) => {
    try {
      await removeAdj.mutateAsync({ recordId, index });
      toast.success('Adjustment removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove adjustment');
    }
  };

  const handleMarkPaid = async () => {
    try {
      await markPaid.mutateAsync({ recordId, feedback: feedback || undefined });
      toast.success('Salary marked as paid');
      setPayOpen(false);
      setFeedback('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to mark as paid');
    }
  };

  return (
    <div className="p-6 space-y-5 max-w-2xl">
      {/* Back link */}
      <Link href="/salary" className="text-sm text-blue-600 hover:text-blue-800">← Back to Salary</Link>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{record.staff.name}</h1>
          <p className="text-sm text-gray-500">{monthLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          {isPaid    && <Badge variant="green">Paid</Badge>}
          {isOverdue && !isPaid && <Badge variant="red">Overdue</Badge>}
          {!isPaid && !isOverdue && <Badge variant="yellow">Pending</Badge>}
        </div>
      </div>

      {/* Salary breakdown card */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm divide-y divide-gray-100">
        {/* Base salary */}
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-sm text-gray-600">Base Salary</span>
          <span className="font-semibold text-gray-900">
            ₹{parseFloat(record.baseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {/* Adjustments */}
        {record.adjustments.map((adj, i) => (
          <div key={i} className="flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-2">
              <Badge variant={adj.type === 'bonus' ? 'green' : 'red'}>
                {adj.type === 'bonus' ? 'Bonus' : 'Deduction'}
              </Badge>
              <span className="text-sm text-gray-500">{adj.reason}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className={`font-medium text-sm ${adj.type === 'bonus' ? 'text-green-700' : 'text-red-700'}`}>
                {adj.type === 'bonus' ? '+' : '-'}₹{Number(adj.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
              {!isPaid && perms.canManageStaff && (
                <button
                  onClick={() => handleRemoveAdj(i)}
                  disabled={removeAdj.isPending}
                  className="text-gray-300 hover:text-red-500 text-xs"
                  title="Remove"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        ))}

        {record.adjustments.length === 0 && (
          <div className="px-5 py-3 text-sm text-gray-400 italic">No adjustments</div>
        )}

        {/* Final */}
        <div className="flex items-center justify-between px-5 py-4 bg-blue-50">
          <span className="font-bold text-blue-800">Final Amount</span>
          <span className="text-lg font-bold text-blue-900">
            ₹{parseFloat(record.finalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* Due date */}
      <div className="text-sm text-gray-500">
        Due: <span className={`font-medium ${isOverdue && !isPaid ? 'text-red-600' : 'text-gray-700'}`}>
          {format(new Date(record.dueDate), 'MMMM d, yyyy')}
        </span>
      </div>

      {/* Paid info */}
      {isPaid && record.paidAt && (
        <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
          Paid on {format(new Date(record.paidAt), 'MMMM d, yyyy')}
          {record.feedback && <p className="mt-1 text-green-700 italic">"{record.feedback}"</p>}
        </div>
      )}

      {/* Actions */}
      {!isPaid && (
        <div className="flex gap-3">
          {perms.canManageStaff && (
            <Button variant="ghost" onClick={() => setAdjOpen(true)}>
              + Add Adjustment
            </Button>
          )}
          {perms.canViewStaff && (
            <Button onClick={() => setPayOpen(true)}>
              Mark as Paid
            </Button>
          )}
        </div>
      )}

      {/* Add Adjustment Modal */}
      <Modal open={adjOpen} onClose={() => setAdjOpen(false)} title="Add Adjustment">
        <form onSubmit={handleAddAdj} className="space-y-4">
          <Select
            label="Type"
            value={adjForm.type}
            onChange={(e) => setAdjForm((p) => ({ ...p, type: e.target.value as 'bonus' | 'deduction' }))}
          >
            <option value="bonus">Bonus</option>
            <option value="deduction">Deduction</option>
          </Select>
          <Input
            label="Amount"
            type="number"
            min="0.01"
            step="0.01"
            value={adjForm.amount}
            onChange={(e) => setAdjForm((p) => ({ ...p, amount: e.target.value }))}
            placeholder="500"
            required
          />
          <Input
            label="Reason"
            value={adjForm.reason}
            onChange={(e) => setAdjForm((p) => ({ ...p, reason: e.target.value }))}
            placeholder="Performance bonus"
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAdjOpen(false)}>Cancel</Button>
            <Button type="submit" loading={addAdj.isPending}>Add</Button>
          </div>
        </form>
      </Modal>

      {/* Mark Paid Modal */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Mark Salary as Paid">
        <p className="text-sm text-gray-500 mb-4">
          Confirm payment of <strong>
            {parseFloat(record.finalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </strong> to <strong>{record.staff.name}</strong> for {monthLabel}.
          This action cannot be undone.
        </p>
        <Textarea
          label="Notes (optional)"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Paid via bank transfer..."
          rows={2}
        />
        <div className="flex justify-end gap-2 pt-4">
          <Button variant="ghost" onClick={() => setPayOpen(false)}>Cancel</Button>
          <Button loading={markPaid.isPending} onClick={handleMarkPaid}>Confirm Payment</Button>
        </div>
      </Modal>
    </div>
  );
}
