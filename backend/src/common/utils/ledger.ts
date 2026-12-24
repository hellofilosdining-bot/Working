import { Decimal } from '@prisma/client/runtime/library';
import { LedgerDirection, LedgerType, Prisma } from '@prisma/client';

export async function writeLedger(
  tx: Prisma.TransactionClient,
  params: {
    restaurantId:  string;
    type:          LedgerType;
    direction:     LedgerDirection;
    amount:        Decimal | number | string;
    description:   string;
    referenceId:   string;
    referenceType: string;
    performedBy:   string;
    metadata?:     Prisma.InputJsonValue;
  },
) {
  const amount =
    params.amount instanceof Decimal
      ? params.amount
      : new Decimal(params.amount.toString());

  return tx.financialLedger.create({
    data: {
      restaurantId:  params.restaurantId,
      type:          params.type,
      direction:     params.direction,
      amount,
      description:   params.description,
      referenceId:   params.referenceId,
      referenceType: params.referenceType,
      performedBy:   params.performedBy,
      metadata:      params.metadata ?? {},
    },
  });
}
