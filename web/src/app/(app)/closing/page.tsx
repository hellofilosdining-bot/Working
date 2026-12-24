'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useInventoryItems, useNetInventory } from '@/hooks/useInventory';
import {
  useCreateClosing,
  useVarianceHistory,
  useExpectedRevenue,
  useClosingSessions,
} from '@/hooks/useClosing';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Pagination } from '@/components/ui/Table';

const VARIANCE_THRESHOLD = 5; // percent — note required above this
const HISTORY_LIMIT      = 30;
const SESSIONS_LIMIT     = 10;

export default function ClosingPage() {
  const { restaurantId, role } = useRestaurantContext();
  const isKitchen = role === 'kitchen';
  const canViewFinancialClosing = role === 'owner' || role === 'manager';
  const today = format(new Date(), 'yyyy-MM-dd');

  // Form state
  const [closingDate, setClosingDate] = useState(today);
  const [actuals, setActuals]         = useState<Record<string, string>>({});
  const [notes, setNotes]             = useState<Record<string, string>>({});
  const [actualCash, setActualCash]   = useState('');
  const [actualOnline, setActualOnline] = useState('');
  const [cashNote, setCashNote]       = useState('');
  const [submitting, setSubmitting]   = useState(false);

  // History state
  const [activeHistory, setActiveHistory] = useState<'sessions' | 'items'>('sessions');
  const [historyOffset, setHistoryOffset] = useState(0);
  const [onlyVariance, setOnlyVariance]   = useState(false);
  const [sessionsOffset, setSessionsOffset] = useState(0);

  const { data: items = [], isLoading: itemsLoading } = useInventoryItems(restaurantId);
  const { data: netInventory = [] }                   = useNetInventory(restaurantId);
  const { data: revenueData }                         =
    useExpectedRevenue(restaurantId, closingDate, canViewFinancialClosing);
  const { data: history, isLoading: historyLoading, error: historyError } =
    useVarianceHistory(restaurantId, { onlyWithVariance: onlyVariance, limit: HISTORY_LIMIT, offset: historyOffset });
  const { data: sessions, isLoading: sessionsLoading } =
    useClosingSessions(
      restaurantId,
      { limit: SESSIONS_LIMIT, offset: sessionsOffset },
      canViewFinancialClosing,
    );

  const createClosing = useCreateClosing(restaurantId);
  const stockMap = new Map(netInventory.map((n) => [n.itemId, n]));

  // ── Per-item computed values ────────────────────────────────────────────────
  const itemRows = items.map((item) => {
    const stock      = stockMap.get(item.id);
    const expected   = stock ? parseFloat(stock.quantityAvailable) : 0;
    const rawActual  = actuals[item.id];
    const actual     = rawActual !== undefined && rawActual !== '' ? parseFloat(rawActual) : NaN;
    const variance   = !isNaN(actual) ? actual - expected : NaN;
    const variancePct =
      !isNaN(variance) && expected > 0 ? (Math.abs(variance) / expected) * 100 : 0;
    const isHighVariance = !isNaN(variance) && expected > 0 && variancePct > VARIANCE_THRESHOLD;
    const note       = notes[item.id] ?? '';
    const needsNote  = isHighVariance && !note.trim();
    return { item, expected, actual, variance, variancePct, isHighVariance, note, needsNote };
  });

  const filledRows          = itemRows.filter((r) => !isNaN(r.actual));
  const totalInventoryVar   = filledRows.reduce((sum, r) => sum + r.variance, 0);
  const itemsWithVariance   = filledRows.filter((r) => r.variance !== 0).length;

  // ── Cash reconciliation computed values ────────────────────────────────────
  const expectedRevenue  = revenueData?.expectedRevenue ?? 0;
  const parsedCash       = actualCash !== '' ? parseFloat(actualCash) : NaN;
  const parsedOnline     = actualOnline !== '' ? parseFloat(actualOnline) : 0;
  const totalActual      = !isNaN(parsedCash) ? parsedCash + parsedOnline : NaN;
  const cashVariance     = !isNaN(totalActual) ? totalActual - expectedRevenue : NaN;
  const cashVariancePct  =
    !isNaN(cashVariance) && expectedRevenue > 0
      ? (Math.abs(cashVariance) / expectedRevenue) * 100
      : 0;
  const isHighCashVar    = !isNaN(cashVariance) && expectedRevenue > 0 && cashVariancePct > VARIANCE_THRESHOLD;
  const cashNeedsNote    = isHighCashVar && !cashNote.trim();

  // ── Submit ──────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const lines = filledRows.map((r) => ({
      itemId:        r.item.id,
      actualQuantity: r.actual,
      varianceNote:  r.note || undefined,
    }));

    if (lines.length === 0) { toast.error('Enter at least one actual quantity'); return; }
    if (!isKitchen && isNaN(parsedCash)) {
      toast.error('Actual Cash in Drawer is required');
      return;
    }

    const missingNotes = itemRows.filter((r) => r.needsNote).map((r) => r.item.name);
    if (missingNotes.length > 0) {
      toast.error(`Note required for >${VARIANCE_THRESHOLD}% variance: ${missingNotes.join(', ')}`);
      return;
    }
    if (!isKitchen && cashNeedsNote) {
      toast.error(`Cash variance note required (>${VARIANCE_THRESHOLD}%)`);
      return;
    }

    setSubmitting(true);
    try {
      await createClosing.mutateAsync({
        closingDate,
        items: lines,
        ...(!isKitchen && {
          actualCash: parsedCash,
          actualOnlinePayments: parsedOnline || undefined,
          cashVarianceNote: cashNote || undefined,
        }),
      });
      toast.success(
        isKitchen
          ? `Inventory closing for ${closingDate} submitted`
          : `Closing for ${closingDate} submitted — inventory reconciled`,
      );
      setActuals({});
      setNotes({});
      if (!isKitchen) {
        setActualCash('');
        setActualOnline('');
        setCashNote('');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Closing failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (itemsLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-900">Daily Closing</h1>
        <p className="text-sm text-gray-500">
          {isKitchen
            ? 'Enter physical inventory counts — inventory is set to actual values on submit'
            : 'Reconcile physical inventory counts and cash — inventory is set to actual values on submit'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Date picker */}
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Closing Date</label>
          <Input
            type="date"
            value={closingDate}
            max={today}
            onChange={(e) => {
              setClosingDate(e.target.value);
              setActuals({});
              setNotes({});
            }}
            className="w-44"
          />
        </div>

        {/* ── SECTION 1: Inventory Reconciliation ──────────────────────────── */}
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">Inventory Reconciliation</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Enter physical counts. Inventory will be set to actual values on submit.
              Items with &gt;{VARIANCE_THRESHOLD}% variance require a note.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Item</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Unit</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Expected</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Actual</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Variance</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Var%</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 min-w-[160px]">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                      No inventory items found
                    </td>
                  </tr>
                ) : (
                  itemRows.map(({ item, expected, actual, variance, variancePct, isHighVariance, note, needsNote }) => (
                    <tr key={item.id} className={isHighVariance ? 'bg-amber-50' : ''}>
                      <td className="px-4 py-2.5 font-medium text-gray-900">{item.name}</td>
                      <td className="px-4 py-2.5 text-gray-500">{item.unit}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-gray-700">{expected.toFixed(4)}</td>
                      <td className="px-4 py-2.5">
                        <Input
                          type="number"
                          min="0"
                          step="0.0001"
                          placeholder="—"
                          value={actuals[item.id] ?? ''}
                          onChange={(e) =>
                            setActuals((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-28 mx-auto text-center"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">
                        {!isNaN(variance) ? (
                          <span
                            className={
                              variance < 0
                                ? 'text-red-600'
                                : variance > 0
                                ? 'text-green-600'
                                : 'text-gray-400'
                            }
                          >
                            {variance > 0 ? '+' : ''}
                            {variance.toFixed(4)}
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {!isNaN(variance) && expected > 0 ? (
                          <span
                            className={
                              isHighVariance ? 'text-amber-700 font-semibold' : 'text-gray-500'
                            }
                          >
                            {variancePct.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          placeholder={needsNote ? 'Required' : 'Optional'}
                          value={note}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className={`w-full text-sm border rounded px-2 py-1 focus:outline-none focus:ring-1 ${
                            needsNote
                              ? 'border-red-400 bg-red-50 focus:ring-red-400'
                              : 'border-gray-200 focus:ring-blue-300'
                          }`}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Inventory summary bar */}
          {filledRows.length > 0 && (
            <div className="border-t border-gray-100 px-5 py-3 bg-gray-50 flex flex-wrap items-center gap-6 text-sm">
              <span className="text-gray-500">
                Counted:{' '}
                <span className="font-medium text-gray-900">{filledRows.length}</span>
              </span>
              <span className="text-gray-500">
                With variance:{' '}
                <span className="font-medium text-gray-900">{itemsWithVariance}</span>
              </span>
              <span className="text-gray-500">
                Net variance:{' '}
                <span
                  className={`font-mono font-semibold ${
                    totalInventoryVar < 0
                      ? 'text-red-600'
                      : totalInventoryVar > 0
                      ? 'text-green-600'
                      : 'text-gray-900'
                  }`}
                >
                  {totalInventoryVar > 0 ? '+' : ''}
                  {totalInventoryVar.toFixed(4)}
                </span>
              </span>
            </div>
          )}
        </div>

        {canViewFinancialClosing && (
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">Cash Reconciliation</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Compare system revenue with physically collected cash.
              Variance &gt;{VARIANCE_THRESHOLD}% requires a note.
            </p>
          </div>

          <div className="p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-5 max-w-2xl">
              {/* Expected */}
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Expected Revenue</p>
                <p className="font-mono font-semibold text-gray-900 text-lg">
                  {revenueData ? (
                    <>
                      ₹{expectedRevenue.toFixed(2)}
                      <span className="ml-2 text-xs text-gray-400 font-normal">
                        ({revenueData.orderCount} paid order
                        {revenueData.orderCount !== 1 ? 's' : ''})
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </p>
              </div>

              <div /> {/* spacer */}

              {/* Actual cash */}
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  Actual Cash in Drawer
                </label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className="w-44"
                />
              </div>

              {/* Online payments */}
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  Online / Card Payments (optional)
                </label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={actualOnline}
                  onChange={(e) => setActualOnline(e.target.value)}
                  className="w-44"
                />
              </div>

              {/* Computed variance */}
              {!isNaN(totalActual) && (
                <>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Total Actual</p>
                    <p className="font-mono font-semibold text-gray-900">
                      ₹{totalActual.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Cash Variance</p>
                    <p
                      className={`font-mono font-semibold ${
                        cashVariance < 0
                          ? 'text-red-600'
                          : cashVariance > 0
                          ? 'text-green-600'
                          : 'text-gray-500'
                      }`}
                    >
                      {cashVariance > 0 ? '+' : ''}₹{cashVariance.toFixed(2)}
                      {expectedRevenue > 0 && (
                        <span
                          className={`ml-2 text-sm font-normal ${
                            isHighCashVar ? 'text-amber-700 font-semibold' : 'text-gray-400'
                          }`}
                        >
                          ({cashVariancePct.toFixed(1)}%)
                        </span>
                      )}
                    </p>
                  </div>
                </>
              )}

              {/* Cash note */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  Cash Variance Note{isHighCashVar ? ' (required)' : ' (optional)'}
                </label>
                <input
                  type="text"
                  placeholder={cashNeedsNote ? 'Required — explain the cash variance' : 'Optional'}
                  value={cashNote}
                  onChange={(e) => setCashNote(e.target.value)}
                  className={`w-full sm:max-w-lg text-sm border rounded px-3 py-2 focus:outline-none focus:ring-1 ${
                    cashNeedsNote
                      ? 'border-red-400 bg-red-50 focus:ring-red-400'
                      : 'border-gray-200 focus:ring-blue-300'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Submit */}
        <div className="flex justify-end">
          <Button type="submit" loading={submitting} className="px-8">
            {isKitchen ? 'Submit Inventory Closing' : 'Submit Closing & Reconcile Inventory'}
          </Button>
        </div>
      </form>

      {/* ── Closing History ──────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4 flex flex-wrap items-center gap-4">
          <h2 className="font-semibold text-gray-900">Closing History</h2>
          <div className="flex gap-1 text-sm">
            {(isKitchen ? (['items'] as const) : (['sessions', 'items'] as const)).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveHistory(tab)}
                className={`rounded-md px-3 py-1 transition-colors ${
                  activeHistory === tab
                    ? 'bg-blue-100 text-blue-700 font-medium'
                    : 'text-gray-500 hover:bg-gray-100'
                }`}
              >
                {tab === 'sessions' ? 'Sessions' : 'Item Details'}
              </button>
            ))}
          </div>
          {(isKitchen || activeHistory === 'items') && (
            <label className="ml-auto flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyVariance}
                onChange={(e) => {
                  setOnlyVariance(e.target.checked);
                  setHistoryOffset(0);
                }}
                className="rounded border-gray-300"
              />
              Only show variances
            </label>
          )}
        </div>

        {/* Sessions tab */}
        {!isKitchen && activeHistory === 'sessions' && (
          <>
            {sessionsLoading ? (
              <div className="py-8 text-center">
                <PageSpinner />
              </div>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Date</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Expected Revenue</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Actual Collected</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Cash Variance</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Items</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {(sessions?.sessions ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-gray-400">
                        No closing sessions yet
                      </td>
                    </tr>
                  ) : (
                    (sessions?.sessions ?? []).map((s) => {
                      const cashVar    = parseFloat(s.cashVariance);
                      const cashVarPct = parseFloat(s.cashVariancePercent);
                      const collected  = parseFloat(s.actualCash) + parseFloat(s.actualOnlinePayments);
                      const isLarge    = Math.abs(cashVarPct) > VARIANCE_THRESHOLD;
                      return (
                        <tr key={s.id} className={isLarge ? 'bg-amber-50' : ''}>
                          <td className="px-5 py-3 font-medium text-gray-900">
                            {format(new Date(s.closingDate), 'MMM d, yyyy')}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-gray-700">
                            ₹{parseFloat(s.expectedRevenue).toFixed(2)}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-gray-700">
                            ₹{collected.toFixed(2)}
                          </td>
                          <td className="px-5 py-3 text-right font-mono font-semibold">
                            <span
                              className={
                                cashVar < 0
                                  ? 'text-red-600'
                                  : cashVar > 0
                                  ? 'text-green-600'
                                  : 'text-gray-400'
                              }
                            >
                              {cashVar > 0 ? '+' : ''}₹{cashVar.toFixed(2)}
                            </span>
                            {Math.abs(cashVarPct) > 0.01 && (
                              <span
                                className={`ml-1 text-xs ${
                                  isLarge ? 'text-amber-600 font-medium' : 'text-gray-400'
                                }`}
                              >
                                ({cashVarPct.toFixed(1)}%)
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right text-gray-500">
                            {s.dailyClosings.length}
                          </td>
                          <td className="px-5 py-3 text-xs text-gray-500">
                            {s.cashVarianceNote || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
            <div className="px-5">
              <Pagination
                total={sessions?.total ?? 0}
                limit={SESSIONS_LIMIT}
                offset={sessionsOffset}
                onChange={setSessionsOffset}
              />
            </div>
          </>
        )}

        {/* Item details tab */}
        {(isKitchen || activeHistory === 'items') && (
          <>
            {historyError && (
              <div className="px-5 py-3">
                <ErrorMessage error={historyError} />
              </div>
            )}
            {historyLoading ? (
              <div className="py-8 text-center">
                <PageSpinner />
              </div>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Date</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Item</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Expected</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Actual</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Variance</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Var%</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {(history?.records ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                        No closing records yet
                      </td>
                    </tr>
                  ) : (
                    (history?.records ?? []).map((r) => {
                      const variance    = parseFloat(r.varianceQuantity);
                      const variancePct = parseFloat(r.variancePercent ?? '0');
                      const isLarge     = variancePct > VARIANCE_THRESHOLD;
                      return (
                        <tr key={r.id} className={isLarge ? 'bg-amber-50' : ''}>
                          <td className="px-5 py-3 text-gray-700">
                            {format(new Date(r.closingDate), 'MMM d, yyyy')}
                          </td>
                          <td className="px-5 py-3 font-medium text-gray-900">
                            {r.item.name}{' '}
                            <span className="text-gray-400 text-xs">{r.item.unit}</span>
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-gray-700">
                            {parseFloat(r.expectedQuantity).toFixed(4)}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-gray-700">
                            {parseFloat(r.actualQuantity).toFixed(4)}
                          </td>
                          <td className="px-5 py-3 text-right font-mono font-semibold">
                            <span
                              className={
                                variance < 0
                                  ? 'text-red-600'
                                  : variance > 0
                                  ? 'text-green-600'
                                  : 'text-gray-400'
                              }
                            >
                              {variance > 0 ? '+' : ''}
                              {variance.toFixed(4)}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs">
                            {variancePct > 0.01 ? (
                              <span
                                className={
                                  isLarge ? 'text-amber-600 font-semibold' : 'text-gray-500'
                                }
                              >
                                {variancePct.toFixed(1)}%
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-5 py-3 text-xs text-gray-500">
                            {r.varianceNote || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
            <div className="px-5">
              <Pagination
                total={history?.total ?? 0}
                limit={HISTORY_LIMIT}
                offset={historyOffset}
                onChange={setHistoryOffset}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
