import { config } from '../../config.js';

interface AdminUser {
  id: string;
  email: string;
}

function adminHeaders() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.SUPABASE_SERVICE_ROLE_KEY}`,
    'apikey': config.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export async function createAuthUser(
  email: string,
  password: string,
  name: string,
): Promise<AdminUser> {
  const res = await fetch(`${config.SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    }),
  });

  if (!res.ok) {
    const err = await res.json() as { msg?: string; message?: string };
    throw new Error(err.msg ?? err.message ?? 'Failed to create auth account');
  }

  return res.json() as Promise<AdminUser>;
}

export async function updateAuthUserPassword(userId: string, password: string): Promise<void> {
  const res = await fetch(`${config.SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify({ password }),
  });

  if (!res.ok) {
    const err = await res.json() as { msg?: string; message?: string };
    throw new Error(err.msg ?? err.message ?? 'Failed to update account password');
  }
}

export async function findAuthUserByEmail(email: string): Promise<AdminUser | null> {
  const res = await fetch(
    `${config.SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}&per_page=1`,
    { headers: adminHeaders() },
  );

  if (!res.ok) return null;

  const body = await res.json() as { users?: AdminUser[] };
  return body.users?.[0] ?? null;
}

export function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
