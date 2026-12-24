'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useTables, useCreateTable, useUpdateTable, useDeleteTable } from '@/hooks/useTables';
import { useOrders } from '@/hooks/useOrders';
import { usePermissions } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ApiResponseError } from '@/lib/api';
import type { Table } from '@/lib/types';

export default function TablesPage() {
  const { restaurantId } = useRestaurantContext();
  const perms = usePermissions();

  const { data: tables = [], isLoading, error } = useTables(restaurantId);
  const createTable = useCreateTable(restaurantId);
  const updateTable = useUpdateTable(restaurantId);
  const deleteTable = useDeleteTable(restaurantId);

  // We fetch ALL active unpaid orders to determine if a table is "Occupied"
  const { data: unpaidData, isLoading: ordersLoading } = useOrders(restaurantId, {
    paymentStatus: 'unpaid',
    limit: 100,
  });

  const activeOrders = (unpaidData?.orders ?? []).filter(o => o.status !== 'cancelled' && o.status !== 'delivered');
  const occupiedTableNumbers = new Set(activeOrders.map(o => o.tableNumber));

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<Table | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('2');
  const [isOwnerTable, setIsOwnerTable] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const openCreateModal = () => {
    setEditingTable(null);
    setName('');
    setCapacity('2');
    setIsOwnerTable(false);
    setIsModalOpen(true);
  };

  const openEditModal = (t: Table) => {
    setEditingTable(t);
    setName(t.name);
    setCapacity(t.capacity.toString());
    setIsOwnerTable(t.isOwnerTable);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSaving(true);
    try {
      const capInt = parseInt(capacity, 10) || 2;
      if (editingTable) {
        await updateTable.mutateAsync({
          tableId: editingTable.id,
          name: name.trim(),
          capacity: capInt,
          isOwnerTable,
        });
        toast.success('Table updated');
      } else {
        await createTable.mutateAsync({ name: name.trim(), capacity: capInt, isOwnerTable });
        toast.success('Table created');
      }
      setIsModalOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to save table');
    } finally {
      setIsSaving(false);
    }
  };


  const handleDelete = async (t: Table) => {
    if (!confirm(`Are you sure you want to delete Table ${t.name}?`)) return;
    try {
      await deleteTable.mutateAsync(t.id);
      toast.success('Table deleted');
    } catch (err) {
      toast.error(err instanceof ApiResponseError ? err.message : 'Failed to delete table');
    }
  };

  if (!perms.canManageTables) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="text-center">
          <p className="text-4xl mb-3">🔒</p>
          <p className="text-lg font-semibold text-gray-700">Access Restricted</p>
          <p className="text-sm text-gray-400 mt-1">You do not have permission to manage tables.</p>
        </div>
      </div>
    );
  }

  if (isLoading || ordersLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manage Tables</h1>
          <p className="text-sm text-gray-500">Configure your restaurant floor plan and table capacities.</p>
        </div>
        <Button onClick={openCreateModal}>+ Add Table</Button>
      </div>

      {error ? (
        <ErrorMessage error={error} />
      ) : tables.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 py-24 text-center">
          <p className="text-4xl mb-3">🍽️</p>
          <p className="text-base font-medium text-gray-400">No tables configured</p>
          <p className="mt-1 text-sm text-gray-400">Add some tables to start taking orders from them.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tables.map((m: Table) => {
            const isOccupied = m.isActive && occupiedTableNumbers.has(m.name);

            return (
              <div key={m.id} className={`bg-white rounded-xl border shadow-sm flex flex-col overflow-hidden transition-all ${!m.isActive ? 'opacity-60' : ''}`}>
                <div className={`px-4 py-3 border-b flex justify-between items-center ${isOccupied ? 'bg-amber-50' : m.isActive ? 'bg-emerald-50' : 'bg-gray-50'}`}>
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">Table {m.name}</h3>
                    <p className="text-xs text-gray-500">{m.capacity} people</p>
                    {m.isOwnerTable && (
                      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-purple-700">Owner table · 100% bill discount</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${isOccupied ? 'bg-amber-200 text-amber-800' : m.isActive ? 'bg-emerald-200 text-emerald-800' : 'bg-gray-200 text-gray-600'}`}>
                      {isOccupied ? 'Occupied' : m.isActive ? 'Open' : 'Closed'}
                    </span>
                  </div>
                </div>
                
                <div className="px-4 py-3 flex gap-2 bg-gray-50">
                  <button
                    onClick={() => openEditModal(m)}
                    className="flex-1 rounded-md border border-gray-200 py-1.5 text-xs font-medium text-gray-600 bg-white hover:bg-gray-100"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(m)}
                    className="flex-1 rounded-md border border-red-200 py-1.5 text-xs font-medium text-red-600 bg-white hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingTable ? 'Edit Table' : 'Add New Table'}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Table Name / Number"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. 12, Window-1, VIP"
            required
            autoFocus
          />
          <Input
            label="Seating Capacity"
            type="number"
            min="1"
            max="100"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            required
          />
          <label className="flex items-start gap-2 rounded-lg border border-purple-100 bg-purple-50 p-3 text-sm text-purple-900">
            <input
              type="checkbox"
              checked={isOwnerTable}
              onChange={(e) => setIsOwnerTable(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <span className="block font-medium">Owner table</span>
              <span className="block text-xs text-purple-700">
                Bills for this table are fully discounted and settled at ₹0. Inventory is still deducted as usual.
              </span>
            </span>
          </label>
          <div className="pt-2 flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" loading={isSaving}>
              {editingTable ? 'Save Changes' : 'Create Table'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}