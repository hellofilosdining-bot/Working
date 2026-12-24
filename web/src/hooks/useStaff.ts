'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, patch, post, rPath } from '@/lib/api';
import type { Staff } from '@/lib/types';
import type { StaffRole } from '@/lib/types';

export interface CreateStaffPayload {
  name: string;
  email: string;
  role: StaffRole;
  joiningDate: string;
  baseSalary: number;
  salaryDueDay: number;
}

export interface UpdateStaffPayload {
  name?: string;
  email?: string;
  role?: StaffRole;
  joiningDate?: string;
  baseSalary?: number;
  salaryDueDay?: number;
}

export function useStaffList(restaurantId: string, isActive?: boolean) {
  const qs = new URLSearchParams();
  if (isActive !== undefined) qs.set('isActive', String(isActive));

  return useQuery<Staff[]>({
    queryKey: ['staff', restaurantId, { isActive }],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/staff?${qs}`), { signal }),
    enabled: !!restaurantId,
  });
}

export function useStaffMember(restaurantId: string, staffId: string) {
  return useQuery<Staff>({
    queryKey: ['staff', restaurantId, staffId],
    queryFn: ({ signal }) => get(rPath(restaurantId, `/staff/${staffId}`), { signal }),
    enabled: !!restaurantId && !!staffId,
  });
}

export function useCreateStaff(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateStaffPayload) =>
      post<Staff>(rPath(restaurantId, '/staff'), payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff', restaurantId] });
    },
  });
}

export function useUpdateStaff(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ staffId, ...payload }: { staffId: string } & UpdateStaffPayload) =>
      patch<Staff>(rPath(restaurantId, `/staff/${staffId}`), payload),
    onSuccess: (_, { staffId }) => {
      qc.invalidateQueries({ queryKey: ['staff', restaurantId] });
      qc.invalidateQueries({ queryKey: ['staff', restaurantId, staffId] });
    },
  });
}

export function useDeactivateStaff(restaurantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (staffId: string) =>
      patch<Staff>(rPath(restaurantId, `/staff/${staffId}/deactivate`), {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff', restaurantId] });
    },
  });
}
