'use client';
import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useAuth } from '@/context/AuthContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useRestaurantUsers, useUpdateUserRole, useUpdateUserPassword, useRemoveUser } from '@/hooks/useUsers';
import { AddUserModal } from '@/components/users/AddUserModal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Input';
import { PageSpinner } from '@/components/ui/Spinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { UserRole, RestaurantMember } from '@/lib/types';
import { format } from 'date-fns';

const ROLE_VARIANTS: Record<UserRole, 'blue' | 'green' | 'yellow' | 'purple'> = {
  owner:   'blue',
  manager: 'green',
  waiter:  'yellow',
  kitchen: 'purple',
};

const ASSIGNABLE_ROLES: UserRole[] = ['manager', 'waiter', 'kitchen'];

export default function UsersPage() {
  const { restaurantId, role: myRole } = useRestaurantContext();
  const { user } = useAuth();
  const perms = usePermissions();
  const [addOpen, setAddOpen] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [passwordMember, setPasswordMember] = useState<RestaurantMember | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const { data: members = [], isLoading, error } = useRestaurantUsers(restaurantId);
  const updateRole = useUpdateUserRole(restaurantId);
  const updatePassword = useUpdateUserPassword(restaurantId);
  const removeUser = useRemoveUser(restaurantId);

  if (!perms.canViewUsers) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-gray-400">Access restricted. Managers and owners only.</p>
      </div>
    );
  }

  const handleRoleChange = async (member: RestaurantMember, newRole: UserRole) => {
    if (member.role === 'owner') { toast.error('Cannot change the owner role'); return; }
    try {
      await updateRole.mutateAsync({ userId: member.userId, role: newRole });
      toast.success(`${member.user.name} is now ${newRole}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Role update failed');
    }
  };

  const handleRemove = async (member: RestaurantMember) => {
    try {
      await removeUser.mutateAsync(member.userId);
      toast.success(`${member.user.name} removed`);
      setConfirmingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Remove failed');
      setConfirmingId(null);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordMember) return;
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    try {
      await updatePassword.mutateAsync({ userId: passwordMember.userId, password: newPassword });
      toast.success(`Password updated for ${passwordMember.user.name}`);
      setPasswordMember(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password update failed');
    }
  };

  if (isLoading) return <PageSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Team</h1>
          <p className="text-sm text-gray-500">{members.length} member{members.length !== 1 ? 's' : ''}</p>
          <p className="mt-1 text-xs text-gray-500">
            Share the staff login link:{' '}
            <Link href="/staff-login" className="font-medium text-blue-600 underline">
              /staff-login
            </Link>
          </p>
        </div>
        {perms.canManageUsers && (
          <Button onClick={() => setAddOpen(true)}>+ Add Member</Button>
        )}
      </div>

      {error && <ErrorMessage error={error} />}

      {/* Staff login info banner — visible to all so owners can share it */}
      <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
        <span className="text-lg">🔑</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-blue-900">Staff Login Page</p>
          <p className="text-xs text-blue-700">
            Share{' '}
            <Link
              href="/staff-login"
              className="font-mono font-semibold underline"
              target="_blank"
            >
              {typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001'}/staff-login
            </Link>{' '}
            with your team. Use &quot;Change password&quot; below to set each member&apos;s password.
          </p>
        </div>
      </div>

      {/* Role legend */}
      <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-gray-50 px-5 py-4">
        {([
          { role: 'owner',   desc: 'Full access + team management' },
          { role: 'manager', desc: 'Everything except adding/removing members' },
          { role: 'waiter',  desc: 'View menu, create & confirm orders' },
          { role: 'kitchen', desc: 'View & update order status, process & adjust stock' },
        ] as const).map((r) => (
          <div key={r.role} className="flex items-center gap-2">
            <Badge variant={ROLE_VARIANTS[r.role]}>{r.role}</Badge>
            <span className="text-xs text-gray-500">{r.desc}</span>
          </div>
        ))}
      </div>

      {/* Members table */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <table className="min-w-full divide-y divide-gray-100 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Member</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Role</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Added</th>
              {perms.canManageUsers && (
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {members.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-gray-400">
                  No team members yet. Add your first staff member.
                </td>
              </tr>
            ) : (
              members.map((member) => {
                const isMe = member.userId === user?.id;
                const isOwnerRow = member.role === 'owner';
                const canEdit = perms.canManageUsers && !isMe && !isOwnerRow;
                const isConfirming = confirmingId === member.id;

                return (
                  <tr key={member.id} className={isMe ? 'bg-blue-50' : ''}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-600">
                          {member.user.name?.[0]?.toUpperCase() ?? '?'}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {member.user.name}
                            {isMe && <span className="ml-2 text-xs text-blue-600">(you)</span>}
                          </p>
                          <p className="text-xs text-gray-400">{member.user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      {canEdit ? (
                        <Select
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value as UserRole)}
                          className="w-36 py-1 text-xs"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </Select>
                      ) : (
                        <Badge variant={ROLE_VARIANTS[member.role]}>{member.role}</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-400">
                      {format(new Date(member.createdAt), 'MMM d, yyyy')}
                    </td>
                    {perms.canManageUsers && (
                      <td className="px-5 py-3 text-right">
                        {canEdit && (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setPasswordMember(member)}
                            >
                              Change password
                            </Button>
                            {isConfirming ? (
                              <>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  loading={removeUser.isPending}
                                  onClick={() => handleRemove(member)}
                                >
                                  Confirm
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={removeUser.isPending}
                                  onClick={() => setConfirmingId(null)}
                                >
                                  Cancel
                                </Button>
                              </>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmingId(member.id)}
                                className="text-red-500 hover:text-red-700"
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AddUserModal restaurantId={restaurantId} open={addOpen} onClose={() => setAddOpen(false)} />
      {passwordMember && (
        <Modal
          open
          onClose={() => {
            if (updatePassword.isPending) return;
            setPasswordMember(null);
            setNewPassword('');
            setConfirmPassword('');
          }}
          title={`Change password — ${passwordMember.user.name}`}
        >
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <p className="text-sm text-amber-700">
              This changes the account password everywhere it is used, including other restaurants.
            </p>
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={updatePassword.isPending}
                onClick={() => {
                  setPasswordMember(null);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={updatePassword.isPending}>Update password</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}