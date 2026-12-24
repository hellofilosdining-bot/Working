'use client';
import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useStaffList, useCreateStaff, useDeactivateStaff, useUpdateStaff } from '@/hooks/useStaff';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { Staff, StaffRole } from '@/lib/types';

const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  kitchen_staff:          'Kitchen Staff',
  management_staff:       'Management',
  customer_service_staff: 'Customer Service',
  security_personnel:     'Security',
  cleaning_staff:         'Cleaning',
};

const STAFF_ROLES = Object.keys(STAFF_ROLE_LABELS) as StaffRole[];

interface AddStaffForm {
  name: string;
  email: string;
  role: StaffRole;
  joiningDate: string;
  baseSalary: string;
  salaryDueDay: string;
}

const EMPTY_FORM: AddStaffForm = {
  name: '',
  email: '',
  role: 'kitchen_staff',
  joiningDate: format(new Date(), 'yyyy-MM-dd'),
  baseSalary: '',
  salaryDueDay: '1',
};

interface EditStaffModalProps {
  staff: Staff;
  onClose: () => void;
  restaurantId: string;
}

function EditStaffModal({ staff, onClose, restaurantId }: EditStaffModalProps) {
  const [form, setForm] = useState({
    name: staff.name,
    role: staff.role as StaffRole,
    baseSalary: staff.baseSalary,
    salaryDueDay: String(staff.salaryDueDay),
  });
  const update = useUpdateStaff(restaurantId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await update.mutateAsync({
        staffId: staff.id,
        name: form.name,
        role: form.role,
        baseSalary: parseFloat(form.baseSalary),
        salaryDueDay: parseInt(form.salaryDueDay, 10),
      });
      toast.success('Staff updated');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <Modal open onClose={onClose} title={`Edit — ${staff.name}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Name"
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          required
        />
        <Select
          label="Role"
          value={form.role}
          onChange={(e) => setForm((p) => ({ ...p, role: e.target.value as StaffRole }))}
        >
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>{STAFF_ROLE_LABELS[r]}</option>
          ))}
        </Select>
        <Input
          label="Base Salary"
          type="number"
          min="0"
          step="0.01"
          value={form.baseSalary}
          onChange={(e) => setForm((p) => ({ ...p, baseSalary: e.target.value }))}
          required
        />
        <Input
          label="Salary Due Day (1–31)"
          type="number"
          min="1"
          max="31"
          value={form.salaryDueDay}
          onChange={(e) => setForm((p) => ({ ...p, salaryDueDay: e.target.value }))}
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={update.isPending}>Save Changes</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function StaffPage() {
  const { restaurantId } = useRestaurantContext();
  const perms = usePermissions();
  const [showInactive, setShowInactive] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<Staff | null>(null);
  const [form, setForm] = useState<AddStaffForm>(EMPTY_FORM);

  const { data: staff = [], isLoading, error } = useStaffList(
    restaurantId,
    showInactive ? undefined : true,
  );
  const createStaff = useCreateStaff(restaurantId);
  const deactivate  = useDeactivateStaff(restaurantId);

  if (!perms.canViewStaff) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-gray-400">Access restricted.</p>
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createStaff.mutateAsync({
        name:         form.name,
        email:        form.email,
        role:         form.role,
        joiningDate:  form.joiningDate,
        baseSalary:   parseFloat(form.baseSalary),
        salaryDueDay: parseInt(form.salaryDueDay, 10),
      });
      toast.success(`${form.name} added`);
      setAddOpen(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add staff');
    }
  };

  const handleDeactivate = async (s: Staff) => {
    try {
      await deactivate.mutateAsync(s.id);
      toast.success(`${s.name} deactivated`);
      setConfirmDeactivate(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Deactivation failed');
      setConfirmDeactivate(null);
    }
  };

  if (isLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Staff</h1>
          <p className="text-sm text-gray-500">{staff.length} member{staff.length !== 1 ? 's' : ''}</p>
          <p className="mt-1 text-xs text-gray-500">
            Staff sign in at <Link href="/login" className="text-blue-600 underline">/login</Link>.
            {perms.canManageUsers && <> Set up login accounts on the <Link href="/users" className="text-blue-600 underline">Team page</Link>.</>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded"
            />
            Show inactive
          </label>
          {perms.canManageStaff && (
            <Button onClick={() => setAddOpen(true)}>+ Add Staff</Button>
          )}
        </div>
      </div>

      {error && <ErrorMessage error={error} />}

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <table className="min-w-full divide-y divide-gray-100 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Name</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Role</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Base Salary</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Due Day</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Joined</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Status</th>
              {perms.canManageStaff && (
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {staff.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                  No staff members found.
                </td>
              </tr>
            ) : (
              staff.map((s) => (
                <tr key={s.id} className={!s.isActive ? 'opacity-50' : ''}>
                  <td className="px-5 py-3">
                    <div>
                      <p className="font-medium text-gray-900">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.email}</p>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-gray-600">{STAFF_ROLE_LABELS[s.role]}</td>
                  <td className="px-5 py-3 font-medium text-gray-900">
                    {parseFloat(s.baseSalary).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-5 py-3 text-gray-600">{s.salaryDueDay}</td>
                  <td className="px-5 py-3 text-gray-400 text-xs">
                    {format(new Date(s.joiningDate), 'MMM d, yyyy')}
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant={s.isActive ? 'green' : 'gray'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  {perms.canManageStaff && (
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingStaff(s)}
                        >
                          Edit
                        </Button>
                        {s.isActive && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-500 hover:text-red-700"
                            onClick={() => setConfirmDeactivate(s)}
                          >
                            Deactivate
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Staff Modal */}
      <Modal open={addOpen} onClose={() => { setAddOpen(false); setForm(EMPTY_FORM); }} title="Add Staff Member">
        <form onSubmit={handleAdd} className="space-y-4">
          <Input
            label="Full Name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="John Doe"
            required
          />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="john@example.com"
            required
          />
          <Select
            label="Role"
            value={form.role}
            onChange={(e) => setForm((p) => ({ ...p, role: e.target.value as StaffRole }))}
          >
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>{STAFF_ROLE_LABELS[r]}</option>
            ))}
          </Select>
          <Input
            label="Joining Date"
            type="date"
            value={form.joiningDate}
            onChange={(e) => setForm((p) => ({ ...p, joiningDate: e.target.value }))}
            required
          />
          <Input
            label="Base Salary"
            type="number"
            min="0"
            step="0.01"
            value={form.baseSalary}
            onChange={(e) => setForm((p) => ({ ...p, baseSalary: e.target.value }))}
            placeholder="30000"
            required
          />
          <Input
            label="Salary Due Day (1–31)"
            type="number"
            min="1"
            max="31"
            value={form.salaryDueDay}
            onChange={(e) => setForm((p) => ({ ...p, salaryDueDay: e.target.value }))}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => { setAddOpen(false); setForm(EMPTY_FORM); }}>
              Cancel
            </Button>
            <Button type="submit" loading={createStaff.isPending}>Add Staff</Button>
          </div>
        </form>
      </Modal>

      {/* Deactivate Confirm */}
      {confirmDeactivate && (
        <Modal open onClose={() => setConfirmDeactivate(null)} title="Deactivate Staff">
          <p className="text-sm text-gray-600 mb-4">
            Are you sure you want to deactivate <strong>{confirmDeactivate.name}</strong>? They will no longer appear
            in active staff lists, but their salary records will be preserved.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDeactivate(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={deactivate.isPending}
              onClick={() => handleDeactivate(confirmDeactivate)}
            >
              Deactivate
            </Button>
          </div>
        </Modal>
      )}

      {/* Edit Modal */}
      {editingStaff && (
        <EditStaffModal
          staff={editingStaff}
          onClose={() => setEditingStaff(null)}
          restaurantId={restaurantId}
        />
      )}
    </div>
  );
}