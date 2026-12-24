'use client';
import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useAddUser, type AddMemberResult } from '@/hooks/useUsers';
import type { UserRole } from '@/lib/types';

const ROLES: { value: UserRole; label: string; description: string }[] = [
  { value: 'manager',  label: 'Manager',  description: 'Orders, inventory, menu, staff' },
  { value: 'waiter',   label: 'Waiter',   description: 'Create orders, generate bills, view menu' },
  { value: 'kitchen',  label: 'Kitchen',  description: 'View orders, update status, process stock' },
];

interface Props {
  restaurantId: string;
  open: boolean;
  onClose: () => void;
}

export function AddUserModal({ restaurantId, open, onClose }: Props) {
  const [email, setEmail] = useState('');
  const [name, setName]   = useState('');
  const [role, setRole]   = useState<UserRole>('waiter');
  const [password, setPassword] = useState('');
  const [result, setResult] = useState<AddMemberResult | null>(null);
  const [copied, setCopied] = useState(false);

  const addUser = useAddUser(restaurantId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !name.trim()) {
      toast.error('Name and email are required');
      return;
    }
    try {
      const data = await addUser.mutateAsync({
        email: email.trim(),
        name: name.trim(),
        role,
        ...(password ? { password } : {}),
      });
      setResult(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add member');
    }
  };

  const handleCopy = () => {
    const sharePassword = password || result?.tempPassword;
    if (!result || !sharePassword) return;
    const text = `Login URL: ${window.location.origin}/login\nEmail: ${result.membership.user.email}\nPassword: ${sharePassword}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleClose = () => {
    setEmail(''); setName(''); setRole('waiter'); setPassword('');
    setResult(null); setCopied(false);
    onClose();
  };

  // ── Credentials screen shown after successful creation ───────────────────
  if (result) {
    const sharePassword = password || result.tempPassword;
    return (
      <Modal open={open} onClose={handleClose} title="Member Added" size="md">
        <div className="space-y-5">
          {(result.isNewAccount || result.passwordUpdated) && sharePassword ? (
            <>
              <div className={`rounded-lg border px-4 py-3 text-sm ${result.isNewAccount ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                <p className="font-semibold mb-1">{result.isNewAccount ? 'Account created successfully' : 'Account password updated'}</p>
                <p>Share these credentials with <strong>{result.membership.user.name}</strong>. They can sign in at the staff login page.</p>
                {!result.isNewAccount && (
                  <p className="mt-2 text-xs">This password applies to this account anywhere it is used, including other restaurants.</p>
                )}
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3 font-mono text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-sans text-xs uppercase tracking-wide">Login URL</span>
                  <Link href="/login" className="text-blue-700 underline">{typeof window !== 'undefined' ? window.location.origin : ''}/login</Link>
                </div>
                <div className="border-t border-gray-200" />
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-sans text-xs uppercase tracking-wide">Email</span>
                  <span className="text-gray-800">{result.membership.user.email}</span>
                </div>
                <div className="border-t border-gray-200" />
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-sans text-xs uppercase tracking-wide">Temp Password</span>
                  <span className="text-blue-700 font-bold tracking-widest">{sharePassword}</span>
                </div>
              </div>

              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
                This password will not be shown again in this screen. Copy it now.
              </div>

              <div className="flex justify-end gap-3">
                <Button variant="secondary" onClick={handleCopy}>
                  {copied ? '✓ Copied' : 'Copy Credentials'}
                </Button>
                <Button onClick={handleClose}>Done</Button>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">
                <p className="font-semibold mb-1">Member linked to existing account</p>
                <p><strong>{result.membership.user.name}</strong> already had an account and has been added as <strong>{result.membership.role}</strong>. They can sign in at <span className="font-mono">/login</span> with their existing credentials.</p>
              </div>
              <div className="flex justify-end">
                <Button onClick={handleClose}>Done</Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    );
  }

  // ── Add member form ───────────────────────────────────────────────────────
  return (
    <Modal open={open} onClose={handleClose} title="Add Team Member" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Jane Smith"
            autoFocus
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="jane@example.com"
          />
        </div>

        <Select
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
        >
          {ROLES.map((r) => (
            <option key={r.value} value={r.value}>{r.label} — {r.description}</option>
          ))}
        </Select>

        <p className="text-xs text-gray-400">
          A new account will be created automatically. If the email already has an account it will be linked instead.
        </p>

        <Input
          label="Password (optional)"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Leave blank to generate one"
        />
        <p className="text-xs text-amber-700">
          If this email already has an account, setting a password here changes that account&apos;s password everywhere it is used.
        </p>

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={handleClose}>Cancel</Button>
          <Button type="submit" loading={addUser.isPending}>Add Member</Button>
        </div>
      </form>
    </Modal>
  );
}
