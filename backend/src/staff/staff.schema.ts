import { z } from 'zod';

export const STAFF_ROLES = [
  'kitchen_staff',
  'management_staff',
  'customer_service_staff',
  'security_personnel',
  'cleaning_staff',
] as const;

export const createStaffSchema = z.object({
  name:         z.string().min(1).max(100).trim(),
  email:        z.string().email().toLowerCase(),
  role:         z.enum(STAFF_ROLES),
  joiningDate:  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'joiningDate must be YYYY-MM-DD'),
  baseSalary:   z.number().positive().max(10_000_000),
  salaryDueDay: z.number().int().min(1).max(31),
});

export const updateStaffSchema = z.object({
  name:         z.string().min(1).max(100).trim().optional(),
  email:        z.string().email().toLowerCase().optional(),
  role:         z.enum(STAFF_ROLES).optional(),
  joiningDate:  z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  baseSalary:   z.number().positive().max(10_000_000).optional(),
  salaryDueDay: z.number().int().min(1).max(31).optional(),
});

export const listStaffQuerySchema = z.object({
  isActive: z.enum(['true', 'false']).optional(),
});

export const generateSalarySchema = z.object({
  salaryMonth: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, 'salaryMonth must be YYYY-MM'),
});

export const addAdjustmentSchema = z.object({
  type:   z.enum(['bonus', 'deduction']),
  amount: z.number().positive().max(1_000_000),
  reason: z.string().min(1).max(500).trim(),
});

export const markPaidSchema = z.object({
  feedback: z.string().max(1000).trim().optional(),
});

export const listSalaryQuerySchema = z.object({
  salaryMonth: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/).optional(),
  status:      z.enum(['pending', 'paid', 'overdue']).optional(),
  staffId:     z.string().uuid().optional(),
  limit:       z.coerce.number().int().positive().max(200).default(50),
  offset:      z.coerce.number().int().min(0).default(0),
});

export type CreateStaffInput    = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput    = z.infer<typeof updateStaffSchema>;
export type GenerateSalaryInput = z.infer<typeof generateSalarySchema>;
export type AddAdjustmentInput  = z.infer<typeof addAdjustmentSchema>;
export type MarkPaidInput       = z.infer<typeof markPaidSchema>;
export type ListSalaryQuery     = z.infer<typeof listSalaryQuerySchema>;
export type ListStaffQuery      = z.infer<typeof listStaffQuerySchema>;
