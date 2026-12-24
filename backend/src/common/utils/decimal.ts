import { Decimal } from '@prisma/client/runtime/library';

// Prisma returns Decimal objects for Decimal columns.
// Use these helpers to safely convert for JSON responses.
export function toNumber(d: Decimal | number): number {
  return typeof d === 'number' ? d : d.toNumber();
}

export function toDecimal(n: number | string): Decimal {
  return new Decimal(n);
}
