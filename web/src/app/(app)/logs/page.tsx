'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useAuditLogs, useLedger } from '@/hooks/useAuditLogs';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Badge } from '@/components/ui/Badge';
import { Select, Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import type { AuditActionType, AuditLog, LedgerDirection, LedgerType } from '@/lib/types';

// ── Constants ─────────────────────────────────────────────────────────────────

const AUDIT_ACTION_TYPES: AuditActionType[] = [
  'ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_STATUS_CHANGED',
  'PAYMENT_STATUS_CHANGED', 'ORDER_CANCELLED',
  'RAW_INVENTORY_ADDED', 'INVENTORY_PROCESSING', 'INVENTORY_SPOILAGE',
  'INVENTORY_RECONCILIATION', 'CASH_RECONCILIATION', 'REPORT_GENERATED',
  'PURCHASE', 'PROCESS', 'ADJUSTMENT', 'NET_DEDUCTION',
  'ORDER_DEDUCTION', 'ORDER_RESTORE', 'CLOSING', 'CLOSING_ADJUSTMENT',
];

const LEDGER_TYPES: LedgerType[] = [
  'ORDER_REVENUE', 'INVENTORY_PURCHASE', 'SALARY_PAYMENT', 'REFUND',
  'POSITIVE_CLOSING_ADJUSTMENT', 'NEGATIVE_CLOSING_ADJUSTMENT',
  'MANUAL_EXPENSE', 'BONUS_PAYMENT', 'PENALTY_DEDUCTION',
];

const LEDGER_DIRECTIONS: LedgerDirection[] = ['IN', 'OUT', 'NEUTRAL'];

const ACTION_BADGE: Record<string, 'green' | 'blue' | 'orange' | 'red' | 'purple' | 'gray'> = {
  ORDER_CREATED:            'green',
  ORDER_UPDATED:            'blue',
  ORDER_STATUS_CHANGED:     'blue',
  PAYMENT_STATUS_CHANGED:   'purple',
  ORDER_CANCELLED:          'red',
  RAW_INVENTORY_ADDED:      'green',
  INVENTORY_PROCESSING:     'orange',
  INVENTORY_SPOILAGE:       'red',
  INVENTORY_RECONCILIATION: 'orange',
  CASH_RECONCILIATION:      'purple',
  REPORT_GENERATED:         'gray',
};

const DIRECTION_BADGE: Record<LedgerDirection, 'green' | 'red' | 'gray'> = {
  IN:      'green',
  OUT:     'red',
  NEUTRAL: 'gray',
};

const PAGE_SIZE = 50;

function getNumber(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function formatQuantity(value: number): string {
  return value.toFixed(2);
}

function formatMoney(value: number): string {
  return value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getAuditSummary(log: AuditLog): string {
  const metadata = log.metadata;

  if (log.actionType === 'INVENTORY_RECONCILIATION') {
    const itemName = getString(metadata.itemName);
    const expected = getNumber(metadata.expectedQuantity);
    const actual = getNumber(metadata.actualQuantity);
    const variance = getNumber(metadata.varianceQuantity);
    if (itemName && expected !== undefined && actual !== undefined && variance !== undefined) {
      const signedVariance = `${variance >= 0 ? '+' : '-'}${formatQuantity(Math.abs(variance))}`;
      return `${itemName}: expected ${formatQuantity(expected)}, actual ${formatQuantity(actual)} (${signedVariance})`;
    }
  }

  if (log.actionType === 'CASH_RECONCILIATION') {
    const expected = getNumber(metadata.expectedRevenue);
    const actual = getNumber(metadata.totalActual);
    const variance = getNumber(metadata.cashVariance);
    if (expected !== undefined && actual !== undefined && variance !== undefined) {
      const signedVariance = `${variance >= 0 ? '+' : '-'}₹${formatMoney(Math.abs(variance))}`;
      return `Expected ₹${formatMoney(expected)}, actual ₹${formatMoney(actual)} (${signedVariance})`;
    }
  }

  if (log.actionType === 'REPORT_GENERATED') {
    const from = getString(metadata.from);
    const to = getString(metadata.to);
    const anomalyCount = getNumber(metadata.anomalyCount);
    if (from && to) {
      return `Report for ${from} to ${to}${anomalyCount === undefined ? '' : ` · ${anomalyCount} anomalies`}`;
    }
    return 'Report generated';
  }

  if (log.actionType === 'ORDER_STATUS_CHANGED' || log.actionType === 'ORDER_CANCELLED') {
    const from = getString(metadata.from);
    const to = getString(metadata.to);
    const tableNumber = getString(metadata.tableNumber);
    const total = getNumber(metadata.total);
    const parts = [
      tableNumber ? `Table ${tableNumber}` : undefined,
      from && to ? `${from} → ${to}` : undefined,
      total === undefined ? undefined : `₹${formatMoney(total)}`,
    ].filter((part): part is string => part !== undefined);
    if (parts.length > 0) return parts.join(' · ');
  }

  const itemName = getString(metadata.itemName) ?? getString(metadata.inventoryItemName);
  if (itemName) {
    const quantity = [
      metadata.quantityPurchased,
      metadata.inputQty,
      metadata.quantityDeducted,
      metadata.adjustmentQuantity,
      metadata.quantity,
    ].map(getNumber).find((value) => value !== undefined);
    const unit = getString(metadata.unit);
    const reason = getString(metadata.reason);
    return [
      quantity === undefined ? itemName : `${itemName}: ${formatQuantity(quantity)}${unit ? ` ${unit}` : ''}`,
      reason,
    ].filter((part): part is string => part !== undefined).join(' · ');
  }

  const total = getNumber(metadata.total);
  const itemCount = getNumber(metadata.itemCount);
  if (itemCount !== undefined || total !== undefined) {
    const tableNumber = getString(metadata.tableNumber);
    return [
      tableNumber ? `Table ${tableNumber}` : undefined,
      itemCount === undefined ? undefined : `${itemCount} items`,
      total === undefined ? undefined : `₹${formatMoney(total)}`,
    ].filter((part): part is string => part !== undefined).join(' · ');
  }

  return '—';
}

// ── Tab type ──────────────────────────────────────────────────────────────────

type Tab = 'activity' | 'ledger';

// ── Page ──────────────────────────────────────────────────────────────────────

export default function AuditLogsPage() {
  const { restaurantId } = useRestaurantContext();

  const [tab, setTab] = useState<Tab>('activity');

  // Activity filters
  const [actionType, setActionType]     = useState<AuditActionType | ''>('');
  const [performedBy, setPerformedBy]   = useState('');
  const [from, setFrom]                 = useState('');
  const [to, setTo]                     = useState('');
  const [auditOffset, setAuditOffset]   = useState(0);

  // Ledger filters
  const [ledgerType, setLedgerType]         = useState<LedgerType | ''>('');
  const [direction, setDirection]           = useState<LedgerDirection | ''>('');
  const [ledgerBy, setLedgerBy]             = useState('');
  const [ledgerFrom, setLedgerFrom]         = useState('');
  const [ledgerTo, setLedgerTo]             = useState('');
  const [ledgerOffset, setLedgerOffset]     = useState(0);

  const auditResult = useAuditLogs(restaurantId, {
    actionType:  actionType  || undefined,
    performedBy: performedBy || undefined,
    from:        from        || undefined,
    to:          to          || undefined,
    limit:  PAGE_SIZE,
    offset: auditOffset,
  });

  const ledgerResult = useLedger(restaurantId, {
    type:        ledgerType  || undefined,
    direction:   direction   || undefined,
    performedBy: ledgerBy    || undefined,
    from:        ledgerFrom  || undefined,
    to:          ledgerTo    || undefined,
    limit:  PAGE_SIZE,
    offset: ledgerOffset,
  });

  // Reset offset when filters change
  const handleAuditFilter = (fn: () => void) => {
    fn();
    setAuditOffset(0);
  };

  const handleLedgerFilter = (fn: () => void) => {
    fn();
    setLedgerOffset(0);
  };

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-900">Audit Logs</h1>
        <p className="text-sm text-gray-500">Full history of activity and financial transactions</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1 w-fit">
        {(['activity', 'ledger'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === t
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t === 'activity' ? 'Activity' : 'Financial Ledger'}
          </button>
        ))}
      </div>

      {/* ── Activity tab ── */}
      {tab === 'activity' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <div className="w-52">
              <Select
                value={actionType}
                onChange={(e) => handleAuditFilter(() => setActionType(e.target.value as AuditActionType | ''))}
              >
                <option value="">All action types</option>
                {AUDIT_ACTION_TYPES.map((t) => (
                  <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                ))}
              </Select>
            </div>
            <div className="w-44">
              <Input
                placeholder="User email or ID prefix"
                value={performedBy}
                onChange={(e) => handleAuditFilter(() => setPerformedBy(e.target.value))}
              />
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={from}
                onChange={(e) => handleAuditFilter(() => setFrom(e.target.value))}
                className="w-36"
              />
              <span className="text-xs text-gray-400">to</span>
              <Input
                type="date"
                value={to}
                onChange={(e) => handleAuditFilter(() => setTo(e.target.value))}
                className="w-36"
              />
            </div>
            {(actionType || performedBy || from || to) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setActionType(''); setPerformedBy(''); setFrom(''); setTo(''); setAuditOffset(0); }}
              >
                Clear
              </Button>
            )}
          </div>

          {/* Error */}
          {auditResult.error && <ErrorMessage error={auditResult.error} />}

          {/* Table */}
          {auditResult.isLoading ? (
            <PageSpinner />
          ) : (
            <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-x-auto">
              <table className="min-w-[900px] divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Time</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Action</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Entity</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Summary</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {!auditResult.data?.records.length ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-gray-400">
                        No activity logs found
                      </td>
                    </tr>
                  ) : (
                    auditResult.data.records.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-5 py-3 text-xs text-gray-400 whitespace-nowrap">
                          {format(new Date(log.createdAt), 'MMM d, yyyy HH:mm:ss')}
                        </td>
                        <td className="px-5 py-3">
                          <Badge variant={ACTION_BADGE[log.actionType] ?? 'gray'}>
                            {log.actionType.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-xs text-gray-600">
                          <span className="font-medium text-gray-800">{log.entityType}</span>
                          <span className="ml-1 font-mono text-gray-400">{log.entityId.slice(0, 8)}</span>
                        </td>
                        <td className="px-5 py-3 text-xs text-gray-600 max-w-md truncate" title={getAuditSummary(log)}>
                          {getAuditSummary(log)}
                        </td>
                        <td className="px-5 py-3 text-xs text-gray-600 whitespace-nowrap" title={log.performedByEmail ?? undefined}>
                          {log.performedByEmail ?? '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {auditResult.data && auditResult.data.total > PAGE_SIZE && (
            <div className="flex items-center justify-between text-sm text-gray-500">
              <span>
                {auditOffset + 1}–{Math.min(auditOffset + PAGE_SIZE, auditResult.data.total)} of {auditResult.data.total}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={auditOffset === 0}
                  onClick={() => setAuditOffset((o) => Math.max(0, o - PAGE_SIZE))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={auditOffset + PAGE_SIZE >= auditResult.data.total}
                  onClick={() => setAuditOffset((o) => o + PAGE_SIZE)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Ledger tab ── */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <div className="w-52">
              <Select
                value={ledgerType}
                onChange={(e) => handleLedgerFilter(() => setLedgerType(e.target.value as LedgerType | ''))}
              >
                <option value="">All types</option>
                {LEDGER_TYPES.map((t) => (
                  <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                ))}
              </Select>
            </div>
            <div className="w-32">
              <Select
                value={direction}
                onChange={(e) => handleLedgerFilter(() => setDirection(e.target.value as LedgerDirection | ''))}
              >
                <option value="">All directions</option>
                {LEDGER_DIRECTIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </div>
            <div className="w-44">
              <Input
                placeholder="Performed by (email)"
                value={ledgerBy}
                onChange={(e) => handleLedgerFilter(() => setLedgerBy(e.target.value))}
              />
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={ledgerFrom}
                onChange={(e) => handleLedgerFilter(() => setLedgerFrom(e.target.value))}
                className="w-36"
              />
              <span className="text-xs text-gray-400">to</span>
              <Input
                type="date"
                value={ledgerTo}
                onChange={(e) => handleLedgerFilter(() => setLedgerTo(e.target.value))}
                className="w-36"
              />
            </div>
            {(ledgerType || direction || ledgerBy || ledgerFrom || ledgerTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setLedgerType(''); setDirection(''); setLedgerBy(''); setLedgerFrom(''); setLedgerTo(''); setLedgerOffset(0); }}
              >
                Clear
              </Button>
            )}
          </div>

          {/* Error */}
          {ledgerResult.error && <ErrorMessage error={ledgerResult.error} />}

          {/* Table */}
          {ledgerResult.isLoading ? (
            <PageSpinner />
          ) : (
            <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Time</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Type</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Direction</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Amount</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Description</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Performed by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {!ledgerResult.data?.records.length ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                        No ledger entries found
                      </td>
                    </tr>
                  ) : (
                    ledgerResult.data.records.map((entry) => (
                      <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-5 py-3 text-xs text-gray-400 whitespace-nowrap">
                          {format(new Date(entry.createdAt), 'MMM d, yyyy HH:mm:ss')}
                        </td>
                        <td className="px-5 py-3">
                          <span className="text-xs font-medium text-gray-700">
                            {entry.type.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <Badge variant={DIRECTION_BADGE[entry.direction]}>
                            {entry.direction}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-gray-800 whitespace-nowrap">
                          ₹{Number(entry.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-3 text-xs text-gray-600 max-w-xs truncate">
                          {entry.description}
                        </td>
                        <td className="px-5 py-3 text-xs font-mono text-gray-500">
                          {entry.performedBy}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {ledgerResult.data && ledgerResult.data.total > PAGE_SIZE && (
            <div className="flex items-center justify-between text-sm text-gray-500">
              <span>
                {ledgerOffset + 1}–{Math.min(ledgerOffset + PAGE_SIZE, ledgerResult.data.total)} of {ledgerResult.data.total}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ledgerOffset === 0}
                  onClick={() => setLedgerOffset((o) => Math.max(0, o - PAGE_SIZE))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ledgerOffset + PAGE_SIZE >= ledgerResult.data.total}
                  onClick={() => setLedgerOffset((o) => o + PAGE_SIZE)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
