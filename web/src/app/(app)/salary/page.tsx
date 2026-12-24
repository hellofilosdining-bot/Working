'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import Link from 'next/link';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useSalaryList, useGenerateSalary } from '@/hooks/useSalary';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { SalaryRecord } from '@/lib/types';

type FilterStatus = 'all' | 'pending' | 'paid' | 'overdue';

function salaryBadge(record: SalaryRecord) {
  if (record.status === 'paid')      return <Badge variant="green">Paid</Badge>;
  if (record.isOverdue)              return <Badge variant="red">Overdue</Badge>;
  return <Badge variant="yellow">Pending</Badge>;
}

function currentMonthString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function monthOptions() {
  const options: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    options.push({ value: val, label });
  }
  return options;
}

export default function SalaryPage() {
  const { restaurantId } = useRestaurantContext();
  const perms = usePermissions();
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [filterMonth, setFilterMonth] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateMonth, setGenerateMonth] = useState(currentMonthString());

  const { data, isLoading, error } = useSalaryList(restaurantId, {
    status:      filterStatus === 'all' ? undefined : filterStatus,
    salaryMonth: filterMonth || undefined,
    limit:       100,
  });

  const generate = useGenerateSalary(restaurantId);

  if (!perms.canViewStaff) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-gray-400">Access restricted.</p>
      </div>
    );
  }

  const handleGenerate = async () => {
    try {
      const result = await generate.mutateAsync(generateMonth);
      toast.success(`Generated ${result.created} record${result.created !== 1 ? 's' : ''} (${result.skipped} skipped)`);
      setGenerateOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Generation failed');
    }
  };

  const records = data?.records ?? [];
  const months  = monthOptions();

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Salary</h1>
          <p className="text-sm text-gray-500">{data?.total ?? 0} record{data?.total !== 1 ? 's' : ''}</p>
        </div>
        {perms.canManageStaff && (
          <Button onClick={() => setGenerateOpen(true)}>Generate Month</Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
        </select>
        <select
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Months</option>
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </div>

      {error && <ErrorMessage error={error} />}
      {isLoading && <PageSpinner />}

      {!isLoading && (
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <table className="min-w-full divide-y divide-gray-100 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Staff</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Month</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Base</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Final</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Due Date</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Status</th>
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                    No salary records found. Generate records for a month to get started.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className={r.isOverdue ? 'bg-red-50' : ''}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{r.staff.name}</p>
                      <p className="text-xs text-gray-400">{r.staff.email}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600">
                      {new Date(r.salaryMonth + '-01').toLocaleString('en-US', { month: 'long', year: 'numeric' })}
                    </td>
                    <td className="px-5 py-3 text-gray-600">
                      ₹{parseFloat(r.baseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-5 py-3 font-semibold text-gray-900">
                      ₹{parseFloat(r.finalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-5 py-3 text-gray-500 text-xs">
                      {format(new Date(r.dueDate), 'MMM d, yyyy')}
                    </td>
                    <td className="px-5 py-3">{salaryBadge(r)}</td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/salary/${r.id}`}
                        className="text-blue-600 hover:text-blue-800 text-xs font-medium"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Generate Salary Modal */}
      <Modal open={generateOpen} onClose={() => setGenerateOpen(false)} title="Generate Salary Records">
        <p className="text-sm text-gray-500 mb-4">
          This will create salary records for all active staff members for the selected month.
          Records are skipped if they already exist (safe to run multiple times).
        </p>
        <Select
          label="Month"
          value={generateMonth}
          onChange={(e) => setGenerateMonth(e.target.value)}
        >
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </Select>
        <div className="flex justify-end gap-2 pt-4">
          <Button variant="ghost" onClick={() => setGenerateOpen(false)}>Cancel</Button>
          <Button loading={generate.isPending} onClick={handleGenerate}>Generate</Button>
        </div>
      </Modal>
    </div>
  );
}